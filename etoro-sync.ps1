<#
  Fetches open positions from the eToro public API (read-only key) and writes them to etoro.js for the Lively wallpaper.

  One-time setup (keys stored encrypted with Windows DPAPI, readable only by your user account):
    powershell -File etoro-sync.ps1 -Setup                # prompts for both keys
  Normal run (what the scheduled task does):
    powershell -File etoro-sync.ps1
#>
param(
  [switch]$Setup,
  [string]$ApiKey,
  [string]$UserKey,
  [string]$OutFile = "$env:LOCALAPPDATA\Lively Wallpaper\Library\wallpapers\deskinfo.mw1\etoro.js"
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$cfgDir   = Join-Path $env:LOCALAPPDATA 'MyWidget'
$cfgFile  = Join-Path $cfgDir 'etoro.json'
$instFile = Join-Path $cfgDir 'etoro-instruments.json'
$logFile  = Join-Path $cfgDir 'etoro-sync.log'
New-Item -ItemType Directory -Force $cfgDir | Out-Null
function Write-Log($msg) { "$(Get-Date -Format s)  $msg" | Add-Content $logFile; Write-Host $msg }
function Protect-Text($s) { ConvertFrom-SecureString (ConvertTo-SecureString $s -AsPlainText -Force) }
function Unprotect-Text($s) {
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR((ConvertTo-SecureString $s))
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
function Read-Secret($prompt) {
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host $prompt -AsSecureString))
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

if ($Setup) {
  if (-not $ApiKey)  { $ApiKey  = Read-Secret 'eToro Public API key' }
  if (-not $UserKey) { $UserKey = Read-Secret 'eToro User key' }
  @{ apiKey = (Protect-Text $ApiKey); userKey = (Protect-Text $UserKey) } | ConvertTo-Json | Set-Content $cfgFile -Encoding UTF8
  Write-Log "Saved encrypted config to $cfgFile"

  # Scheduled task: every 15 minutes and at logon. conhost --headless = no window flash.
  $action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  $triggers = @((New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 15)),
                (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME))
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
  Register-ScheduledTask -TaskName 'MyWidget eToro Sync' -Action $action -Trigger $triggers -Settings $settings -Description 'Updates eToro positions for the Desk Info Lively wallpaper' -Force | Out-Null
  Write-Log "Registered scheduled task 'MyWidget eToro Sync'"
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
    if (-not $agg.Contains($id)) { $agg[$id] = [ordered]@{ symbol = $sym; quantity = 0.0; value = 0.0; currency = 'USD'; live = [bool]$usListed } }
    $agg[$id].quantity += [double]$p.units
    $agg[$id].value    += [double]$p.unrealizedPnL.marginInAccountCurrency + [double]$p.unrealizedPnL.pnL
  }
  $out = foreach ($a in $agg.Values) {
    [ordered]@{ symbol = $a.symbol; quantity = $a.quantity; currency = 'USD'; markPrice = $(if ($a.quantity) { $a.value / $a.quantity } else { 0 }); live = $a.live }
  }

  $data = [ordered]@{ updated = (Get-Date).ToString('s'); positions = @($out) }
  $js = "window.ETORO = " + ($data | ConvertTo-Json -Depth 4 -Compress) + ";"
  $tmp = "$OutFile.tmp"
  [IO.File]::WriteAllText($tmp, $js, (New-Object Text.UTF8Encoding $false))
  Move-Item $tmp $OutFile -Force
  Write-Log "OK: $(@($out).Count) instruments -> $OutFile"
}
catch {
  Write-Log "ERROR: $($_.Exception.Message)"
  exit 1
}
