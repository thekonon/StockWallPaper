# Shared helpers for the sync scripts. Dot-source it: . "$PSScriptRoot\common.ps1"
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$MwDir = Join-Path $env:LOCALAPPDATA 'MyWidget'                                            # encrypted keys, logs
$MwWallpaper = "$env:LOCALAPPDATA\Lively Wallpaper\Library\wallpapers\deskinfo.mw1"       # installed wallpaper (data files go here)
New-Item -ItemType Directory -Force $MwDir | Out-Null

function Write-MwLog([string]$Name, [string]$Message) {
  "$(Get-Date -Format s)  $Message" | Add-Content (Join-Path $MwDir "$Name.log")
  Write-Host $Message
}

# DPAPI: only this Windows user on this PC can decrypt.
function Protect-Text([string]$Text) { ConvertFrom-SecureString (ConvertTo-SecureString $Text -AsPlainText -Force) }
function Unprotect-Text([string]$Blob) {
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR((ConvertTo-SecureString $Blob))
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
function Read-Secret([string]$Prompt) {
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host $Prompt -AsSecureString))
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

# Data files are tiny scripts (window.NAME = {...};) because the wallpaper page can't fetch local files.
function Write-JsData([string]$Path, [string]$GlobalName, $Data) {
  $js = "window.$GlobalName = " + ($Data | ConvertTo-Json -Depth 6 -Compress) + ";"
  $tmp = "$Path.tmp"
  [IO.File]::WriteAllText($tmp, $js, (New-Object Text.UTF8Encoding $false))
  Move-Item $tmp $Path -Force
}
function Read-JsData([string]$Path) {
  if (-not (Test-Path $Path)) { return $null }
  $raw = [IO.File]::ReadAllText($Path)
  $raw.Substring($raw.IndexOf('=') + 1).Trim().TrimEnd(';') | ConvertFrom-Json
}

# Units of each currency per 1 USD.
function Get-UsdRates {
  try { $r = (Invoke-RestMethod 'https://api.frankfurter.dev/v1/latest?base=USD').rates }
  catch { $r = (Invoke-RestMethod 'https://open.er-api.com/v6/latest/USD').rates }
  $h = @{ USD = 1.0 }
  $r.PSObject.Properties | ForEach-Object { $h[$_.Name] = [double]$_.Value }
  $h
}

function Get-FinnhubKey {
  $f = Join-Path $MwDir 'finnhub.json'
  if (Test-Path $f) { Unprotect-Text (Get-Content $f -Raw | ConvertFrom-Json).key } else { $null }
}

function Register-MwTask([string]$Name, [string]$Script, $Triggers, [string]$Description) {
  # conhost --headless runs PowerShell without flashing a window.
  $action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$Script`""
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
  Register-ScheduledTask -TaskName $Name -Action $action -Trigger $Triggers -Settings $settings -Description $Description -Force | Out-Null
  Write-Host "Registered scheduled task '$Name'"
}
