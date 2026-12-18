<#
  Appends one row (time, eToro, IBKR, total) to the portfolio CSV and writes history.js for the wallpaper chart.
  Runs at the end of every ibkr-sync.ps1 run; can also be run on its own.

  Values are converted to -Currency (default CZK) at the current exchange rate:
    IBKR  = positions (live Finnhub price for US stocks if a Finnhub key is installed, else IBKR's last close) + cash if the query has a Cash Report
    eToro = positions at eToro's current value + available cash (refreshed right before logging)
  The CSV uses your Windows list separator (';' for Czech) so it opens directly in Excel.
#>
param(
  [string]$Currency = 'CZK',
  [string]$CsvPath = (Join-Path $env:LOCALAPPDATA 'MyWidget\portfolio-history.csv'),
  [int]$HistoryDays = 190
)
. "$PSScriptRoot\common.ps1"
$inv = [Globalization.CultureInfo]::InvariantCulture

try {
  # Refresh eToro so the row has current numbers (its own task only runs every 15 minutes).
  if (Test-Path (Join-Path $MwDir 'etoro.json')) { & "$PSScriptRoot\etoro-sync.ps1" | Out-Null }

  $rates = Get-UsdRates
  if (-not $rates[$Currency]) { throw "No exchange rate for $Currency" }
  function ConvertTo-Target([double]$Amount, [string]$From) {
    if (-not $rates[$From]) { throw "No exchange rate for $From" }
    $Amount / $rates[$From] * $rates[$Currency]
  }
  function Get-MapTotal($Map) {   # { "EUR": 12.3, "USD": 4.5 } -> sum in target currency
    $s = 0.0
    if ($Map) { $Map.PSObject.Properties | ForEach-Object { $s += ConvertTo-Target ([double]$_.Value) $_.Name } }
    $s
  }

  $finnhub = Get-FinnhubKey
  $quotes = @{}
  function Get-LivePrice([string]$Symbol) {
    if (-not $finnhub) { return $null }
    if (-not $quotes.ContainsKey($Symbol)) {
      try {
        $q = Invoke-RestMethod "https://finnhub.io/api/v1/quote?symbol=$([uri]::EscapeDataString($Symbol))&token=$finnhub"
        $quotes[$Symbol] = $(if ([double]$q.c -gt 0) { [double]$q.c } else { $null })
      } catch { $quotes[$Symbol] = $null }
    }
    $quotes[$Symbol]
  }

  $ibkr  = Read-JsData (Join-Path $MwWallpaper 'positions.js')
  $etoro = Read-JsData (Join-Path $MwWallpaper 'etoro.js')

  $ibkrValue = $null
  if ($ibkr) {
    $ibkrValue = Get-MapTotal $ibkr.cash
    foreach ($p in $ibkr.positions) {
      $price = [double]$p.markPrice
      if ($p.currency -eq 'USD') { $live = Get-LivePrice $p.symbol; if ($live) { $price = $live } }
      $ibkrValue += ConvertTo-Target ($price * [double]$p.quantity) $p.currency
    }
  }
  $etoroValue = $null
  if ($etoro) {
    $etoroValue = Get-MapTotal $etoro.cash
    foreach ($p in $etoro.positions) { $etoroValue += ConvertTo-Target ([double]$p.markPrice * [double]$p.quantity) $p.currency }
  }
  if ($null -eq $ibkrValue -and $null -eq $etoroValue) { throw 'No broker data yet (positions.js / etoro.js missing)' }
  $total = [double]$ibkrValue + [double]$etoroValue

  # Append to the CSV, keeping whatever separator the file already uses.
  $fmt = { param($v) if ($null -eq $v) { '' } else { [math]::Round([double]$v).ToString($inv) } }
  New-Item -ItemType Directory -Force (Split-Path $CsvPath) | Out-Null
  if (Test-Path $CsvPath) { $sep = if ((Get-Content $CsvPath -TotalCount 1) -match ';') { ';' } else { ',' } }
  else {
    $sep = (Get-Culture).TextInfo.ListSeparator
    "time${sep}etoro${sep}ibkr${sep}total${sep}currency" | Set-Content $CsvPath -Encoding UTF8
  }
  $now = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
  ($now, (& $fmt $etoroValue), (& $fmt $ibkrValue), (& $fmt $total), $Currency) -join $sep | Add-Content $CsvPath -Encoding UTF8

  # history.js: the last $HistoryDays days of the CSV, for the wallpaper chart.
  $since = (Get-Date).AddDays(-$HistoryDays)
  $num = { param($s) if ([string]::IsNullOrWhiteSpace($s)) { $null } else { [double]::Parse($s, $inv) } }
  $rows = foreach ($line in (Get-Content $CsvPath | Select-Object -Skip 1)) {
    $c = $line.Split($sep)
    if ($c.Count -lt 5) { continue }
    $t = [datetime]::ParseExact($c[0], 'yyyy-MM-dd HH:mm:ss', $inv)
    if ($t -lt $since) { continue }
    [ordered]@{ t = $t.ToString('s'); e = (& $num $c[1]); i = (& $num $c[2]); total = (& $num $c[3]); c = $c[4] }
  }
  Write-JsData (Join-Path $MwWallpaper 'history.js') 'HISTORY' ([ordered]@{ updated = (Get-Date).ToString('s'); rows = @($rows) })

  Write-MwLog portfolio-log ("OK: eToro {0} | IBKR {1} | total {2} {3} -> {4}" -f (& $fmt $etoroValue), (& $fmt $ibkrValue), (& $fmt $total), $Currency, $CsvPath)
}
catch {
  Write-MwLog portfolio-log "ERROR: $($_.Exception.Message)"
  exit 1
}
