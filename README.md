# Desk Info — a Lively Wallpaper with clock, weather and your portfolio

A live Windows desktop wallpaper for [Lively Wallpaper](https://www.rocksdanister.com/lively/) that shows:

- **Clock and date** (Czech or English)
- **Weather** for any city: current conditions plus a 3-day forecast ([Open-Meteo](https://open-meteo.com), no key needed)
- **A card per broker** with the account value, today's change, cash and unrealized P&L where available, and the holdings that fit. Positions come from:
  - **Interactive Brokers** (read-only Flex Query, synced every 8 hours)
  - **eToro** (read-only API key, synced every 15 minutes)
  - or a **manual list** like `AAPL:10, MSFT:5`
- **An overview** with the combined total in CZK, USD or EUR, the broker split, cash, unrealized P&L, the change over 1, 3 and 6 months, the 6-month high and low, **today's strongest and weakest holdings**, and a **goal progress bar**. The goal is set in Customize; with none set, it aims for the next round milestone.
- **Czech name day (svátek)** today and tomorrow, plus a countdown to the next **public holiday**, under the date. Works offline and covers Easter's moving holidays.
- **A chart of the total value over the last 6 months**
- **A CSV log** (`time;etoro;ibkr;total;currency`) with one row per IBKR sync, which also feeds the chart

US stocks get live prices from [Finnhub](https://finnhub.io) (free key). Other holdings, such as European ETFs and crypto, use the broker's latest price and are marked *close*.

Optionally, the wallpaper **updates itself from GitHub**. Each time it starts, it loads the newest version of the app from your repo's GitHub Pages site. When you're offline, it falls back to the installed copy.

---

## Requirements

- Windows 10 or 11
- [Lively Wallpaper](https://www.rocksdanister.com/lively/) (Microsoft Store or GitHub release), started at least once
- Git, if you want auto-updates
- A free [Finnhub](https://finnhub.io/register) API key, if you want live US stock prices

All commands below are run in **PowerShell** from the repo folder. If Windows blocks the scripts, run them as
`powershell -ExecutionPolicy Bypass -File .\script.ps1 ...` instead of `.\script.ps1 ...`.

---

## Setup

### 1. Get the code

To get auto-updates, **fork** this repo on GitHub and clone your fork:

```powershell
git clone https://github.com/<you>/<repo>.git
cd <repo>
```

Without auto-updates, downloading the ZIP from GitHub and extracting it is enough.

### 2. Turn on GitHub Pages (only for auto-updates)

1. In your fork on GitHub, go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Go to the **Actions** tab, open **Deploy wallpaper to Pages**, and click **Run workflow**. This is needed once. After that, every push to `main` that changes `wallpaper/` deploys automatically.
4. When it finishes, `https://<you>.github.io/<repo>/app.js` should open in a browser.

GitHub Pages is free for **public** repos. The repo doesn't hold any keys or personal data, since those stay on your PC. A private repo needs a paid GitHub plan for Pages.

### 3. Install the wallpaper into Lively

```powershell
.\install.ps1 -City "Brno" -FinnhubKey "<your finnhub key>"
```

- `-City`: any city name, used for the weather.
- `-FinnhubKey`: optional. Without it, only broker prices are used and there's no live change during the day. The key also goes into an encrypted file that the CSV logger uses to price IBKR's US stocks live.
- Auto-update is turned on automatically when the repo's `origin` remote is on GitHub. Use `-Remote ""` to turn it off, or `-Remote "https://…/"` to set a different URL.

Then **restart Lively**: right-click the tray icon → **Exit**, and start it again. Open the library, pick **Desk Info — Date, Weather & Portfolio**, and set it as your wallpaper.

You can change any setting later in Lively: right-click the wallpaper → **Customize**. Settings include city, Finnhub key, manual holdings, currency, language, which brokers to use, number of rows, background animation FPS (0 = still), and seconds on the clock.

### 4. Connect your portfolio

Do **one or more** of the following.

#### Option A: Manual holdings

In Lively → Customize, enter **Holdings** as `SYMBOL:shares`, separated by commas, e.g. `AAPL:10, MSFT:2.5, NVDA:4`.
Only US-listed symbols get prices this way, because Finnhub's free plan covers US stocks only. The list is used only when no broker data is present.

#### Option B: Interactive Brokers (read-only Flex Query)

The Flex Web Service can only download reports you define. It can't trade or move money.

1. Log in to the IBKR **Portal** → **Performance & Reports → Flex Queries**.
2. Click **+** on **Activity Flex Query**:
   - **Name:** e.g. `Wallpaper Positions`
   - **Sections:** tick **Open Positions**. Options: **Summary**. Fields: **Symbol, Quantity, Currency, Asset Class, Listing Exchange, Mark Price**.
     - Optional, for unrealized P&L: add **Cost Basis Money**, which gives a live P&L computed from current prices, and/or **FIFO P/L Unrealized**, IBKR's end-of-day figure, used as a fallback.
     - Optional: tick the **Cash Report** section (field **Ending Cash**) to include cash in the totals.
     - Leave out the account ID and everything else.
   - **Format:** XML. **Period:** Last Business Day.
   - Save it, then note the **Query ID** shown in the list.
3. Click the **gear** on **Flex Web Service Configuration**:
   - Tick **Flex Web Service Status**, then **Generate New Token**.
   - Pick an expiry, and optionally restrict it to your home IP.
   - Copy the **token**.
4. Run:

   ```powershell
   .\ibkr-sync.ps1 -Setup
   ```

   It asks for the token (hidden input) and the Query ID. It then:
   - stores them encrypted with Windows DPAPI, so only your Windows account can decrypt them,
   - registers the scheduled task **MyWidget IBKR Sync**, which runs every 8 hours (00:00, 08:00, 16:00, or as soon as the PC is on after a missed run),
   - runs the first sync.

IBKR Flex reports are end-of-day, so positions reflect the last business day. Prices for US stocks are still live via Finnhub.

Every IBKR sync also runs `log-portfolio.ps1`. It refreshes eToro and appends a row to the portfolio history (see below).

#### Option C: eToro (read-only API key)

1. On eToro, go to **Settings → Trading → API Key Management** and create a key:
   - **Environment:** Real
   - **Permission:** **Read**. Never use Write for this.
   - Optionally set an IP whitelist and an expiration date.
2. Copy both the **Public API key** and the **User key**.
3. Run:

   ```powershell
   .\etoro-sync.ps1 -Setup
   ```

   It asks for both keys (hidden input), stores them encrypted, registers the scheduled task **MyWidget eToro Sync** (every 15 minutes and at logon), and runs the first sync.

Each source gets its own card. The overview card adds them up.

### 5. Portfolio history (CSV and chart)

Every run of `ibkr-sync.ps1` ends by calling `log-portfolio.ps1`, which:

1. refreshes eToro, so the row has current numbers,
2. values both accounts in CZK at the current exchange rate (positions plus cash),
3. appends a row to `%LOCALAPPDATA%\MyWidget\portfolio-history.csv`:

   ```
   time;etoro;ibkr;total;currency
   2026-12-18 16:00:04;475204;533204;1008408;CZK
   ```

   The separator is your Windows list separator (`;` on Czech systems), so the file opens directly in Excel.
4. writes the last ~6 months to `history.js` next to the wallpaper, which the chart and the 1M/3M/6M statistics read.

The chart fills up as rows accumulate. Until there's more than a day of history, it shows a "collecting history" note instead.

Options: `log-portfolio.ps1 -Currency EUR` or `-CsvPath D:\somewhere\history.csv`. To use them on every run, edit the call at the end of `ibkr-sync.ps1`. Avoid paths in Documents if Defender's *Controlled folder access* is on, because it blocks the script from writing there.

---

## How updates work

| What changed | How it reaches your desktop |
|---|---|
| `wallpaper/app.js`, `wallpaper/app.css` | Push to `main` → GitHub Actions deploys to Pages → loaded the **next time the wallpaper starts**: Lively restart, logon, or picking the wallpaper again. |
| `wallpaper/index.html` (the loader) or `LivelyProperties.json` (new settings) | Lively reads these from disk: `git pull`, then run `.\install.ps1` again. |
| `*.ps1` (sync, logger, `common.ps1`) | The scheduled tasks run the scripts from your clone, so `git pull` is enough. |

Pages can take a minute or two after a push to serve the new files.

**Trust note:** with auto-update on, whatever is on your repo's `main` branch runs on your desktop. Keep push access to yourself.

## How it fits together

```
GitHub (main) ──Actions──► GitHub Pages: app.js, app.css
                                   │ loaded on every wallpaper start
                                   ▼
Lively ─► Library\wallpapers\deskinfo.mw1\index.html (loader, falls back to the bundled app.js/app.css)
                                   ▲ reads positions.js / etoro.js / history.js every 5 minutes
Task Scheduler ─► ibkr-sync.ps1 (8 h) ──► positions.js   (symbols, quantities, prices, cash)
               │        └► log-portfolio.ps1 ──► portfolio-history.csv + history.js
               └► etoro-sync.ps1 (15 min) ──► etoro.js
```

The wallpaper can't call the broker APIs itself. Browsers block those requests, and Lively doesn't let a wallpaper run programs. So the sync scripts fetch the data and drop small data files next to the wallpaper.

## Where things are stored

| What | Where |
|---|---|
| Installed wallpaper and synced data | `%LOCALAPPDATA%\Lively Wallpaper\Library\wallpapers\deskinfo.mw1\` |
| IBKR / eToro / Finnhub keys (DPAPI-encrypted) | `%LOCALAPPDATA%\MyWidget\ibkr.json`, `etoro.json`, `finnhub.json` |
| Portfolio history | `%LOCALAPPDATA%\MyWidget\portfolio-history.csv` |
| Logs | `%LOCALAPPDATA%\MyWidget\ibkr-sync.log`, `etoro-sync.log`, `portfolio-log.log` |
| Finnhub key for the wallpaper | Lively's settings for the wallpaper (plain text; market data only) |

Nothing personal is written into the repo. `.gitignore` also excludes the data files and logs in case you copy them around.

## Troubleshooting

- **Wallpaper doesn't show up in Lively:** restart Lively completely (tray → Exit). It scans the library on startup.
- **Lively shows "DeskInfo.zip" as a web page:** the file was imported as a link. Use `install.ps1` instead of dragging files in.
- **Portfolio says "unknown symbol":** Finnhub doesn't know that ticker. Non-US tickers need a broker sync to get a price.
- **Positions not updating:** open Task Scheduler (`Win + R` → `taskschd.msc`) → *Task Scheduler Library* → check *Last Run Result* (`0x0` = OK), and read the log in `%LOCALAPPDATA%\MyWidget\`.
- **Key expired or revoked:** create a new one and run the script's `-Setup` again.
- **Change a task's schedule after a `git pull`:** run `.\ibkr-sync.ps1 -InstallTask` or `.\etoro-sync.ps1 -InstallTask`. This re-registers the task without asking for keys.
- **Chart says "collecting history":** that's expected for the first day. Run `.\ibkr-sync.ps1` by hand to add a row right away.
- **Settings in Customize don't change after re-installing:** Lively keeps your saved Customize values. Change them in Customize, or use its *Reset* button.

## Removing it

```powershell
Unregister-ScheduledTask -TaskName 'MyWidget IBKR Sync','MyWidget eToro Sync' -Confirm:$false
Remove-Item -Recurse "$env:LOCALAPPDATA\MyWidget"   # also deletes the CSV history: copy it out first if you want to keep it
```

Then delete the wallpaper in Lively's library, and revoke the IBKR token and the eToro key on their websites.
