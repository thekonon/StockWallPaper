<#
  Installs (or updates) the Desk Info wallpaper into Lively's library.

    .\install.ps1 -City "Brno" -FinnhubKey "<key>"

  -City        Weather location (any city name; looked up via Open-Meteo).
  -FinnhubKey  Free key from https://finnhub.io for live US stock prices. Optional.
  -Remote      GitHub Pages URL to load the latest app from on every wallpaper start.
               Defaults to the Pages URL of this repo's 'origin' remote. Pass "" to disable auto-update.

  Settings you pass here become the wallpaper's defaults; you can change them later in Lively → Customize.
  Restart Lively afterwards (tray icon → Exit, then start it again).
#>
param(
  [string]$City,
  [string]$FinnhubKey,
  [string]$Remote = $null,
  [string]$Library = "$env:LOCALAPPDATA\Lively Wallpaper\Library\wallpapers"
)
$ErrorActionPreference = 'Stop'
$src = Join-Path $PSScriptRoot 'wallpaper'
$dst = Join-Path $Library 'deskinfo.mw1'
$utf8 = New-Object Text.UTF8Encoding $false

if (-not (Test-Path $Library)) { throw "Lively library not found at $Library. Install Lively Wallpaper and start it once first." }

# Work out the GitHub Pages URL from the git remote, e.g. https://github.com/alice/desk-info -> https://alice.github.io/desk-info/
if ($null -eq $PSBoundParameters['Remote']) {
  $origin = git -C $PSScriptRoot remote get-url origin 2>$null
  if ($origin -match 'github\.com[:/]([^/]+)/([^/]+?)(\.git)?$') { $Remote = "https://$($Matches[1].ToLower()).github.io/$($Matches[2])/" }
  else { $Remote = '' }
}

New-Item -ItemType Directory -Force $dst | Out-Null
Copy-Item "$src\*" $dst -Force   # positions.js / etoro.js written by the sync scripts are left alone

$index = Join-Path $dst 'index.html'
$html = [IO.File]::ReadAllText($index) -replace 'window\.DESKINFO_REMOTE = ".*?";', "window.DESKINFO_REMOTE = `"$Remote`";"
[IO.File]::WriteAllText($index, $html, $utf8)

function Set-Default($json, $name, $value) {
  $v = ($value | ConvertTo-Json)  # JSON-escaped string
  $json -replace "(`"$name`":\s*\{\s*`"type`":\s*`"textbox`",\s*`"value`":\s*)`".*?`"", "`$1$v"
}
$props = Join-Path $dst 'LivelyProperties.json'
$json = [IO.File]::ReadAllText($props)
if ($City)       { $json = Set-Default $json 'city' $City }
if ($FinnhubKey) { $json = Set-Default $json 'apiKey' $FinnhubKey }
[IO.File]::WriteAllText($props, $json, $utf8)

# Lively keeps its own copy of the settings once you've opened Customize (or per display layout), and ignores
# new settings added later. Rebuild those copies from the current settings list, keeping your saved values.
$saveRoot = Join-Path (Split-Path $Library) 'SaveData\wpdata\deskinfo.mw1'
if (Test-Path $saveRoot) {
  foreach ($saved in Get-ChildItem $saveRoot -Recurse -Filter LivelyProperties.json) {
    $old = [IO.File]::ReadAllText($saved.FullName) | ConvertFrom-Json
    $merged = [IO.File]::ReadAllText($props) | ConvertFrom-Json
    foreach ($p in $merged.PSObject.Properties) {
      $o = $old.PSObject.Properties[$p.Name]
      if ($o -and $o.Value.type -eq $p.Value.type) { $p.Value.value = $o.Value.value }
    }
    if ($City)       { $merged.city.value = $City }
    if ($FinnhubKey) { $merged.apiKey.value = $FinnhubKey }
    [IO.File]::WriteAllText($saved.FullName, ($merged | ConvertTo-Json -Depth 5), $utf8)
    Write-Host "Updated Lively's saved settings: $($saved.FullName)"
  }
}

# Encrypted copy of the Finnhub key for log-portfolio.ps1 (live prices for IBKR's US stocks in the CSV).
if ($FinnhubKey) {
  . "$PSScriptRoot\common.ps1"
  @{ key = (Protect-Text $FinnhubKey) } | ConvertTo-Json | Set-Content (Join-Path $MwDir 'finnhub.json') -Encoding UTF8
}

Write-Host "Installed to $dst"
Write-Host $(if ($Remote) { "Auto-update from: $Remote" } else { "Auto-update: off (bundled copy only)" })
Write-Host "Restart Lively and pick 'Desk Info' in the library."
