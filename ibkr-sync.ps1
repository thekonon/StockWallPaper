<#
  Fetches open positions from an IBKR Flex Query and writes them to positions.js for the Lively wallpaper.

  One-time setup (stores the token encrypted with Windows DPAPI, readable only by your user account):
    powershell -File ibkr-sync.ps1 -Setup                 # prompts for token + query ID
  Normal run (what the scheduled task does):
    powershell -File ibkr-sync.ps1
#>
param(
  [switch]$Setup,
  [string]$Token,
  [string]$QueryId,
  [string]$OutFile = "$env:LOCALAPPDATA\Lively Wallpaper\Library\wallpapers\deskinfo.mw1\positions.js"
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$cfgDir  = Join-Path $env:LOCALAPPDATA 'MyWidget'
$cfgFile = Join-Path $cfgDir 'ibkr.json'
$logFile = Join-Path $cfgDir 'ibkr-sync.log'
New-Item -ItemType Directory -Force $cfgDir | Out-Null
function Write-Log($msg) { "$(Get-Date -Format s)  $msg" | Add-Content $logFile; Write-Host $msg }

if ($Setup) {
  $sec = if ($Token) { ConvertTo-SecureString $Token -AsPlainText -Force } else { Read-Host 'IBKR Flex token' -AsSecureString }
  if (-not $QueryId) { $QueryId = Read-Host 'Flex Query ID' }
  @{ queryId = $QueryId; token = (ConvertFrom-SecureString $sec) } | ConvertTo-Json | Set-Content $cfgFile -Encoding UTF8
  Write-Log "Saved encrypted config to $cfgFile"

  # Scheduled task: daily at 07:30 (Flex positions are end-of-day) and at logon. conhost --headless = no window flash.
  $action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  $triggers = @((New-ScheduledTaskTrigger -Daily -At 7:30), (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME))
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
  Register-ScheduledTask -TaskName 'MyWidget IBKR Sync' -Action $action -Trigger $triggers -Settings $settings -Description 'Updates IBKR positions for the Desk Info Lively wallpaper' -Force | Out-Null
  Write-Log "Registered scheduled task 'MyWidget IBKR Sync'"
}

if (-not (Test-Path $cfgFile)) { throw "Not configured. Run: ibkr-sync.ps1 -Setup" }
$cfg = Get-Content $cfgFile -Raw | ConvertFrom-Json
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR((ConvertTo-SecureString $cfg.token))
try { $tok = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }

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
  $agg = [ordered]@{}; $asOf = $null
  foreach ($s in @($stmt.FlexQueryResponse.FlexStatements.FlexStatement)) {
    $asOf = $s.toDate
    foreach ($p in @($s.OpenPositions.OpenPosition)) {
      if (-not $p -or ($p.levelOfDetail -and $p.levelOfDetail -ne 'SUMMARY')) { continue }
      $key = "$($p.symbol)|$($p.currency)"
      if (-not $agg.Contains($key)) {
        $agg[$key] = [ordered]@{ symbol = $p.symbol; quantity = 0.0; currency = $p.currency; exchange = $p.listingExchange; markPrice = [double]$p.markPrice }
      }
      $agg[$key].quantity += [double]$p.position
    }
  }

  $data = [ordered]@{ asOf = $asOf; updated = (Get-Date).ToString('s'); positions = @($agg.Values | Where-Object { $_.quantity -ne 0 }) }
  $js = "window.IBKR = " + ($data | ConvertTo-Json -Depth 4 -Compress) + ";"
  $tmp = "$OutFile.tmp"
  [IO.File]::WriteAllText($tmp, $js, (New-Object Text.UTF8Encoding $false))
  Move-Item $tmp $OutFile -Force
  Write-Log "OK: $($data.positions.Count) positions as of $asOf -> $OutFile"
}
catch {
  Write-Log "ERROR: $($_.Exception.Message)"
  exit 1
}
