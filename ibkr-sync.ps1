<#
  Fetches open positions from an IBKR Flex Query and writes them to positions.js for the Lively wallpaper,
  then runs log-portfolio.ps1 (refreshes eToro, appends a row to the CSV history).

  One-time setup (token stored encrypted with Windows DPAPI, readable only by your user account;
  also registers the scheduled task, every 8 hours):
    powershell -File ibkr-sync.ps1 -Setup
  Re-register only the scheduled task:
    powershell -File ibkr-sync.ps1 -InstallTask
  Normal run (what the scheduled task does):
    powershell -File ibkr-sync.ps1
#>
param(
  [switch]$Setup,
  [switch]$InstallTask,
  [switch]$NoLog,
  [string]$Token,
  [string]$QueryId
)
. "$PSScriptRoot\common.ps1"
$cfgFile = Join-Path $MwDir 'ibkr.json'
$OutFile = Join-Path $MwWallpaper 'positions.js'

if ($Setup) {
  if (-not $Token)   { $Token = Read-Secret 'IBKR Flex token' }
  if (-not $QueryId) { $QueryId = Read-Host 'Flex Query ID' }
  @{ queryId = $QueryId; token = (Protect-Text $Token) } | ConvertTo-Json | Set-Content $cfgFile -Encoding UTF8
  Write-MwLog ibkr-sync "Saved encrypted config to $cfgFile"
}
if ($Setup -or $InstallTask) {
  # Every 8 hours from midnight (00:00, 08:00, 16:00); a missed run starts as soon as the PC is on.
  $t = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Hours 8)
  Register-MwTask 'MyWidget IBKR Sync' $PSCommandPath $t 'Updates IBKR positions for the Desk Info wallpaper and logs portfolio value'
  if ($InstallTask) { return }
}

if (-not (Test-Path $cfgFile)) { throw "Not configured. Run: ibkr-sync.ps1 -Setup" }
$cfg = Get-Content $cfgFile -Raw | ConvertFrom-Json
$tok = Unprotect-Text $cfg.token

$base = 'https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService'
function Get-Xml($url) { [xml](Invoke-WebRequest -UseBasicParsing -UserAgent 'MyWidget/1.0' $url).Content }

try {
  $req = (Get-Xml "$base/SendRequest?t=$tok&q=$($cfg.queryId)&v=3").FlexStatementResponse
  if ($req.Status -ne 'Success') { throw "SendRequest failed: $($req.ErrorCode) $($req.ErrorMessage)" }

  $stmt = $null
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 3
    $x = Get-Xml "$base/GetStatement?t=$tok&q=$($req.ReferenceCode)&v=3"
    if ($x.FlexQueryResponse) { $stmt = $x; break }
    $code = $x.FlexStatementResponse.ErrorCode
    if ($code -notin '1019', '1018') { throw "GetStatement failed: $code $($x.FlexStatementResponse.ErrorMessage)" }  # 1019 = still generating, 1018 = rate limited
  }
  if (-not $stmt) { throw 'Timed out waiting for the statement' }

  # Aggregate across accounts; keep only summary rows if the query was set to lot-level detail.
  $agg = [ordered]@{}; $asOf = $null; $cash = @{}; $pnl = @{}
  foreach ($s in @($stmt.FlexQueryResponse.FlexStatements.FlexStatement)) {
    $asOf = $s.toDate
    foreach ($p in @($s.OpenPositions.OpenPosition)) {
      if (-not $p -or ($p.levelOfDetail -and $p.levelOfDetail -ne 'SUMMARY')) { continue }
      $key = "$($p.symbol)|$($p.currency)"
      if (-not $agg.Contains($key)) {
        $agg[$key] = [ordered]@{ symbol = $p.symbol; quantity = 0.0; currency = $p.currency; exchange = $p.listingExchange; markPrice = [double]$p.markPrice; costBasis = $null }
      }
      $agg[$key].quantity += [double]$p.position
      # Optional: present only if the query includes "Cost Basis Money" (total paid, position currency).
      # Lets the wallpaper compute unrealized P&L live from current prices.
      if ($p.costBasisMoney) { $agg[$key].costBasis = [double]$agg[$key].costBasis + [double]$p.costBasisMoney }
      # Optional: present only if the query includes "FIFO P/L Unrealized".
      if ($p.fifoPnlUnrealized) { $pnl[$p.currency] = [double]$pnl[$p.currency] + [double]$p.fifoPnlUnrealized }
    }
    # Optional: present only if the query includes the "Cash Report" section.
    foreach ($c in @($s.CashReport.CashReportCurrency)) {
      if ($c -and $c.currency -and $c.currency -ne 'BASE_SUMMARY' -and $c.endingCash) { $cash[$c.currency] = [double]$cash[$c.currency] + [double]$c.endingCash }
    }
  }

  $data = [ordered]@{
    asOf = $asOf; updated = (Get-Date).ToString('s')
    positions = @($agg.Values | Where-Object { $_.quantity -ne 0 })
    cash = $(if ($cash.Count) { $cash } else { $null })
    pnl  = $(if ($pnl.Count)  { $pnl }  else { $null })
  }
  Write-JsData $OutFile 'IBKR' $data
  Write-MwLog ibkr-sync "OK: $($data.positions.Count) positions as of $asOf -> $OutFile"
}
catch {
  Write-MwLog ibkr-sync "ERROR: $($_.Exception.Message)"
  if (-not $NoLog) { & "$PSScriptRoot\log-portfolio.ps1" }   # still log, with the last known IBKR positions
  exit 1
}

if (-not $NoLog) { & "$PSScriptRoot\log-portfolio.ps1" }
