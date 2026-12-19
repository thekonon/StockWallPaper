// Desk Info wallpaper app. Loaded by index.html, from GitHub Pages or the bundled copy.
(function () {
"use strict";
if (window.__deskinfoStarted) return; // the loader's fallback can race a slow remote load
window.__deskinfoStarted = true;

document.body.innerHTML = `
<div class="bg"><div class="layer"><b><i></i></b><b><i></i></b><b><i></i></b><b><i></i></b><b><i></i></b></div><div class="glow" id="glow"></div></div><div class="grain"></div><div class="vignette"></div>
<div class="wrap"><div class="grid">
  <div class="dock" id="dock"></div>
  <div class="clock">
    <div class="time" id="time">--:--</div>
    <div class="date" id="date"></div>
    <div class="dayinfo" id="dayinfo"></div>
  </div>
  <div class="card weather">
    <h2><span id="wTitle"></span><span class="stamp" id="wStamp"></span></h2>
    <div id="weather"><div class="note">…</div></div>
  </div>
  <div class="card chart">
    <h2><span id="cTitle"></span><span class="stamp" id="cStamp"></span></h2>
    <div class="chartbox" id="chart"></div>
  </div>
  <div class="brokers" id="brokers"></div>
  <div class="card stats">
    <h2><span id="sTitle"></span><span class="stamp" id="pStamp"></span></h2>
    <div id="stats"><div class="note">…</div></div>
  </div>
</div></div>`;

/* ---------- settings (overridden by Lively's Customize panel) ---------- */
const CURRENCIES = ["CZK", "USD", "EUR"];
const LANGS = ["cs", "en"];
const cfg = {
  city: "Praha",        // weather location, looked up by name
  apiKey: "",           // Finnhub, for live US stock prices
  holdings: "AAPL:10, MSFT:5", // used only when no broker data is present
  currency: 0,          // index into CURRENCIES
  lang: 0,              // index into LANGS
  showHoldings: true,
  useIbkr: true,        // positions.js from ibkr-sync.ps1
  useEtoro: true,       // etoro.js from etoro-sync.ps1
  maxRows: 40,          // cap on holdings rows per card (cards also fit rows to their height)
  seconds: false,
  interactive: true,    // background reacts to mouse moves and clicks (needs Lively's wallpaper input set to Mouse)
  goal: "",             // portfolio goal in the display currency; empty = next round milestone
  showNameDay: true,    // Czech name day and next public holiday under the date
  fps: 30,              // background drift frame rate; 0 = still
};

const T = {
  cs: { portfolio: "Portfolio", today: "dnes", feels: "pocitově", wind: "vítr", hum: "vlhkost",
        needKey: "Vlož Finnhub API klíč a své akcie v Lively → Přizpůsobit.",
        noHold: "Zadej akcie ve formátu AAPL:10, MSFT:5", fail: "Nepodařilo se načíst data", unknown: "neznámý symbol",
        eod: "závěr.", more: "dalších", overview: "Celkový přehled", cash: "Hotovost", pnl: "Nerealizovaný zisk",
        chg1: "Změna za 1 měsíc", chg3: "Změna za 3 měsíce", chg6: "Změna za 6 měsíců", high: "Maximum (6 měs.)", low: "Minimum (6 měs.)",
        positions: "Počet pozic", chgPeriods: "Změna 1M · 3M · 6M", highlow: "Max / min (6 měs.)", best: "Nejsilnější dnes", worst: "Nejslabší dnes",
        goal: "Cíl", goalAuto: "další milník", left: "zbývá", reached: "Cíl splněn 🎉", chart: "Celková hodnota · 6 měsíců", chartSince: "Celková hodnota · od {d}", records: { one: "záznam", few: "záznamy", many: "záznamu", other: "záznamů" },
        noHistory: "Historie zatím není. První záznam vytvoří synchronizace IBKR (každých 8 h)." },
  en: { portfolio: "Portfolio", today: "today", feels: "feels", wind: "wind", hum: "humidity",
        needKey: "Add your Finnhub API key and holdings in Lively → Customize.",
        noHold: "Enter holdings like AAPL:10, MSFT:5", fail: "Couldn't load data", unknown: "unknown symbol",
        eod: "close", more: "more", overview: "Overview", cash: "Cash", pnl: "Unrealized P&L",
        chg1: "1-month change", chg3: "3-month change", chg6: "6-month change", high: "6-month high", low: "6-month low",
        positions: "Positions", chgPeriods: "Change 1M · 3M · 6M", highlow: "6-month high / low", best: "Strongest today", worst: "Weakest today",
        goal: "Goal", goalAuto: "next milestone", left: "to go", reached: "Goal reached 🎉", chart: "Total value · 6 months", chartSince: "Total value · since {d}", records: { one: "record", other: "records" },
        noHistory: "No history yet. The IBKR sync (every 8 h) writes the first record." },
};
const WMO = {
  0: ["☀️", "Jasno", "Clear"], 1: ["🌤️", "Skoro jasno", "Mainly clear"], 2: ["⛅", "Polojasno", "Partly cloudy"],
  3: ["☁️", "Zataženo", "Overcast"], 45: ["🌫️", "Mlha", "Fog"], 48: ["🌫️", "Námraza", "Rime fog"],
  51: ["🌦️", "Slabé mrholení", "Light drizzle"], 53: ["🌦️", "Mrholení", "Drizzle"], 55: ["🌧️", "Silné mrholení", "Heavy drizzle"],
  56: ["🌧️", "Mrznoucí mrholení", "Freezing drizzle"], 57: ["🌧️", "Mrznoucí mrholení", "Freezing drizzle"],
  61: ["🌦️", "Slabý déšť", "Light rain"], 63: ["🌧️", "Déšť", "Rain"], 65: ["🌧️", "Silný déšť", "Heavy rain"],
  66: ["🌧️", "Mrznoucí déšť", "Freezing rain"], 67: ["🌧️", "Mrznoucí déšť", "Freezing rain"],
  71: ["🌨️", "Slabé sněžení", "Light snow"], 73: ["🌨️", "Sněžení", "Snow"], 75: ["❄️", "Husté sněžení", "Heavy snow"],
  77: ["🌨️", "Sněhová zrna", "Snow grains"], 80: ["🌦️", "Přeháňky", "Showers"], 81: ["🌧️", "Přeháňky", "Showers"],
  82: ["⛈️", "Prudké přeháňky", "Violent showers"], 85: ["🌨️", "Sněhové přeháňky", "Snow showers"], 86: ["❄️", "Sněhové přeháňky", "Snow showers"],
  95: ["⛈️", "Bouřka", "Thunderstorm"], 96: ["⛈️", "Bouřka s kroupami", "Thunderstorm, hail"], 99: ["⛈️", "Bouřka s kroupami", "Thunderstorm, hail"],
};
const BROKERS = [
  { key: "IBKR", name: "Interactive Brokers", color: "var(--ibkr)", file: "positions.js", global: "IBKR", on: () => cfg.useIbkr },
  { key: "eToro", name: "eToro", color: "var(--etoro)", file: "etoro.js", global: "ETORO", on: () => cfg.useEtoro },
];
const DAY = 864e5;

const $ = (id) => document.getElementById(id);
const L = () => LANGS[cfg.lang] || "cs";
const t = (k) => T[L()][k];
const loc = () => (L() === "cs" ? "cs-CZ" : "en-GB");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hhmm = (d) => d.toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" });
const shortDate = (d) => d.toLocaleDateString(loc(), { day: "numeric", month: "numeric" });

/* ---------- clock ---------- */
let dayInfoKey = "";
function tick() {
  const d = new Date();
  $("time").textContent = d.toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit", second: cfg.seconds ? "2-digit" : undefined });
  $("date").textContent = d.toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const key = d.toDateString() + L() + cfg.showNameDay; // recompute once a day (or when settings change)
  if (key !== dayInfoKey) { dayInfoKey = key; $("dayinfo").innerHTML = cfg.showNameDay ? dayInfo(d) : ""; }
}

/* ---------- Czech name days & public holidays ---------- */
// Czech name-day calendar, 1 Jan … 31 Dec including 29 Feb (source: svatkyapi.cz; embedded so it works offline).
const NAMEDAYS = "Nový rok|Karina|Radmila|Diana|Dalimil|Tři králové|Vilma|Čestmír|Vladan|Břetislav|Bohdana|Pravoslav|Edita|Radovan|Alice|Ctirad|Drahoslav|Vladislav|Doubravka|Ilona|Běla|Slavomír|Zdeněk|Milena|Miloš|Zora|Ingrid|Otýlie|Zdislava|Robin|Marika|Hynek|Nela|Blažej|Jarmila|Dobromila|Vanda|Veronika|Milada|Apolena|Mojmír|Božena|Slavěna|Věnceslav|Valentýn|Jiřina|Ljuba|Miloslav|Gizela|Patrik|Oldřich|Lenka|Petr|Svatopluk|Matěj|Liliana|Dorota|Alexandr|Lumír|Horymír|Bedřich|Anežka|Kamil|Stela|Kazimír|Miroslav|Tomáš|Gabriela|Františka|Viktorie|Anděla|Řehoř|Růžena|Rút a Matylda|Ida|Elena a Herbert|Vlastimil|Eduard|Josef|Světlana|Radek|Leona|Ivona|Gabriel|Marián|Emanuel|Dita|Soňa|Taťána|Arnošt|Kvido|Hugo|Erika|Richard|Ivana|Miroslava|Vendula|Heřman a Hermína|Ema|Dušan|Darja|Izabela|Julius|Aleš|Vincenc|Anastázie|Irena|Rudolf|Valérie|Rostislav|Marcela|Alexandra|Evženie|Vojtěch|Jiří|Marek|Oto|Jaroslav|Vlastislav|Robert|Blahoslav|Svátek práce|Zikmund|Alexej|Květoslav|Klaudie|Radoslav|Stanislas|Den vítězství|Ctibor|Blažena|Svatava|Pankrác|Servác|Bonifác|Žofie|Přemysl|Aneta|Nataša|Ivo|Zbyšek|Monika|Emil|Vladimír|Jana|Viola|Filip|Valdemar|Vilém|Maxmilián|Ferdinand|Kamila|Laura|Jarmil|Tamara|Dalibor|Dobroslav|Norbert|Iveta a Slavoj|Medard|Stanislava|Gita|Bruno|Antonie|Antonín|Roland|Vít|Zbyněk|Adolf|Milan|Leoš|Květa|Alois|Pavla|Zdeňka|Jan|Ivan|Adriana|Ladislav|Lubomír|Petr a Pavel|Šárka|Jaroslava|Patricie|Radomír|Prokop|Cyril a Metoděj|Den upálení mistra Jana Husa|Bohuslava|Nora|Drahoslava|Libuše a Amálie|Olga|Bořek|Markéta|Karolína|Jindřich|Luboš|Martina|Drahomíra|Čeněk|Ilja|Vítězslav|Magdaléna|Libor|Kristýna|Jakub|Anna|Věroslav|Viktor|Marta|Bořivoj|Ignác|Oskar|Gustav|Miluše|Dominik|Kristián|Oldřiška|Lada|Soběslav|Roman|Vavřinec|Zuzana|Klára|Alena|Alan|Hana|Jáchym|Petra|Helena|Ludvík|Bernard|Johana|Bohuslav|Sandra|Bartoloměj|Radim|Luděk|Otakar|Augustýn|Evelína|Vladěna|Pavlína|Linda a Samuel|Adéla|Bronislav|Jindřiška|Boris|Boleslav|Regína|Mariana|Daniela|Irma|Denisa|Marie|Lubor|Radka|Jolana|Ludmila|Naděžda|Kryštof|Zita|Oleg|Matouš|Darina|Berta|Jaromír|Zlata|Andrea|Jonáš|Václav|Michal|Jeroným|Igor|Olivie a Oliver|Bohumil|František|Eliška|Hanuš|Justýna|Věra|Štefan a Sára|Marina|Andrej|Marcel|Renáta|Agáta|Tereza|Havel|Hedvika|Lukáš|Michaela|Vendelín|Brigita|Sabina|Teodor|Nina|Beáta|Erik|Šarlota a Zoe|Den vzniku samostatného československého státu|Silvie|Tadeáš|Štěpánka|Felix|Památka zesnulých|Hubert|Karel|Miriam|Liběna|Saskie|Bohumír|Bohdan|Evžen|Martin|Benedikt|Tibor|Sáva|Leopold|Otmar|Mahulena|Romana|Alžběta|Nikola|Albert|Cecílie|Klement|Emílie|Kateřina|Artur|Xenie|René|Zina|Ondřej|Iva|Blanka|Svatoslav|Barbora|Jitka|Mikuláš|Ambrož|Květoslava|Vratislav|Julie|Dana|Simona|Lucie|Lýdie|Radana a Radan|Albína|Daniel|Miloslav|Ester|Dagmar|Natálie|Šimon|Vlasta|Adam a Eva|Boží hod vánoční|Štěpán|Žaneta|Bohumila|Judita|David|Silvestr".split("|");
const NOT_A_NAME = new Set(["Nový rok", "Tři králové", "Svátek práce", "Den vítězství", "Den upálení mistra Jana Husa",
  "Den vzniku samostatného československého státu", "Památka zesnulých", "Boží hod vánoční"]);
function nameFor(d) { // index in a leap-year calendar, so 29 Feb has its own slot
  return NAMEDAYS[Math.round((Date.UTC(2028, d.getMonth(), d.getDate()) - Date.UTC(2028, 0, 1)) / DAY)] || "";
}
function easterSunday(y) { // anonymous Gregorian algorithm
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}
function czechHolidays(y) {
  const e = easterSunday(y), shift = (n) => new Date(y, e.getMonth(), e.getDate() + n);
  return [
    [new Date(y, 0, 1), "Den obnovy samostatného českého státu", "Restoration Day of the Czech State"],
    [shift(-2), "Velký pátek", "Good Friday"],
    [shift(1), "Velikonoční pondělí", "Easter Monday"],
    [new Date(y, 4, 1), "Svátek práce", "Labour Day"],
    [new Date(y, 4, 8), "Den vítězství", "Victory in Europe Day"],
    [new Date(y, 6, 5), "Den Cyrila a Metoděje", "Saints Cyril and Methodius Day"],
    [new Date(y, 6, 6), "Den upálení mistra Jana Husa", "Jan Hus Day"],
    [new Date(y, 8, 28), "Den české státnosti", "Czech Statehood Day"],
    [new Date(y, 9, 28), "Den vzniku Československa", "Czechoslovak Independence Day"],
    [new Date(y, 10, 17), "Den boje za svobodu a demokracii", "Freedom and Democracy Day"],
    [new Date(y, 11, 24), "Štědrý den", "Christmas Eve"],
    [new Date(y, 11, 25), "1. svátek vánoční", "Christmas Day"],
    [new Date(y, 11, 26), "2. svátek vánoční", "St. Stephen's Day"],
  ].map(([date, cs, en]) => ({ date, cs, en }));
}
function nextHoliday(now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const h = [...czechHolidays(today.getFullYear()), ...czechHolidays(today.getFullYear() + 1)].find((x) => x.date >= today);
  return { ...h, days: Math.round((h.date - today) / DAY) };
}
function dayInfo(now) {
  const cs = L() === "cs";
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const name = nameFor(now), next = nameFor(tomorrow);
  let nd;
  if (NOT_A_NAME.has(name)) nd = `<b>${esc(name)}</b>`;
  else if (cs) nd = `${/ a /.test(name) ? "Svátek mají" : "Svátek má"} <b>${esc(name)}</b>`;
  else nd = `Name day: <b>${esc(name)}</b>`;
  if (next && !NOT_A_NAME.has(next)) nd += cs ? `, zítra ${esc(next)}` : `, tomorrow ${esc(next)}`;

  const h = nextHoliday(now), hn = esc(cs ? h.cs : h.en);
  let hol;
  if (h.days === 0) hol = cs ? `Dnes je státní svátek: <b>${hn}</b>` : `Public holiday today: <b>${hn}</b>`;
  else if (h.days === 1) hol = cs ? `Zítra: ${hn}` : `Tomorrow: ${hn}`;
  else if (cs) hol = `${hn} za ${h.days} ${h.days < 5 ? "dny" : "dní"}`;
  else hol = `${hn} in ${h.days} days`;
  return `${nd} · ${hol}`;
}

async function getJSON(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(r.status + " " + r.statusText);
  return r.json();
}

/* ---------- weather ---------- */
let weatherData = null, place = null;
async function findPlace(name) {
  const cached = JSON.parse(localStorage.getItem("place") || "null");
  if (cached && cached.query === name) return cached;
  const d = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=${L()}`);
  if (!d.results || !d.results.length) throw new Error("city not found");
  const r = d.results[0];
  const p = { query: name, name: r.name, lat: r.latitude, lon: r.longitude };
  localStorage.setItem("place", JSON.stringify(p));
  return p;
}
async function loadWeather() {
  try {
    place = await findPlace(cfg.city || "Praha");
    $("wTitle").textContent = place.name;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4`;
    weatherData = await getJSON(url);
    weatherData._at = Date.now();
    localStorage.setItem("weather", JSON.stringify(weatherData));
  } catch (e) {
    const cachedPlace = JSON.parse(localStorage.getItem("place") || "null");
    if (cachedPlace) $("wTitle").textContent = cachedPlace.name;
    if (!weatherData) weatherData = JSON.parse(localStorage.getItem("weather") || "null");
    if (!weatherData) { $("weather").innerHTML = `<div class="note err">${t("fail")}</div>`; return; }
  }
  renderWeather();
}
function renderWeather() {
  const w = weatherData; if (!w) return;
  const c = w.current, lang = L() === "cs" ? 1 : 2;
  const code = WMO[c.weather_code] || ["🌡️", "—", "—"];
  let days = "";
  for (let i = 1; i <= 3; i++) {
    const dn = new Date(w.daily.time[i] + "T12:00:00").toLocaleDateString(loc(), { weekday: "short" });
    const dc = WMO[w.daily.weather_code[i]] || ["🌡️"];
    days += `<div class="day"><div class="dn">${dn}</div><div class="di">${dc[0]}</div>
      <div>${Math.round(w.daily.temperature_2m_max[i])}° <span class="lo">${Math.round(w.daily.temperature_2m_min[i])}°</span></div></div>`;
  }
  $("weather").innerHTML = `
    <div class="now">
      <div class="icon">${code[0]}</div>
      <div class="temp">${Math.round(c.temperature_2m)}°</div>
      <div>
        <div class="desc">${code[lang]}</div>
        <div class="meta">${t("feels")} ${Math.round(c.apparent_temperature)}° · ${t("wind")} ${Math.round(c.wind_speed_10m)} km/h · ${t("hum")} ${c.relative_humidity_2m}%</div>
        <div class="meta">${t("today")} ${Math.round(w.daily.temperature_2m_max[0])}° / ${Math.round(w.daily.temperature_2m_min[0])}°</div>
      </div>
    </div>
    <div class="forecast">${days}</div>`;
  $("wStamp").textContent = hhmm(new Date(w._at || Date.now()));
}

/* ---------- data sources ---------- */
function parseHoldings(s) {
  return String(s || "").split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = x.match(/^([A-Za-z0-9.\-:^=]+?)\s*[: ]\s*([\d.,]+)$/);
    return m ? { sym: m[1].toUpperCase(), qty: parseFloat(m[2].replace(",", ".")), cur: "USD", mark: 0, canLive: true } : null;
  }).filter((h) => h && h.qty > 0);
}

// Data files are written next to this page by the sync scripts (window.NAME = {...}).
function loadDataFile(file, globalName) {
  return new Promise((done) => {
    const id = "data-" + globalName;
    document.getElementById(id)?.remove();
    window[globalName] = undefined;
    const s = document.createElement("script");
    s.id = id;
    s.src = file + "?" + Date.now();
    s.onload = () => done(window[globalName] || null);
    s.onerror = () => done(null);
    document.head.appendChild(s);
  });
}

let fx = null; // units of each currency per 1 USD
async function loadFx() {
  try {
    const d = await getJSON("https://api.frankfurter.dev/v1/latest?base=USD");
    fx = { USD: 1, ...d.rates };
  } catch {
    try { const d = await getJSON("https://open.er-api.com/v6/latest/USD"); fx = { ...d.rates, USD: 1 }; }
    catch { fx = fx || JSON.parse(localStorage.getItem("fx") || "null"); }
  }
  if (fx) localStorage.setItem("fx", JSON.stringify(fx));
}

let pf = null, history = null;
async function loadPortfolio() {
  const groups = [];
  for (const b of BROKERS) {
    if (!b.on()) continue;
    const d = await loadDataFile(b.file, b.global);
    if (!d || !d.positions || !d.positions.length) continue;
    groups.push({
      key: b.key, name: b.name, color: b.color, stamp: d.asOf || d.updated, cash: d.cash || null, pnl: d.pnl || null,
      holdings: d.positions.map((p) => ({ sym: p.symbol, qty: p.quantity, cur: p.currency, mark: p.markPrice, costBasis: p.costBasis ?? null, canLive: p.live ?? p.currency === "USD" })),
    });
  }
  history = await loadDataFile("history.js", "HISTORY");
  if (!groups.length) {
    const h = parseHoldings(cfg.holdings);
    if (!h.length) { $("brokers").innerHTML = `<div class="card"><div class="note">${t(cfg.apiKey ? "noHold" : "needKey")}</div></div>`; return; }
    groups.push({ key: "manual", name: t("portfolio"), color: "var(--manual)", holdings: h, cash: null, pnl: null });
  }
  if (!fx) await loadFx();

  // Finnhub's free plan only has US listings: live quotes for US stocks, the broker's last price for the rest.
  const quotes = {};
  const publish = () => {
    for (const g of groups) {
      g.items = g.holdings.map((h) => {
        const q = h.canLive && quotes[h.sym];
        return q ? { ...h, price: q.c, prev: q.pc || q.c, live: true }
                 : { ...h, price: h.mark || 0, prev: h.mark || 0, live: false };
      });
    }
    pf = { groups, at: Date.now() };
    localStorage.setItem("pf2", JSON.stringify(pf));
    render();
  };
  if (!cfg.apiKey) { publish(); return; }

  // Last good quote per symbol (kept 12 h): shown immediately, and used when a request fails.
  const cache = JSON.parse(localStorage.getItem("quotes") || "{}");
  const syms = [...new Set(groups.flatMap((g) => g.holdings.filter((h) => h.canLive).map((h) => h.sym)))];
  for (const s of syms) if (cache[s] && Date.now() - cache[s].at < 12 * 36e5) quotes[s] = cache[s].q;
  publish();

  // Then refresh one symbol at a time, ~2 s apart: stays under Finnhub's 60 requests/min even with
  // one wallpaper instance per monitor. A newer load (settings change, next interval) cancels this one.
  const gen = ++loadGen;
  for (const sym of syms) {
    if (gen !== loadGen) return;
    try {
      const q = await getJSON(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(sym)}&token=${encodeURIComponent(cfg.apiKey)}`);
      if (q && q.c > 0) { quotes[sym] = q; cache[sym] = { q, at: Date.now() }; }
    } catch {}
    await new Promise((r) => setTimeout(r, 2100));
  }
  if (gen !== loadGen) return;
  localStorage.setItem("quotes", JSON.stringify(cache));
  publish();
}
let loadGen = 0;

/* ---------- rendering ---------- */
function fmt() {
  let cur = CURRENCIES[cfg.currency] || "CZK";
  if (!fx || !fx[cur]) cur = "USD";
  const conv = (v, from) => (v == null ? null : fx && fx[from] ? (v / fx[from]) * (fx[cur] || 1) : v);
  const nf = (o) => new Intl.NumberFormat(loc(), { style: "currency", currency: cur, ...o });
  const money = (v) => nf({ maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 }).format(v);
  const compact = (v) => nf({ notation: "compact", maximumFractionDigits: 2 }).format(v);
  const pct = (v) => (v > 0 ? "+" : "") + v.toFixed(2).replace(".", L() === "cs" ? "," : ".") + " %";
  const signed = (v) => (v >= 0 ? "+" : "−") + money(Math.abs(v));
  const mapTotal = (m) => (m ? Object.entries(m).reduce((s, [c, v]) => s + conv(+v || 0, c), 0) : 0);
  return { cur, conv, money, compact, pct, signed, mapTotal };
}

function render() {
  if (!pf || !pf.groups) pf = JSON.parse(localStorage.getItem("pf2") || "null");
  if (!pf || !pf.groups) return;
  const f = fmt();
  const views = pf.groups.map((g) => {
    const bySym = new Map();
    let positions = 0, prev = 0, livePnl = null;
    for (const h of g.items) {
      const v = f.conv(h.price * h.qty, h.cur), p = f.conv(h.prev * h.qty, h.cur);
      positions += v; prev += p;
      // Unrealized P&L at the current price, when the broker supplies cost basis (IBKR "Cost Basis Money").
      if (h.costBasis != null && h.price > 0) livePnl = (livePnl || 0) + v - f.conv(h.costBasis, h.cur);
      const r = bySym.get(h.sym) || { sym: h.sym, value: 0, prev: 0, live: false, known: false };
      r.value += v; r.prev += p; r.live ||= h.live; r.known ||= h.price > 0;
      bySym.set(h.sym, r);
    }
    const cash = f.mapTotal(g.cash);
    return {
      key: g.key, name: g.name, color: g.color, stamp: g.stamp,
      rows: [...bySym.values()].sort((a, b) => b.value - a.value),
      cash, pnl: livePnl ?? (g.pnl ? f.mapTotal(g.pnl) : null),
      value: positions + cash, prev: prev + cash,
    };
  });
  const series = historySeries(views, f);
  renderBrokers(views, f);
  renderStats(views, series, f);
  renderChart(series, f);
  $("pStamp").textContent = hhmm(new Date(pf.at));
}

function stampText(s) {
  if (!s) return "";
  const m = String(s).match(/^(\d{4})(\d{2})(\d{2})$/); // IBKR Flex: end-of-day date
  if (m) return shortDate(new Date(+m[1], +m[2] - 1, +m[3]));
  const d = new Date(s);
  return isNaN(d) ? "" : (Date.now() - d < DAY ? hhmm(d) : shortDate(d));
}

function changeLine(f, now, before) {
  const diff = now - before, p = before ? (diff / before) * 100 : 0;
  return `<span class="${diff >= 0 ? "up" : "down"}">${diff >= 0 ? "▲" : "▼"} ${f.money(Math.abs(diff))} (${f.pct(p)})</span>`;
}

function renderBrokers(views, f) {
  const box = $("brokers");
  box.innerHTML = views.map((v, i) => {
    const extras = [];
    if (v.cash) extras.push(`${t("cash")} ${f.money(v.cash)}`);
    if (v.pnl != null) extras.push(`${t("pnl")} <span class="${v.pnl >= 0 ? "up" : "down"}">${f.signed(v.pnl)}</span>`);
    return `<div class="card broker">
      <h2><span><span class="dot" style="background:${v.color}"></span>${esc(v.name)}</span><span class="stamp">${stampText(v.stamp)}</span></h2>
      <div class="bigval">${f.money(v.value)}</div>
      <div class="chg">${changeLine(f, v.value, v.prev)} ${t("today")}</div>
      ${extras.length ? `<div class="sub">${extras.join(" · ")}</div>` : ""}
      ${cfg.showHoldings ? `<div class="rows" id="rows${i}"></div>` : ""}
    </div>`;
  }).join("");
  if (!cfg.showHoldings) return;
  lastFit = () => views.forEach((v, i) => $("rows" + i) && fitRows($("rows" + i), v.rows, f));
  lastFit();
}
// Re-fit the holdings lists whenever the cards change size (e.g. when the weather card fills in).
let lastFit = null;
new ResizeObserver(() => lastFit && lastFit()).observe($("brokers"));

// Show as many holdings as fit the card; the rest collapse into "+N more".
function fitRows(box, rows, f) {
  const row = (r) => {
    const dp = r.prev ? ((r.value - r.prev) / r.prev) * 100 : 0;
    return `<div class="sym">${esc(r.sym)}</div>
      <div class="val">${r.known ? f.money(r.value) : t("unknown")}</div>
      <div class="pct ${r.live ? (dp >= 0 ? "up" : "down") : "eod"}">${r.live ? f.pct(dp) : t("eod")}</div>`;
  };
  const draw = (n) => {
    const rest = rows.slice(n);
    box.innerHTML = rows.slice(0, n).map(row).join("") + (rest.length
      ? `<div class="sym soft">+${rest.length} ${t("more")}</div><div class="val">${f.money(rest.reduce((s, r) => s + r.value, 0))}</div><div></div>`
      : "");
  };
  let n = Math.min(rows.length, Math.max(1, Math.round(cfg.maxRows) || rows.length));
  draw(n);
  while (n > 1 && box.scrollHeight > box.clientHeight + 1) draw(--n);
}

/* ---------- history & statistics ---------- */
// History rows come from log-portfolio.ps1 (history.js); the current live total is appended as the last point.
function historySeries(views, f) {
  const pts = ((history && history.rows) || []).map((r) => ({
    t: new Date(r.t).getTime(), total: f.conv(r.total, r.c || "CZK"), i: f.conv(r.i, r.c || "CZK"), e: f.conv(r.e, r.c || "CZK"),
  })).filter((p) => isFinite(p.t) && p.total != null);
  const by = (k) => { const v = views.find((x) => x.key === k); return v ? v.value : null; };
  pts.push({ t: Date.now(), total: views.reduce((s, v) => s + v.value, 0), i: by("IBKR"), e: by("eToro"), live: true });
  return pts.sort((a, b) => a.t - b.t);
}
function valueAt(series, daysAgo) {
  const target = Date.now() - daysAgo * DAY;
  let hit = null;
  for (const p of series) if (!p.live && p.t <= target) hit = p;
  return hit;
}

function renderStats(views, series, f) {
  const total = views.reduce((s, v) => s + v.value, 0), prev = views.reduce((s, v) => s + v.prev, 0);
  const kv = [];
  const cash = views.reduce((s, v) => s + v.cash, 0);
  if (cash) kv.push([t("cash"), f.money(cash)]);
  const pnls = views.filter((v) => v.pnl != null);
  if (pnls.length) {
    const p = pnls.reduce((s, v) => s + v.pnl, 0);
    kv.push([t("pnl") + (pnls.length < views.length ? ` (${pnls.map((v) => esc(v.key)).join(", ")})` : ""), `<span class="${p >= 0 ? "up" : "down"}">${f.signed(p)}</span>`]);
  }
  // 1/3/6-month change in one row: percentages only (amounts live in the chart tooltip).
  kv.push([t("chgPeriods"), [30, 91, 182].map((days) => {
    const p = valueAt(series, days);
    if (!p || !p.total) return `<span class="note">—</span>`;
    const dp = ((total - p.total) / p.total) * 100;
    return `<span class="${dp >= 0 ? "up" : "down"}">${f.pct(dp)}</span>`;
  }).join(` <span class="note">·</span> `)]);
  const win = series.filter((p) => p.t >= Date.now() - 182.5 * DAY);
  if (win.length > 1) {
    const hi = win.reduce((a, b) => (b.total > a.total ? b : a)), lo = win.reduce((a, b) => (b.total < a.total ? b : a));
    kv.push([t("highlow"), `${f.compact(hi.total)} / ${f.compact(lo.total)}`]);
  }

  // Broker split: bar + legend with amounts (the per-broker cards carry the details).
  const alloc = views.length > 1 ? `
    <div class="alloc">${views.map((v) => `<span style="flex:${Math.max(v.value, 0)} 1 0;background:${v.color}"></span>`).join("")}</div>
    <div class="alloc-legend">${views.map((v) => `<span><span class="dot" style="background:${v.color}"></span>${esc(v.key === "manual" ? v.name : v.key)} ${total ? Math.round((v.value / total) * 100) : 0} % · ${f.compact(v.value)}</span>`).join("")}</div>` : "";

  $("sTitle").textContent = t("overview");
  $("stats").innerHTML = `
    <div class="bigval">${f.money(total)}</div>
    <div class="chg">${changeLine(f, total, prev)} ${t("today")}</div>
    ${alloc}
    <div class="kv">${kv.map(([k, v]) => `<div class="k">${k}</div><div class="v">${v}</div>`).join("")}</div>
    ${moversHtml(views, f)}
    ${goalHtml(total, f)}`;
}

// Today's strongest and weakest holdings (live-priced only; same symbol at two brokers counts once).
function moversHtml(views, f) {
  const bySym = new Map();
  for (const v of views) for (const r of v.rows) {
    if (!r.live || !r.prev) continue;
    const m = bySym.get(r.sym) || { sym: r.sym, value: 0, prev: 0 };
    m.value += r.value; m.prev += r.prev;
    bySym.set(r.sym, m);
  }
  const list = [...bySym.values()].map((m) => ({ ...m, dp: ((m.value - m.prev) / m.prev) * 100, abs: m.value - m.prev }))
    .sort((a, b) => b.dp - a.dp);
  if (list.length < 2) return "";
  const n = Math.min(3, Math.floor(list.length / 2));
  const cell = (m) => `<div class="mv"><b>${esc(m.sym)}</b><span class="${m.dp >= 0 ? "up" : "down"}">${f.pct(m.dp)}</span></div>`;
  const best = list.slice(0, n), worst = list.slice(-n).reverse();
  return `<div class="movers">
    <div class="h">${t("best")}</div><div class="h">${t("worst")}</div>
    ${best.map((m, i) => cell(m) + cell(worst[i])).join("")}
  </div>`;
}

// Goal: the "goal" setting (in the display currency), or else the next round milestone above the total.
function goalHtml(total, f) {
  if (!(total > 0)) return "";
  let goal = parseFloat(String(cfg.goal || "").replace(/[^\d.,]/g, "").replace(",", "."));
  const auto = !(goal > 0);
  if (auto) {
    const step = Math.pow(10, Math.floor(Math.log10(total))) / 10;
    goal = Math.ceil(total / step) * step;
    if (goal - total < step / 5) goal += step;
  }
  const p = Math.min(100, (total / goal) * 100);
  const left = goal - total;
  return `<div class="goal">
    <div class="gl"><span>${t("goal")} ${f.money(goal)}${auto ? ` <span class="note">(${t("goalAuto")})</span>` : ""}</span><b>${Math.floor(p)} %</b></div>
    <div class="bar"><span style="width:${p}%"></span></div>
    <div class="gl"><span>${left > 0 ? `${t("left")} ${f.money(left)}` : t("reached")}</span></div>
  </div>`;
}

/* ---------- chart: total value, last 6 months ---------- */
function niceStep(span) {
  const p = Math.pow(10, Math.floor(Math.log10(span))), x = span / p;
  return (x <= 1 ? 1 : x <= 2 ? 2 : x <= 2.5 ? 2.5 : x <= 5 ? 5 : 10) * p;
}
function renderChart(series, f) {
  const box = $("chart");
  const n = (history && history.rows && history.rows.length) || 0;
  $("cTitle").textContent = t("chart");
  $("cStamp").textContent = n ? `${n} ${t("records")[new Intl.PluralRules(loc()).select(n)] || t("records").other}` : "";
  // Time axis: the last 6 months, or just the span of the history collected so far (at least an hour).
  const x1 = Date.now();
  const pts = series.filter((p) => p.t >= x1 - 182.5 * DAY);
  if (!n || pts.length < 2) { box.innerHTML = `<div class="empty note">${t("noHistory")}</div>`; return; }
  const x0 = Math.min(pts[0].t, x1 - 36e5);
  const span = x1 - x0;
  if (span < 182 * DAY) $("cTitle").textContent = t("chartSince").replace("{d}", shortDate(new Date(pts[0].t)));

  const W = box.clientWidth, H = box.clientHeight, m = { l: 100, r: 120, t: 10, b: 22 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const lo = Math.min(...pts.map((p) => p.total)), hi = Math.max(...pts.map((p) => p.total));
  // At least ±0.5 % of headroom, so a few crowns of noise read as a flat line rather than a cliff.
  const pad = Math.max((hi - lo) * 0.12, Math.abs(hi) * 0.005, 1);
  const step = niceStep((hi - lo + 2 * pad) / 4);
  const y0 = Math.floor((lo - pad) / step) * step, y1 = Math.ceil((hi + pad) / step) * step;
  const X = (tm) => m.l + ((tm - x0) / (x1 - x0)) * pw;
  const Y = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * ph;
  const yLabel = step >= 1e5 ? f.compact : f.money; // compact labels would all read "1,01 mil." on a narrow range

  let svg = "";
  for (let v = y0; v <= y1 + step / 2; v += step) {
    svg += `<line class="gridline" x1="${m.l}" x2="${m.l + pw}" y1="${Y(v)}" y2="${Y(v)}"/>
      <text x="${m.l - 10}" y="${Y(v) + 4}" text-anchor="end">${esc(yLabel(v))}</text>`;
  }
  if (span > 120 * DAY) { // month labels
    const d = new Date(x0); d.setDate(1); d.setHours(0, 0, 0, 0);
    for (d.setMonth(d.getMonth() + 1); d.getTime() <= x1; d.setMonth(d.getMonth() + 1)) {
      svg += `<text x="${X(d.getTime())}" y="${H - 4}" text-anchor="middle">${esc(d.toLocaleDateString(loc(), { month: "short" }))}</text>`;
    }
  } else { // 5 evenly spaced labels: times within two days, dates beyond
    for (let i = 0; i <= 4; i++) {
      const tm = x0 + (span * i) / 4, d = new Date(tm);
      const label = span < 2 * DAY ? (span < DAY ? hhmm(d) : `${shortDate(d)} ${hhmm(d)}`) : shortDate(d);
      svg += `<text x="${X(tm)}" y="${H - 4}" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}">${esc(label)}</text>`;
    }
  }
  svg += `<path class="line" d="${pts.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)},${Y(p.total).toFixed(1)}`).join("")}"/>`;
  if (pts.length <= 40) { // sparse history: mark each record
    svg += pts.slice(0, -1).map((p) => `<circle cx="${X(p.t)}" cy="${Y(p.total)}" r="3" fill="var(--fg)" stroke="var(--surface)" stroke-width="1.5"/>`).join("");
  }
  const last = pts[pts.length - 1];
  svg += `<circle cx="${X(last.t)}" cy="${Y(last.total)}" r="4" fill="var(--fg)" stroke="var(--surface)" stroke-width="2"/>
    <text class="endlabel" x="${X(last.t) + 10}" y="${Y(last.total) + 4}">${esc(step >= 1e5 ? f.compact(last.total) : f.money(last.total))}</text>
    <line class="cross" id="cx" y1="${m.t}" y2="${m.t + ph}" visibility="hidden"/>
    <circle id="cdot" r="5" fill="var(--fg)" stroke="var(--surface)" stroke-width="2" visibility="hidden"/>
    <rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent" id="chit"/>`;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t("chart"))}">${svg}</svg><div class="tip" id="ctip" hidden></div>`;

  // Hover (works when Lively's "wallpaper interaction" passes the mouse through).
  const hit = $("chit"), cx = $("cx"), cdot = $("cdot"), tip = $("ctip");
  hit.addEventListener("mousemove", (ev) => {
    const r = box.getBoundingClientRect(), mx = ev.clientX - r.left;
    const p = pts.reduce((a, b) => (Math.abs(X(b.t) - mx) < Math.abs(X(a.t) - mx) ? b : a));
    const px = X(p.t), py = Y(p.total);
    cx.setAttribute("x1", px); cx.setAttribute("x2", px); cx.setAttribute("visibility", "visible");
    cdot.setAttribute("cx", px); cdot.setAttribute("cy", py); cdot.setAttribute("visibility", "visible");
    const parts = [`<b>${f.money(p.total)}</b>`];
    if (p.i != null) parts.push(`<span class="dot" style="background:var(--ibkr)"></span>IBKR ${f.money(p.i)}`);
    if (p.e != null) parts.push(`<span class="dot" style="background:var(--etoro)"></span>eToro ${f.money(p.e)}`);
    tip.innerHTML = `${new Date(p.t).toLocaleString(loc(), { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}<br>${parts.join("<br>")}`;
    tip.hidden = false;
    tip.style.left = Math.min(px + 12, W - tip.offsetWidth) + "px";
    tip.style.top = Math.max(0, py - tip.offsetHeight - 10) + "px";
  });
  hit.addEventListener("mouseleave", () => { tip.hidden = true; cx.setAttribute("visibility", "hidden"); cdot.setAttribute("visibility", "hidden"); });
}

/* ---------- launcher dock ---------- */
// Website shortcuts open in the default browser; game tiles use the launchers' own link schemes
// (steam://rungameid/<app id>, battlenet://<game>), which Windows hands to Steam / Battle.net.
const LINKS = [
  { name: "YouTube", url: "https://www.youtube.com/" },
  { name: "Gmail", url: "https://mail.google.com/" },
  { name: "eToro", url: "https://www.etoro.com/portfolio" },
  { name: "IBKR", url: "https://www.interactivebrokers.com/portal/" },
  { name: "Seznam", url: "https://www.seznam.cz/" },
  { name: "ChatGPT", url: "https://chatgpt.com/" },
];
const GAMES = [
  { name: "Factorio", url: "steam://rungameid/427520", steamId: 427520 },
  { name: "Elden Ring", url: "steam://rungameid/1245620", steamId: 1245620 },
  { name: "World of Warcraft", url: "battlenet://WoW", note: "Battle.net" },
];
function renderDock() {
  const favicon = (url) => `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=64`;
  const links = LINKS.map((l) => `<a class="link" href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(l.url)}">
      <img src="${favicon(l.url)}" alt="">${esc(l.name)}</a>`).join("");
  const games = GAMES.map((g) => g.steamId
    ? `<a class="game" href="${esc(g.url)}" title="${esc(g.name)}" style="background-image:url('https://cdn.cloudflare.steamstatic.com/steam/apps/${g.steamId}/header.jpg')"><span>${esc(g.name)}</span></a>`
    : `<a class="game text" href="${esc(g.url)}" title="${esc(g.name)}"><strong>${esc(g.name)}</strong><span>${esc(g.note || "")}</span></a>`).join("");
  $("dock").innerHTML = `<div class="links">${links}</div><div class="games">${games}</div>`;
}
renderDock();

/* ---------- background frame-rate cap ---------- */
// CSS animations run at the monitor's refresh rate (often 144 Hz). The drift is far too slow to need that,
// so the blob animations are paused and stepped by hand at cfg.fps: the page only repaints on those steps.
(function cappedDrift() {
  const anims = [...document.querySelectorAll(".bg i")].flatMap((el) => el.getAnimations());
  if (!anims.length) return; // reduced motion: nothing animates
  anims.forEach((a) => a.pause());
  let t = 0, last = performance.now();
  const step = () => {
    const now = performance.now(), fps = Math.max(0, Math.min(60, Number(cfg.fps) || 0));
    if (fps) { t += Math.min(now - last, 1000); anims.forEach((a) => { a.currentTime = t; }); }
    last = now;
    setTimeout(step, fps ? 1000 / fps : 1000);
  };
  step();
})();

/* ---------- interactive background ---------- */
// Lively forwards desktop mouse input to the wallpaper when "Wallpaper input" is set to Mouse.
// Move: a glow trails the cursor and the colour field shifts slightly (parallax).
// Click: a colour burst blooms from the click, and the blobs are shoved away from it, then drift back.
(function interactiveBackground() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bg = document.querySelector(".bg"), layer = bg.querySelector(".layer"), glow = $("glow");
  const blobs = [...layer.children];
  const BURST_COLORS = ["255, 40, 70", "200, 30, 120", "255, 110, 40", "255, 95, 150", "170, 20, 45", "255, 165, 60"];
  let tx = innerWidth / 2, ty = innerHeight / 2, gx = tx, gy = ty, raf = 0, idle = 0;

  const follow = () => { // glow eases toward the cursor; the loop stops once it has caught up
    gx += (tx - gx) * 0.07; gy += (ty - gy) * 0.07;
    glow.style.transform = `translate(${gx}px, ${gy}px)`;
    raf = Math.abs(tx - gx) + Math.abs(ty - gy) > 0.5 ? requestAnimationFrame(follow) : 0;
  };

  // Drag: a paint trail cycling through the palette, and the blobs get dragged along like stirred liquid.
  const TRAIL_COLORS = ["255, 40, 70", "215, 30, 110", "255, 95, 150", "255, 110, 40", "255, 165, 60", "230, 50, 60"];
  let dragging = false, buttonsReported = false, lx = 0, ly = 0, travelled = 0, trailIdx = 0, lastStir = 0, stirBack = 0;
  const smear = (x, y, speed) => {
    const size = Math.min(34, 12 + speed * 0.35); // vmax: faster strokes paint wider
    const c = TRAIL_COLORS[trailIdx++ % TRAIL_COLORS.length];
    const s = document.createElement("div");
    s.className = "smear";
    s.style.cssText = `left:${x}px;top:${y}px;width:${size}vmax;height:${size}vmax;margin:${-size / 2}vmax 0 0 ${-size / 2}vmax;` +
      `background:radial-gradient(circle, rgba(${c}, .5) 0%, rgba(${c}, .15) 40%, rgba(${c}, 0) 65%)`;
    s.addEventListener("animationend", () => s.remove());
    bg.appendChild(s);
    const all = bg.querySelectorAll(".smear");
    if (all.length > 70) all[0].remove();
  };
  const stir = (dx, dy) => { // pull every blob along the stroke direction; they drift back after the drag
    const now = performance.now();
    if (now - lastStir < 120) return;
    lastStir = now;
    const d = Math.hypot(dx, dy) || 1, pull = Math.min(9, d * 0.25); // vmax
    for (const w of blobs) {
      w.classList.add("kick");
      w.style.transform = `translate(${(dx / d) * pull}vmax, ${(dy / d) * pull}vmax)`;
    }
    clearTimeout(stirBack);
    stirBack = setTimeout(() => blobs.forEach((w) => { w.classList.remove("kick"); w.style.transform = ""; }), 700);
  };
  const endDrag = () => { dragging = false; };
  addEventListener("mouseup", endDrag);
  addEventListener("blur", endDrag);
  document.addEventListener("mouseleave", endDrag);

  addEventListener("mousemove", (e) => {
    if (!cfg.interactive) return;
    // Trust e.buttons once it has ever been reported, in case Lively doesn't forward mouseup.
    if (e.buttons) buttonsReported = true;
    if (buttonsReported && !(e.buttons & 1)) dragging = false;
    if (dragging) {
      const dx = e.clientX - lx, dy = e.clientY - ly, step = Math.hypot(dx, dy);
      travelled += step;
      if (travelled >= 26) { travelled = 0; smear(e.clientX, e.clientY, step); }
      if (step > 2) stir(dx, dy);
      lx = e.clientX; ly = e.clientY;
    }
    tx = e.clientX; ty = e.clientY;
    glow.classList.add("on");
    layer.style.transform = `translate(${(0.5 - tx / innerWidth) * 4}vmax, ${(0.5 - ty / innerHeight) * 4}vmax)`;
    if (!raf) raf = requestAnimationFrame(follow);
    clearTimeout(idle);
    idle = setTimeout(() => { glow.classList.remove("on"); layer.style.transform = ""; }, 3000);
  }, { passive: true });

  addEventListener("mousedown", (e) => {
    if (!cfg.interactive) return;
    if (e.button === 0) { dragging = true; lx = e.clientX; ly = e.clientY; travelled = 0; }
    const c = BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)];
    const b = document.createElement("div");
    b.className = "burst";
    b.style.left = e.clientX + "px";
    b.style.top = e.clientY + "px";
    b.style.background = `radial-gradient(circle, rgba(${c}, .55) 0%, rgba(${c}, .18) 35%, rgba(${c}, 0) 62%)`;
    b.addEventListener("animationend", () => b.remove());
    bg.appendChild(b);
    const bursts = bg.querySelectorAll(".burst");
    if (bursts.length > 8) bursts[0].remove();

    for (const w of blobs) { // shove each blob away from the click, harder when it's close
      const r = w.firstElementChild.getBoundingClientRect();
      const dx = r.left + r.width / 2 - e.clientX, dy = r.top + r.height / 2 - e.clientY;
      const d = Math.hypot(dx, dy) || 1, force = Math.min(1, 700 / d) * 10; // vmax
      w.classList.add("kick");
      w.style.transform = `translate(${(dx / d) * force}vmax, ${(dy / d) * force}vmax)`;
      clearTimeout(w._back);
      w._back = setTimeout(() => { w.classList.remove("kick"); w.style.transform = ""; }, 1400);
    }
  });
})();

/* ---------- Lively integration ---------- */
let reloadTimer = null, cityChanged = false;
function scheduleReload() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    tick();
    if (cityChanged) { cityChanged = false; loadWeather(); } else renderWeather();
    loadPortfolio();
  }, 400);
}
// Lively calls this once per property on load, and again whenever a setting changes.
function applyProperty(name, val) {
  if (!(name in cfg)) return;
  val = typeof val === "string" ? val.trim() : val;
  if (name === "city" && val !== cfg.city) cityChanged = true;
  cfg[name] = val;
}
window.livelyPropertyListener = (name, val) => { applyProperty(name, val); scheduleReload(); };
for (const [n, v] of window.__livelyQueue || []) applyProperty(n, v);

/* ---------- start ---------- */
// Give Lively a moment to deliver settings, so the first load already uses them.
cityChanged = false;
tick();
setInterval(tick, 1000);
setTimeout(() => {
  loadWeather();
  loadFx().then(loadPortfolio);
}, 600);
setInterval(loadWeather, 15 * 60 * 1000);
setInterval(loadPortfolio, 5 * 60 * 1000);
setInterval(loadFx, 60 * 60 * 1000);
let resizeTimer = null;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 200); });
})();
