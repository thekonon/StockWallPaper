<#
  Fetches open positions from the eToro public API (read-only key) and writes them to etoro.js for the Lively wallpaper.

  One-time setup (keys stored encrypted with Windows DPAPI, readable only by your user account;
  also registers the scheduled task, every 15 minutes and at logon):
    powershell -File etoro-sync.ps1 -Setup
  Re-register only the scheduled task:
    powershell -File etoro-sync.ps1 -InstallTask
  Normal run (what the scheduled task does):
    powershell -File etoro-sync.ps1
#>
param(
  [switch]$Setup,
  [switch]$InstallTask,
  [string]$ApiKey,
  [string]$UserKey
)
. "$PSScriptRoot\common.ps1"
$cfgFile  = Join-Path $MwDir 'etoro.json'
$instFile = Join-Path $MwDir 'etoro-instruments.json'
$OutFile  = Join-Path $MwWallpaper 'etoro.js'

if ($Setup) {
  if (-not $ApiKey)  { $ApiKey  = Read-Secret 'eToro Public API key' }
  if (-not $UserKey) { $UserKey = Read-Secret 'eToro User key' }
  @{ apiKey = (Protect-Text $ApiKey); userKey = (Protect-Text $UserKey) } | ConvertTo-Json | Set-Content $cfgFile -Encoding UTF8
  Write-MwLog etoro-sync "Saved encrypted config to $cfgFile"
}
if ($Setup -or $InstallTask) {
  $t = @((New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 15)),
         (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME))
  Register-MwTask 'MyWidget eToro Sync' $PSCommandPath $t 'Updates eToro positions for the Desk Info wallpaper'
  if ($InstallTask) { return }
}

if (-not (Test-Path $cfgFile)) { throw "Not configured. Run: etoro-sync.ps1 -Setup" }
$cfg = Get-Content $cfgFile -Raw | ConvertFrom-Json
$apiKeyPlain = Unprotect-Text $cfg.apiKey
$userKeyPlain = Unprotect-Text $cfg.userKey

$base = 'https://public-api.etoro.com/api/v1'
function Invoke-Etoro($path) {
  $h = @{ 'x-api-key' = $apiKeyPlain; 'x-user-key' = $userKeyPlain; 'x-request-id' = [guid]::NewGuid().ToString() }
  (Invoke-WebRequest -UseBasicParsing -Headers $h -UserAgent 'MyWidget/1.0' "$base$path").Content | ConvertFrom-Json
}

try {
  $cp = (Invoke-Etoro '/trading/info/real/pnl').clientPortfolio
  $positions = @($cp.positions) + @($cp.mirrors | ForEach-Object { $_.positions }) | Where-Object { $_ }

  # Instrument ID -> symbol, cached on disk; only unknown IDs are looked up.
  $inst = @{}
  if (Test-Path $instFile) { (Get-Content $instFile -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $inst[$_.Name] = $_.Value } }
  $missing = @($positions.instrumentID | Sort-Object -Unique | Where-Object { -not $inst.ContainsKey("$_") })
  if ($missing.Count) {
    foreach ($d in (Invoke-Etoro "/market-data/instruments?instrumentIds=$($missing -join ',')").instrumentDisplayDatas) {
      $inst["$($d.instrumentID)"] = [ordered]@{ symbol = $d.symbolFull; name = $d.instrumentDisplayName; type = $d.instrumentTypeID; exchange = $d.exchangeID }
    }
    $inst | ConvertTo-Json -Depth 3 | Set-Content $instFile -Encoding UTF8
  }

  # Aggregate per instrument. Value = invested margin + unrealized P&L, in account currency (USD).
  $agg = [ordered]@{}
  foreach ($p in $positions) {
    $id = "$($p.instrumentID)"; $i = $inst[$id]
    $sym = if ($i) { ($i.symbol -replace '\.RTH$', '') } else { "#$id" }
    # Stocks/ETFs on US exchanges (NASDAQ 4, NYSE 5, extended-hours 33) can use live Finnhub quotes in the wallpaper.
    $usListed = $i -and $i.type -in 5, 6 -and $i.exchange -in 4, 5, 33 -and $p.leverage -eq 1 -and $p.isBuy
    if (-not $agg.Contains($id)) { $agg[$id] = [ordered]@{ symbol = $sym; quantity = 0.0; value = 0.0; live = [bool]$usListed } }
    $agg[$id].quantity += [double]$p.units
    $agg[$id].value    += [double]$p.unrealizedPnL.marginInAccountCurrency + [double]$p.unrealizedPnL.pnL
  }
  $out = foreach ($a in $agg.Values) {
    [ordered]@{ symbol = $a.symbol; quantity = $a.quantity; currency = 'USD'; markPrice = $(if ($a.quantity) { $a.value / $a.quantity } else { 0 }); live = $a.live }
  }

  $data = [ordered]@{
    updated = (Get-Date).ToString('s')
    positions = @($out)
    cash = @{ USD = [double]$cp.credit }            # available cash, account currency
    pnl  = @{ USD = [double]$cp.unrealizedPnL }     # unrealized P&L of open positions
  }
  Write-JsData $OutFile 'ETORO' $data
  Write-MwLog etoro-sync "OK: $(@($out).Count) instruments -> $OutFile"
}
catch {
  Write-MwLog etoro-sync "ERROR: $($_.Exception.Message)"
  exit 1
}
