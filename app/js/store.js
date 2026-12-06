/* Vachari – Daten, Speicher und Rechnung
 *
 * Alles bleibt auf dem Handy (localStorage). Nur die Suchwörter und die Rechen-Einstellungen gehen
 * an deinen eigenen Google-Wächter (siehe watch.js), damit er dir die richtigen E-Mails schickt.
 */
"use strict";

const STORE_KEY = "vachari-data";
const SAFETY_KEY = "vachari-vor-import";

/** Wo verkauft wird: Suche (zum Preisvergleich) und Seite zum Inserieren */
const PLATFORMS = {
  willhaben: {
    name: "willhaben",
    search: q => "https://www.willhaben.at/iad/kaufen-und-verkaufen/marktplatz?keyword=" + encodeURIComponent(q),
    sell: "https://www.willhaben.at/iad/anzeigenaufgabe",
    titleMax: 0,
  },
  vinted: {
    name: "Vinted",
    search: q => "https://www.vinted.at/catalog?search_text=" + encodeURIComponent(q),
    sell: "https://www.vinted.at/items/new",
    titleMax: 0,
  },
  ebay: {
    name: "eBay",
    // nur verkaufte Angebote – zeigt, was Leute wirklich bezahlt haben
    search: q => "https://www.ebay.at/sch/i.html?_nkw=" + encodeURIComponent(q) + "&LH_Sold=1&LH_Complete=1",
    sell: "https://www.ebay.at/sl/sell",
    titleMax: 80,
  },
};
const PLATFORM_KEYS = Object.keys(PLATFORMS);

const STATUSES = ["gemerkt", "gekauft", "inseriert", "verkauft"];
const STATUS_LABEL = { gemerkt: "Gemerkt", gekauft: "Gekauft", inseriert: "Inseriert", verkauft: "Verkauft" };
const CONDITIONS = ["Neu, originalverpackt", "Neu", "Neuwertig", "Sehr gut", "Gut", "Gebraucht mit Gebrauchsspuren", "Defekt / für Bastler"];

function defaultSettings() {
  return {
    feePct: 18, vatPct: 20, vatOn: true,          // Aurena: 18 % Auktionsgebühr, darauf 20 % MwSt. (privat = Kosten)
    minProfit: 50, minRoi: 30,                    // ab wann sich ein Kauf lohnt
    transport: 0,                                 // Abholung/Transport pauschal je Posten
    fees: { willhaben: 0, vinted: 0, ebay: 10 },  // Verkaufsgebühr in % (bitte selbst prüfen)
    platform: "willhaben",
    notifyMin: 30, active: true,                  // Wächter: E-Mail X Minuten vor Ende
    place: "",                                    // Abholort für Inserate
  };
}
function emptyData() {
  return { version: 1, settings: defaultSettings(), searches: [], items: [], draft: null };
}

function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function num(v) { const n = Number(v); return isFinite(n) ? n : 0; }
function clamp(v, min, max, std) {
  if (v === null || v === undefined || v === "") return std;
  const n = Number(v);
  return isFinite(n) ? Math.min(max, Math.max(min, n)) : std;
}
function optMoney(v) { const n = Number(v); return isFinite(n) && n > 0 ? round2(n) : null; }
function str(v, max) { return String(v === null || v === undefined ? "" : v).slice(0, max || 500); }

function newId() {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return Date.now().toString(36) + "-" + Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
}

function normalizeSettings(s) {
  const d = defaultSettings();
  s = s && typeof s === "object" ? s : {};
  const fees = s.fees && typeof s.fees === "object" ? s.fees : {};
  return {
    feePct: clamp(s.feePct, 0, 100, d.feePct),
    vatPct: clamp(s.vatPct, 0, 100, d.vatPct),
    vatOn: s.vatOn !== false,
    minProfit: clamp(s.minProfit, 0, 1e6, d.minProfit),
    minRoi: clamp(s.minRoi, 0, 1000, d.minRoi),
    transport: clamp(s.transport, 0, 1e5, d.transport),
    fees: {
      willhaben: clamp(fees.willhaben, 0, 100, d.fees.willhaben),
      vinted: clamp(fees.vinted, 0, 100, d.fees.vinted),
      ebay: clamp(fees.ebay, 0, 100, d.fees.ebay),
    },
    platform: PLATFORMS[s.platform] ? s.platform : d.platform,
    notifyMin: clamp(s.notifyMin, 10, 24 * 60, d.notifyMin),
    active: s.active !== false,
    place: str(s.place, 60),
  };
}

function normalizeSearches(list) {
  const seen = {};
  return (Array.isArray(list) ? list : [])
    .map(s => ({ q: str(s && s.q, 60).replace(/\s+/g, " ").trim(), maxBid: optMoney(s && s.maxBid), resale: optMoney(s && s.resale) }))
    .filter(s => { const k = s.q.toLowerCase(); if (!s.q || seen[k]) return false; seen[k] = true; return true; })
    .slice(0, 25);
}

function normalizeListing(l) {
  if (!l || typeof l !== "object") return null;
  return {
    platform: PLATFORMS[l.platform] ? l.platform : "willhaben",
    title: str(l.title, 120), condition: CONDITIONS.includes(l.condition) ? l.condition : "Gut",
    included: str(l.included, 300), defects: str(l.defects, 300), desc: str(l.desc, 2000),
    price: optMoney(l.price), vb: l.vb !== false, place: str(l.place, 60), ship: l.ship === true, privat: l.privat !== false,
  };
}

function normalizeItem(x) {
  if (!x || typeof x !== "object" || typeof x.id !== "string" || !x.id) return null;
  const now = new Date().toISOString();
  const snap = x.calc && typeof x.calc === "object" ? x.calc : {};
  return {
    id: x.id.slice(0, 60),
    status: STATUSES.includes(x.status) ? x.status : "gemerkt",
    title: str(x.title, 150), url: /^https:\/\//.test(String(x.url || "")) ? str(x.url, 300) : "",
    img: /^https:\/\//.test(String(x.img || "")) ? str(x.img, 300) : "",
    bid: round2(Math.max(0, num(x.bid))), transport: round2(Math.max(0, num(x.transport))), repair: round2(Math.max(0, num(x.repair))),
    platform: PLATFORMS[x.platform] ? x.platform : "willhaben",
    resale: round2(Math.max(0, num(x.resale))), soldPrice: round2(Math.max(0, num(x.soldPrice))),
    note: str(x.note, 500),
    // Gebühren zum Zeitpunkt des Kaufs merken – spätere Änderungen in den Einstellungen ändern alte Käufe nicht
    calc: { feePct: clamp(snap.feePct, 0, 100, 18), vatPct: clamp(snap.vatPct, 0, 100, 20), vatOn: snap.vatOn !== false, sellFeePct: clamp(snap.sellFeePct, 0, 100, 0) },
    listing: normalizeListing(x.listing),
    created: str(x.created || now, 30), updated: str(x.updated || now, 30),
    boughtDate: str(x.boughtDate, 10), soldDate: str(x.soldDate, 10),
  };
}

function normalize(d) {
  if (!d || typeof d !== "object") return emptyData();
  return {
    version: 1,
    settings: normalizeSettings(d.settings),
    searches: normalizeSearches(d.searches),
    items: (Array.isArray(d.items) ? d.items : []).map(normalizeItem).filter(Boolean),
    draft: normalizeListing(d.draft),
  };
}

// ---------------- Speicher ----------------
let memoryFallback = null;
function storageGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return memoryFallback && memoryFallback[key] || null; }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, value); return true; }
  catch (e) { memoryFallback = memoryFallback || {}; memoryFallback[key] = value; return false; }
}
function storageRemove(key) {
  try { localStorage.removeItem(key); } catch (e) { if (memoryFallback) delete memoryFallback[key]; }
}

function loadData() {
  try { const raw = storageGet(STORE_KEY); if (raw) return normalize(JSON.parse(raw)); } catch (e) { /* defekt */ }
  return emptyData();
}
let DB = loadData();

function saveData() {
  const ok = storageSet(STORE_KEY, JSON.stringify(DB));
  if (!ok && typeof toast === "function") toast(tr("Achtung: Speichern fehlgeschlagen – bitte sofort eine Sicherung erstellen."), "error");
  return ok;
}

// ---------------- Rechnung ----------------
/** Faktor auf das Gebot: Auktionsgebühr und (wenn privat) MwSt. – z. B. 1,18 × 1,20 = 1,416 */
function costFactor(c) { return (1 + c.feePct / 100) * (c.vatOn ? 1 + c.vatPct / 100 : 1); }

/** Gebühren-Satz aus den Einstellungen (für neue Rechnungen) */
function currentCalc(platform) {
  const s = DB.settings;
  return { feePct: s.feePct, vatPct: s.vatPct, vatOn: s.vatOn, sellFeePct: s.fees[platform] || 0 };
}

/**
 * Lohnt sich das? d = {bid, transport, repair, resale}, c = {feePct, vatPct, vatOn, sellFeePct}
 * Gibt Kosten, Gewinn, Rendite und das höchste sinnvolle Gebot zurück.
 */
function calcDeal(d, c) {
  const s = DB.settings;
  const k = costFactor(c);
  const bid = Math.max(0, num(d.bid)), transport = Math.max(0, num(d.transport)), repair = Math.max(0, num(d.repair));
  const resale = Math.max(0, num(d.resale));
  const fee = bid * c.feePct / 100;
  const vat = c.vatOn ? (bid + fee) * c.vatPct / 100 : 0;
  const auction = bid + fee + vat;
  const cost = auction + transport + repair;
  const sellFee = resale * c.sellFeePct / 100;
  const net = resale - sellFee;
  const profit = net - cost;
  const roi = cost > 0 ? profit / cost * 100 : 0;
  let maxBid = null;
  if (resale > 0) {
    const byProfit = (net - transport - repair - s.minProfit) / k;
    const byRoi = (net / (1 + s.minRoi / 100) - transport - repair) / k;
    maxBid = Math.max(0, Math.floor(Math.min(byProfit, byRoi)));
  }
  const verdict = !(resale > 0) || !(bid > 0) ? "" : (profit >= s.minProfit && roi >= s.minRoi) ? "good" : profit > 0 ? "meh" : "bad";
  return { k, bid, fee, vat, auction, transport, repair, cost, resale, sellFee, net, profit, roi, maxBid, verdict };
}

/** Rechnung für eine gespeicherte Ware (verkauft: tatsächlicher Preis, sonst der geplante) */
function itemDeal(it) {
  const resale = it.status === "verkauft" && it.soldPrice > 0 ? it.soldPrice : it.resale;
  return calcDeal({ bid: it.bid, transport: it.transport, repair: it.repair, resale }, it.calc);
}

function itemsOf(status) { return status === "alle" ? DB.items.slice() : DB.items.filter(i => i.status === status); }

function summary() {
  let profit = 0, sold = 0, stockCost = 0, stock = 0, revenue = 0;
  DB.items.forEach(it => {
    const d = itemDeal(it);
    if (it.status === "verkauft") { sold++; profit += d.profit; revenue += d.net; }
    else if (it.status === "gekauft" || it.status === "inseriert") { stock++; stockCost += d.cost; }
  });
  return { profit, sold, stockCost, stock, revenue };
}

// ---------------- Datum & Zahlen ----------------
function toISO(d) {
  const z = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function todayISO() { return toISO(new Date()); }
function fmtDate(iso) {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

/** "1.234,56" oder "1234.56" oder "1 234,5" → Zahl (NaN bei Unsinn). "12.000" = zwölftausend. */
function parseNum(s) {
  let t = String(s == null ? "" : s).trim().replace(/[\s '€%]/g, "");
  if (!t) return NaN;
  const c = t.lastIndexOf(","), p = t.lastIndexOf(".");
  if (c >= 0 && p >= 0) {
    t = c > p ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (c >= 0) {
    t = (t.match(/,/g).length > 1) ? t.replace(/,/g, "") : t.replace(",", ".");
  } else if ((t.match(/\./g) || []).length > 1 || /^-?\d{1,3}\.\d{3}$/.test(t)) {
    t = t.replace(/\./g, "");
  }
  if (!/^-?\d*\.?\d+$/.test(t)) return NaN;
  return Number(t);
}
function fmtNum(n, digits = 2) {
  return new Intl.NumberFormat(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(n) || 0);
}
function fmtEUR(n, digits = 2) { return fmtNum(n, digits) + " €"; }
function fmtPct(n) { return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(Number(n) || 0) + " %"; }
/** Zahl fürs Eingabefeld (Komma, keine Tausenderpunkte) */
function inputNum(n) {
  if (n === null || n === undefined || n === "" || isNaN(n) || Number(n) === 0) return "";
  return String(round2(n)).replace(".", ",");
}

// ---------------- Sicherung ----------------
function backupJSON() {
  return JSON.stringify({ app: "Vachari", saved: new Date().toISOString(), data: DB }, null, 1);
}
function parseBackup(text) {
  const o = JSON.parse(text);
  if (!o || o.app !== "Vachari" || !o.data || typeof o.data !== "object") throw new Error("not-vachari");
  return normalize(o.data);
}
function saveSafetyCopy() { storageSet(SAFETY_KEY, JSON.stringify(DB)); }
function getSafetyCopy() {
  try { const raw = storageGet(SAFETY_KEY); return raw ? normalize(JSON.parse(raw)) : null; } catch (e) { return null; }
}
