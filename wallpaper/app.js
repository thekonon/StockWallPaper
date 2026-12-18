// Desk Info wallpaper app. Loaded by index.html, from GitHub Pages or the bundled copy.
(function () {
"use strict";
if (window.__deskinfoStarted) return; // the loader's fallback can race a slow remote load
window.__deskinfoStarted = true;

document.body.innerHTML = `
<div class="bg"></div>
<div class="wrap">
  <div class="col">
    <div class="clock">
      <div class="time" id="time">--:--</div>
      <div class="date" id="date"></div>
    </div>
    <div class="card">
      <h2><span id="wTitle"></span><span class="stamp" id="wStamp"></span></h2>
      <div id="weather"><div class="note">…</div></div>
    </div>
    <div class="card">
      <h2><span>Portfolio</span><span class="stamp" id="pStamp"></span></h2>
      <div id="portfolio"><div class="note">…</div></div>
    </div>
  </div>
</div>`;

/* ---------- settings (overridden by Lively's Customize panel) ---------- */
const CURRENCIES = ["CZK", "USD", "EUR"];
const LANGS = ["cs", "en"];
const cfg = {
  city: "Praha",        // weather location, looked up by name
  apiKey: "",
  holdings: "AAPL:10, MSFT:5",
  currency: 0,          // index into CURRENCIES
  lang: 0,              // index into LANGS
  showHoldings: true,
  useIbkr: true,        // use positions.js from ibkr-sync.ps1
  useEtoro: true,       // use etoro.js from etoro-sync.ps1
  maxRows: 12,          // holdings rows to list; the rest collapse into "+N more"
  seconds: false,
};

const T = {
  cs: { portfolio: "Portfolio", today: "dnes", feels: "pocitově", wind: "vítr", hum: "vlhkost",
        needKey: "Vlož Finnhub API klíč a své akcie v Lively → Přizpůsobit.",
        noHold: "Zadej akcie ve formátu AAPL:10, MSFT:5", fail: "Nepodařilo se načíst data", unknown: "neznámý symbol", eod: "závěr.", more: "dalších" },
  en: { portfolio: "Portfolio", today: "today", feels: "feels", wind: "wind", hum: "humidity",
        needKey: "Add your Finnhub API key and holdings in Lively → Customize.",
        noHold: "Enter holdings like AAPL:10, MSFT:5", fail: "Couldn't load data", unknown: "unknown symbol", eod: "close", more: "more" },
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

const $ = (id) => document.getElementById(id);
const L = () => LANGS[cfg.lang] || "cs";
const t = (k) => T[L()][k];
const loc = () => (L() === "cs" ? "cs-CZ" : "en-GB");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hhmm = (d) => d.toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" });

/* ---------- clock ---------- */
function tick() {
  const d = new Date();
  $("time").textContent = d.toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit", second: cfg.seconds ? "2-digit" : undefined });
  $("date").textContent = d.toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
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

/* ---------- portfolio ---------- */
function parseHoldings(s) {
  return String(s || "").split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = x.match(/^([A-Za-z0-9.\-:^=]+?)\s*[: ]\s*([\d.,]+)$/);
    return m ? { sym: m[1].toUpperCase(), qty: parseFloat(m[2].replace(",", ".")), cur: "USD", mark: 0 } : null;
  }).filter((h) => h && h.qty > 0);
}

// Broker files are written next to this page by the sync scripts:
//   positions.js (ibkr-sync.ps1)  -> window.IBKR
//   etoro.js     (etoro-sync.ps1) -> window.ETORO
function loadDataFile(file, globalName) {
  return new Promise((done) => {
    const id = "data-" + globalName;
    document.getElementById(id)?.remove();
    const s = document.createElement("script");
    s.id = id;
    s.src = file + "?" + Date.now();
    s.onload = () => done(window[globalName] || null);
    s.onerror = () => done(null);
    document.head.appendChild(s);
  });
}
async function getHoldings() {
  const [ibkr, etoro] = await Promise.all([
    cfg.useIbkr ? loadDataFile("positions.js", "IBKR") : null,
    cfg.useEtoro ? loadDataFile("etoro.js", "ETORO") : null,
  ]);
  const out = [];
  for (const [broker, d] of [["IBKR", ibkr], ["eToro", etoro]]) {
    for (const p of (d && d.positions) || []) {
      out.push({ sym: p.symbol, qty: p.quantity, cur: p.currency, mark: p.markPrice,
                 canLive: p.live ?? p.currency === "USD", broker });
    }
  }
  if (out.length) return out;
  return parseHoldings(cfg.holdings).map((h) => ({ ...h, canLive: true, broker: "" }));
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

let pf = null;
async function loadPortfolio() {
  const holdings = await getHoldings();
  if (!holdings.length) { $("portfolio").innerHTML = `<div class="note">${t(cfg.apiKey ? "noHold" : "needKey")}</div>`; $("pStamp").textContent = ""; return; }
  if (!fx) await loadFx();
  // Finnhub's free plan only has US listings: live quotes for US stocks, the broker's last price for the rest.
  const quotes = {};
  if (cfg.apiKey) {
    const syms = [...new Set(holdings.filter((h) => h.canLive).map((h) => h.sym))];
    await Promise.all(syms.map(async (sym) => {
      try {
        const q = await getJSON(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(sym)}&token=${encodeURIComponent(cfg.apiKey)}`);
        if (q && q.c > 0) quotes[sym] = q;
      } catch {}
    }));
  }
  const items = holdings.map((h) => {
    const q = h.canLive && quotes[h.sym];
    return q ? { ...h, price: q.c, prev: q.pc || q.c, dp: q.dp ?? 0, live: true }
             : { ...h, price: h.mark || 0, prev: h.mark || 0, dp: 0, live: false };
  });
  if (items.some((x) => x.live) || !pf) {
    pf = { items, at: Date.now() };
    localStorage.setItem("pf", JSON.stringify(pf));
  }
  renderPortfolio();
}
function renderPortfolio() {
  if (!pf || !pf.items) pf = JSON.parse(localStorage.getItem("pf") || "null");
  if (!pf || !pf.items) return;
  let cur = CURRENCIES[cfg.currency] || "CZK";
  if (!fx || !fx[cur]) cur = "USD";
  const conv = (v, from) => (fx && fx[from] ? (v / fx[from]) * (fx[cur] || 1) : v);
  const money = (v) => new Intl.NumberFormat(loc(), { style: "currency", currency: cur, maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 }).format(v);
  const pct = (v) => (v > 0 ? "+" : "") + v.toFixed(2).replace(".", L() === "cs" ? "," : ".") + " %";

  // Totals, per-broker subtotals, and rows merged by symbol (same stock held at both brokers = one row).
  let total = 0, prev = 0;
  const byBroker = {}, bySym = new Map();
  for (const h of pf.items) {
    const value = conv(h.price * h.qty, h.cur), before = conv(h.prev * h.qty, h.cur);
    total += value; prev += before;
    if (h.broker) byBroker[h.broker] = (byBroker[h.broker] || 0) + value;
    const r = bySym.get(h.sym) || { sym: h.sym, value: 0, prev: 0, live: false, known: false };
    r.value += value; r.prev += before; r.live ||= h.live; r.known ||= h.price > 0;
    bySym.set(h.sym, r);
  }
  const sorted = [...bySym.values()].sort((a, b) => b.value - a.value);
  const max = Math.max(1, Math.round(cfg.maxRows) || sorted.length);
  const shown = sorted.slice(0, max), hidden = sorted.slice(max);
  let rows = shown.map((r) => {
    const dp = r.prev ? ((r.value - r.prev) / r.prev) * 100 : 0;
    return `<div class="sym">${esc(r.sym)}</div>
      <div class="val">${r.known ? money(r.value) : t("unknown")}</div>
      <div class="pct ${r.live ? (dp >= 0 ? "up" : "down") : "eod"}">${r.live ? pct(dp) : t("eod")}</div>`;
  }).join("");
  if (hidden.length) {
    rows += `<div class="sym more">+${hidden.length} ${t("more")}</div>
      <div class="val">${money(hidden.reduce((s, r) => s + r.value, 0))}</div><div></div>`;
  }
  const brokers = Object.keys(byBroker);
  const split = brokers.length > 1 ? `<div class="split">${brokers.map((b) => `${b} ${money(byBroker[b])}`).join(" · ")}</div>` : "";
  const diff = total - prev, diffPct = prev ? (diff / prev) * 100 : 0;
  $("portfolio").innerHTML = `
    <div class="total">${money(total)}</div>
    <div class="chg ${diff >= 0 ? "up" : "down"}">${diff >= 0 ? "▲" : "▼"} ${money(Math.abs(diff))} (${pct(diffPct)}) ${t("today")}</div>
    ${split}
    ${cfg.showHoldings ? `<div class="rows">${rows}</div>` : ""}`;
  $("pStamp").textContent = hhmm(new Date(pf.at));
}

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
})();
