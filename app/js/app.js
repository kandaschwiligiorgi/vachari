/* Vachari – Oberfläche */
"use strict";

const APP_VERSION = "1.0.3";
// Ab dieser Version liefert der Google-Wächter das echte aktuelle Gebot (ältere zeigen den Rufpreis)
const WATCHER_VERSION = "1.0.2";
const CALC_KEY = "vachari-rechner";
const INSTALL_OFF_KEY = "vachari-install-hinweis-aus";

// connMode: "" | "setup" | "code" (gewählter Weg beim Verbinden), connErr: Fehler beim Verbinden (bleibt stehen)
const ui = {
  page: "angebote", lotFilter: "", wareFilter: "alle", open: "", listingFor: "", searchEdit: "",
  connMode: "", connErr: "", connVal: { url: "", code: "" }, connBusy: false,
};
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const AURENA_LOT = "https://www.aurena.at/posten/";
const httpsUrl = u => /^https:\/\/[^\s"'<>]+$/.test(String(u || ""));

/** Aurena zeigt einen Posten nur mit Namen hinter der Nummer: …/posten/5664029/Schlagbohrmaschine_0Makita */
function aurenaSlug(t) {
  const s = String(t || "").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss")
    .replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ").filter(Boolean).slice(0, 8).join("_0");
  return s || "posten";
}
function aurenaLink(lid, title) { return AURENA_LOT + lid + "/" + aurenaSlug(title); }
/** Ältere Links ohne Namen (…/posten/5664029) reparieren */
function fixAurenaUrl(u, title) {
  const m = String(u || "").match(/^https:\/\/www\.aurena\.at\/posten\/(\d+)\/?$/);
  return m ? aurenaLink(m[1], title) : String(u || "");
}

/** Kurze Suchwörter für willhaben & Co. Lange Aurena-Titel („Zweihandwinkelschleifer Makita GA9020“) finden dort nichts.
 *  Gleiche Regeln wie suchWorte() im Google-Script. */
const FILLER_WORDS = ["posten", "konvolut", "stk", "stück", "stueck", "st", "ca", "inkl", "inklusive", "mit", "und", "ohne", "für", "fuer",
  "gebraucht", "neuwertig", "neu", "ovp", "defekt", "original", "diverse", "div", "verschiedene", "sonstiges", "teilweise",
  "funktionsfähig", "funktionstüchtig", "zustand", "von", "der", "die", "das", "den", "dem", "im", "in", "an", "auf", "zu", "aus",
  "u", "a", "bzw", "etc", "set"];
function searchWords(title) {
  const raw = String(title || "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ");
  const parts = raw.replace(/[^0-9A-Za-zÀ-ÖØ-öø-ÿ-]+/g, " ").split(" ")
    .map(w => w.replace(/^-+|-+$/g, "")).filter(Boolean);
  const seen = {};
  const words = [];
  parts.forEach((w, i) => {
    if (FILLER_WORDS.includes(w.toLowerCase())) return;
    if (/^\d+x$/i.test(w)) return;                                  // „2x“
    if (/^\d+$/.test(w) && (i === 0 || w.length >= 4)) return;      // Stückzahl vorne, lange Typennummer „9029“
    if (/\d/.test(w) && /[a-z]/i.test(w) && w.length >= 5) return;  // Typennummer „GA9020“, „9558HNR“
    const short = w.replace(/^(einhand|zweihand|profi|industrie)(?=[a-zäöüß]{5})/i, "");   // „Einhandwinkelschleifer“ → „Winkelschleifer“
    if (short !== w) w = short.charAt(0).toUpperCase() + short.slice(1);
    if (seen[w.toLowerCase()]) return;
    seen[w.toLowerCase()] = true;
    words.push(w);
  });
  return words.slice(0, 3).join(" ") || raw.replace(/\s+/g, " ").trim().slice(0, 60);
}

let toastTimer = null;
function toast(msg, kind) {
  const el = $("#toast");
  el.textContent = msg;
  el.className = "toast" + (kind === "error" ? " error" : "");
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, kind === "error" ? 4500 : 2400);
}

function fmtTime(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const z = n => String(n).padStart(2, "0");
  return (toISO(d) === todayISO() ? "" : fmtDate(toISO(d)) + " ") + z(d.getHours()) + ":" + z(d.getMinutes());
}
function fmtEnd(ms) {
  try {
    return new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
  } catch (e) { return fmtTime(ms); }
}
function restText(ms) {
  if (ms <= 0) return tr("beendet");
  const min = Math.round(ms / 60000);
  if (min < 1) return tr("endet gleich");
  if (min < 60) return tr("noch {m} Min.", { m: min });
  const h = Math.floor(min / 60);
  if (h < 48) return tr("noch {h} Std. {m} Min.", { h, m: min % 60 });
  return tr("noch {d} Tage", { d: Math.floor(h / 24) });
}
/** Zahlen im Inserat immer österreichisch schreiben (die Plattformen sind in Österreich) */
function fmtAT(n) { return new Intl.NumberFormat("de-AT", { maximumFractionDigits: 2 }).format(Number(n) || 0); }

// ======================================================================
// Rechner-Eingaben (bleiben gespeichert, auch wenn die App geschlossen wird)
// ======================================================================
function blankCalc() {
  const s = DB.settings;
  // q: eigene Suchwörter für den Preisvergleich ("" = automatisch aus dem Titel)
  return { title: "", url: "", img: "", bid: "", transport: s.transport ? inputNum(s.transport) : "", repair: "", resale: "", platform: s.platform, q: "" };
}
function calcQuery() { return String(CALC.q || "").trim() || searchWords(CALC.title); }
let CALC = (function () {
  try { const c = JSON.parse(storageGet(CALC_KEY)); if (c && typeof c === "object") return Object.assign(blankCalc(), c); } catch (e) { /* neu */ }
  return blankCalc();
})();
if (!PLATFORMS[CALC.platform]) CALC.platform = DB.settings.platform;
function saveCalc() { storageSet(CALC_KEY, JSON.stringify(CALC)); }
function moneyVal(s) { const n = parseNum(s); return isFinite(n) && n > 0 ? n : 0; }
function calcInput() {
  return { bid: moneyVal(CALC.bid), transport: moneyVal(CALC.transport), repair: moneyVal(CALC.repair), resale: moneyVal(CALC.resale) };
}

// ======================================================================
// Seiten
// ======================================================================
let pendingRender = false;
const PAGE_TITLE = { angebote: "Vachari", pruefen: "Prüfen", ware: "Meine Ware", inserat: "Inserat", einst: "Einstellungen" };
function render() {
  pendingRender = false;
  document.querySelectorAll("#tabbar button").forEach(b => b.classList.toggle("on", b.dataset.page === ui.page));
  if (!PAGE_TITLE[ui.page]) ui.page = "angebote";
  const h = ui.page === "pruefen" ? renderPruefen()
    : ui.page === "ware" ? renderWare()
    : ui.page === "inserat" ? renderInserat()
    : ui.page === "einst" ? renderEinst()
    : renderAngebote();
  $("#pageTitle").textContent = ui.page === "angebote" ? "Vachari" : tr(PAGE_TITLE[ui.page]);
  $("#main").innerHTML = h;
  if (ui.page === "inserat") updateListingOut();
}

/** Tippt gerade jemand? Dann die Seite nicht unter den Fingern neu aufbauen. */
function isTyping() {
  const a = document.activeElement;
  return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $("#main").contains(a);
}
function softRender() { if (isTyping()) pendingRender = true; else render(); }
document.addEventListener("focusout", () => {
  setTimeout(() => { if (pendingRender && !isTyping()) render(); }, 300);
});
/** Der Wächter hat geantwortet (oder arbeitet gerade) */
function watchChanged() { if (ui.page === "angebote" || ui.page === "einst") softRender(); }

// ---------------- Als App speichern ----------------
let installEvt = null;
const isStandalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();          // statt der kleinen Chrome-Leiste zeigt Vachari einen eigenen Knopf
  installEvt = e;
  if (ui.page === "angebote") softRender();
});
window.addEventListener("appinstalled", () => { installEvt = null; softRender(); });

function installCard() {
  if (isStandalone() || storageGet(INSTALL_OFF_KEY)) return "";
  if (!installEvt && !isIOS()) return "";
  return `<section class="card install-card">
    <button type="button" class="install-off" data-act="install-off" aria-label="${esc(tr("Ausblenden"))}">✕</button>
    <b>📲 ${tr("Vachari als App speichern")}</b>
    <p class="small">${tr("Dann startest du Vachari wie jede andere App über ein eigenes Symbol.")}</p>
    ${installEvt ? `<button type="button" class="btn primary block" data-act="install">${tr("Jetzt installieren")}</button>`
      : `<p class="small"><b>${tr("Unten in Safari auf Teilen tippen (Quadrat mit Pfeil) → „Zum Home-Bildschirm“ → „Hinzufügen“.")}</b></p>`}
  </section>`;
}
async function installApp() {
  const e = installEvt;
  if (!e) return;
  installEvt = null;
  try {
    e.prompt();
    const c = await e.userChoice;
    if (c && c.outcome === "accepted") toast(tr("Vachari wird installiert …"));
  } catch (err) { /* Browser hat abgelehnt – über das Menü geht es trotzdem */ }
  render();
}

// ---------------- Updates ----------------
const UPDATE_EVERY_MS = 5 * 60 * 1000;
const upd = { latest: "", state: "", checking: false, lastCheck: 0 };   // state: "" | "latest" | "new" | "offline"

async function checkForUpdate(manual) {
  if (upd.checking) return;
  upd.checking = true; upd.lastCheck = Date.now();
  if (manual) render();
  try {
    const res = await fetch("js/app.js?update-check=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error("http " + res.status);
    const m = (await res.text()).match(/const APP_VERSION = "([^"]+)"/);
    if (!m) throw new Error("format");
    upd.latest = m[1];
    upd.state = m[1] !== APP_VERSION ? "new" : "latest";
  } catch (e) {
    if (manual) upd.state = "offline";
  }
  upd.checking = false;
  if (manual || upd.state === "new") softRender();
}
async function updateNow(btn) {
  if (btn) { btn.disabled = true; btn.textContent = tr("Update wird geladen …"); }
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) await Promise.race([reg.update(), new Promise(r => setTimeout(r, 4000))]);
  } catch (e) { /* egal – Neuladen holt die Dateien trotzdem frisch aus dem Netz */ }
  location.reload();
}
function updateBanner() {
  if (upd.state !== "new") return "";
  return `<section class="card update-banner">
    <b>✨ ${tr("Neue Version {v} ist da.", { v: esc(upd.latest) })}</b>
    <p class="small">${tr("Deine Daten bleiben beim Aktualisieren erhalten.")}</p>
    <button type="button" class="btn primary block" data-act="update-now">⬇️ ${tr("Jetzt aktualisieren")}</button></section>`;
}
function renderUpdateCard() {
  const info = upd.checking ? ["", tr("Suche nach Updates …")]
    : upd.state === "new" ? ["good", "✨ " + tr("Neue Version {v} ist da.", { v: esc(upd.latest) })]
    : upd.state === "latest" ? ["good", "✓ " + tr("Du hast die neueste Version.")]
    : upd.state === "offline" ? ["bad", "⚠ " + tr("Keine Internetverbindung. Bitte später nochmal versuchen.")]
    : null;
  return `<section class="card"><h2>🔄 ${tr("Updates")}</h2>
    <p class="small">${tr("Installierte Version: {v}", { v: APP_VERSION })}</p>
    ${W.data && W.data.version ? `<p class="small">${esc(tr("Wächter bei Google: Version {v}", { v: W.data.version }))}${watcherOutdated() ? ` – <b>${tr("veraltet, bitte „Neue Version“ bereitstellen")}</b>` : ""}</p>` : ""}
    ${info ? `<p class="sync-state ${info[0]}">${info[1]}</p>` : ""}
    ${upd.state === "new"
      ? `<button type="button" class="btn primary block" data-act="update-now">⬇️ ${tr("Jetzt aktualisieren")}</button>`
      : `<button type="button" class="btn block" data-act="update-check"${upd.checking ? " disabled" : ""}>🔄 ${tr("Nach Updates suchen")}</button>`}
    <p class="small">${tr("Nach dem Hochladen bei GitHub dauert es 1–2 Minuten, bis die neue Version gefunden wird.")}</p>
  </section>`;
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && navigator.onLine !== false && Date.now() - upd.lastCheck > UPDATE_EVERY_MS) checkForUpdate(false);
});

// ======================================================================
// Seite „Angebote“: was der Wächter auf Aurena gefunden hat
// ======================================================================
function welcomeCard() {
  return `<section class="card welcome"><h2>👋 ${tr("Willkommen bei Vachari")}</h2>
    <p>${tr("Vachari beobachtet Aurena für dich und schickt dir eine E-Mail, kurz bevor eine passende Auktion endet. Du entscheidest dann: kaufen oder nicht.")}</p>
    <ol>
      <li>${tr("Den Google-Wächter einrichten (Anleitung, Schritt 2).")}</li>
      <li>${tr("Oben rechts ⚙ antippen und die Adresse des Wächters einfügen.")}</li>
      <li>${tr("Suchwörter eintragen, z. B. „Makita“ oder „Kaffeevollautomat“.")}</li>
    </ol>
    <button type="button" class="btn primary block" data-act="nav" data-page="einst">${tr("Zu den Einstellungen")}</button>
    <p class="small">${tr("Der Rechner unter „Prüfen“ funktioniert auch ohne Wächter.")}</p>
  </section>`;
}

function watchStatusHTML() {
  const d = W.data || {};
  let h = "";
  if (W.err) h += `<p class="sync-state bad">⚠ ${esc(watchErrorText(W.err, W.errDetail))}</p>`;
  if (d.lastError) h += `<p class="sync-state bad">⚠ ${esc(tr("Problem beim letzten Durchlauf: {x}", { x: d.lastError }))}</p>`;
  if (watcherOutdated()) h += `<p class="sync-state bad">⚠ ${esc(tr("Dein Wächter bei Google ist noch Version {v} und zeigt deshalb den Rufpreis statt des aktuellen Gebots. Bei Google: Bereitstellen → Bereitstellungen verwalten → ✏️ → Version „Neue Version“ → Bereitstellen.", { v: d.version }))}</p>`;
  if (!DB.settings.active) h += `<p class="sync-state">⏸ ${tr("Der Wächter ist ausgeschaltet – es kommen keine E-Mails.")}</p>`;
  else if (W.data && !d.takt) h += `<p class="sync-state bad">⚠ ${tr("Die Automatik läuft noch nicht. Unter ⚙ auf „An Wächter senden“ tippen.")}</p>`;
  else if (W.data) h += `<p class="sync-state good">✓ ${tr("Wächter aktiv – E-Mail {m} vor Auktionsende.", { m: durationText(DB.settings.notifyMin) })}</p>`;
  h += `<p class="small">${d.lastRun ? tr("Zuletzt auf Aurena nachgesehen: {t}", { t: fmtTime(d.lastRun) }) : tr("Noch nicht auf Aurena nachgesehen.")}</p>`;
  return h;
}

/** true, wenn der Google-Wächter eine ältere Version als WATCHER_VERSION meldet */
function watcherOutdated() {
  const v = W.data && W.data.version;
  if (!v) return false;
  const a = String(v).split(".").map(n => parseInt(n, 10) || 0);
  const b = WATCHER_VERSION.split(".").map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0);
  }
  return false;
}

function durationText(min) {
  if (min < 60) return tr("{n} Minuten", { n: min });
  if (min === 60) return tr("1 Stunde");
  if (min < 1440) return tr("{n} Stunden", { n: Math.round(min / 6) / 10 });
  return tr("1 Tag");
}

function renderAngebote() {
  let h = updateBanner() + installCard();
  if (!watchOn()) return h + welcomeCard();
  const d = W.data || {};
  const now = Date.now();
  const lots = (Array.isArray(d.lots) ? d.lots : []).filter(l => l && l.ende > now - 5 * 60000);
  const busy = watchState.busy;
  h += `<section class="card status-card">${watchStatusHTML()}
    <button type="button" class="btn block" data-act="watch-run"${busy ? " disabled" : ""}>${busy === "run" ? "⏳ " + tr("Suche läuft …") : "🔎 " + tr("Jetzt auf Aurena nachsehen")}</button>
  </section>`;
  if (!DB.searches.length) {
    return h + `<section class="card"><p>${tr("Noch keine Suchwörter. Trag unter ⚙ ein, wonach Vachari auf Aurena suchen soll.")}</p>
      <button type="button" class="btn primary block" data-act="nav" data-page="einst">${tr("Suchwörter eintragen")}</button></section>`;
  }
  const words = DB.searches.map(s => s.q);
  if (ui.lotFilter && !words.includes(ui.lotFilter)) ui.lotFilter = "";
  const count = {};
  lots.forEach(l => { count[l.suchwort] = (count[l.suchwort] || 0) + 1; });
  h += `<div class="chips"><button type="button" class="chip${ui.lotFilter ? "" : " on"}" data-act="lot-filter" data-v="">${tr("Alle")} (${lots.length})</button>`
    + words.map(w => `<button type="button" class="chip${ui.lotFilter === w ? " on" : ""}" data-act="lot-filter" data-v="${esc(w)}">${esc(w)} (${count[w] || 0})</button>`).join("")
    + `</div>`;
  const shown = lots.filter(l => !ui.lotFilter || l.suchwort === ui.lotFilter);
  if (!shown.length) {
    return h + `<section class="card"><p class="empty">${d.lastRun
      ? tr("Gerade keine passenden Angebote auf Aurena. Vachari sucht alle 10 Minuten weiter.")
      : tr("Noch nicht gesucht. Tippe auf „Jetzt auf Aurena nachsehen“.")}</p></section>`;
  }
  const s = DB.settings;
  h += `<ul class="lots">${shown.map(lotHTML).join("")}</ul>
    <p class="footer small">${s.vatOn
      ? tr("Gesamtkosten = Gebot + {f} Auktionsgebühr + {v} MwSt.", { f: fmtPct(s.feePct), v: fmtPct(s.vatPct) })
      : tr("Gesamtkosten = Gebot + {f} Auktionsgebühr (ohne MwSt.)", { f: fmtPct(s.feePct) })}${s.transport ? " + " + tr("Transport {x}", { x: fmtEUR(s.transport, 0) }) : ""}</p>`;
  return h;
}

function lotHTML(l) {
  const s = DB.settings;
  const search = DB.searches.find(x => x.q === l.suchwort) || {};
  const c = currentCalc(s.platform);
  const d = calcDeal({ bid: l.preis, transport: s.transport, resale: search.resale || 0 }, c);
  const left = l.ende - Date.now();
  const soon = left > 0 && left <= s.notifyMin * 60000;
  const lid = Math.round(Number(l.lid)) || 0;
  const bids = Number(l.gebote) || 0;
  return `<li class="lot${soon ? " soon" : ""}${left <= 0 ? " ended" : ""}">
    ${httpsUrl(l.bild) ? `<img class="lot-img" src="${esc(l.bild)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="lot-img none">📦</div>`}
    <div class="lot-body">
      <b class="lot-title">${esc(l.titel)}</b>
      <div class="lot-when">⏱ <b>${esc(restText(left))}</b> · ${esc(fmtEnd(l.ende))}</div>
      <div class="lot-price">${bids > 0 ? tr("Aktuelles Gebot") : tr("Rufpreis")}: <b>${fmtEUR(l.preis, 0)}</b> · ${bids > 0 ? (bids === 1 ? tr("1 Gebot (das erste Gebot ist immer der Rufpreis)") : tr("{n} Gebote", { n: bids })) : tr("noch keine Gebote")}</div>
      <div class="small">${tr("Gesamtkosten jetzt: {x}", { x: fmtEUR(d.cost) })}</div>
      ${d.maxBid !== null ? `<div class="lot-deal ${d.verdict}">${tr("Gewinn ca. {g} · Höchstgebot {m}", { g: fmtEUR(d.profit, 0), m: fmtEUR(d.maxBid, 0) })}</div>` : ""}
      <div class="lot-tags"><span class="tag">${esc(l.suchwort)}</span>${l.gemeldet ? `<span class="tag mailed">✉ ${tr("gemeldet")}</span>` : ""}</div>
      <div class="lot-btns">
        <button type="button" class="btn" data-act="lot-check" data-lid="${lid}">🧮 ${tr("Prüfen")}</button>
        <a class="btn" href="${esc(aurenaLink(lid, l.titel))}" target="_blank" rel="noopener">Aurena ↗</a>
        <a class="btn wide" href="${esc(PLATFORMS.willhaben.search(searchWords(l.titel)))}" target="_blank" rel="noopener">🔎 ${tr("Ähnliche auf willhaben")}</a>
      </div>
    </div>
  </li>`;
}

function lotToCalc(lid) {
  const l = ((W.data && W.data.lots) || []).find(x => Math.round(Number(x.lid)) === lid);
  if (!l) return;
  const search = DB.searches.find(x => x.q === l.suchwort) || {};
  CALC = Object.assign(blankCalc(), {
    title: String(l.titel || ""), url: aurenaLink(lid, l.titel), img: httpsUrl(l.bild) ? l.bild : "",
    bid: inputNum(l.preis), resale: search.resale ? inputNum(search.resale) : "",
  });
  saveCalc();
  go("pruefen");
}

// ======================================================================
// Seite „Prüfen“: lohnt sich der Kauf?
// ======================================================================
function moneyInput(name, label, value, extra) {
  return `<label class="field"><span>${label}</span>
    <input name="${name}" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${esc(value)}" placeholder="0 €"${extra || ""}></label>`;
}
function platformSeg(act, current) {
  return `<div class="seg" role="group">${PLATFORM_KEYS.map(p =>
    `<button type="button" class="${p === current ? "on" : ""}" data-act="${act}" data-p="${p}">${PLATFORMS[p].name}</button>`).join("")}</div>`;
}

function renderPruefen() {
  const c = currentCalc(CALC.platform);
  return `<section class="card">
    <form id="calcForm" autocomplete="off" novalidate>
      ${httpsUrl(CALC.img) ? `<img class="calc-img" src="${esc(CALC.img)}" alt="" referrerpolicy="no-referrer">` : ""}
      <label class="field"><span>${tr("Was ist es?")}</span>
        <input name="title" maxlength="150" value="${esc(CALC.title)}" placeholder="${esc(tr("z. B. Akkuschrauber Makita DDF484"))}"></label>
      <div class="row2">
        ${moneyInput("bid", tr("Gebot bei Aurena"), CALC.bid)}
        ${moneyInput("resale", tr("Verkaufspreis (geschätzt)"), CALC.resale)}
      </div>
      <label class="field"><span>${tr("Ähnliche Angebote ansehen – Suchwörter:")}</span>
        <input name="q" maxlength="100" enterkeyhint="done" autocomplete="off" value="${esc(calcQuery())}" placeholder="${esc(tr("z. B. Winkelschleifer Makita"))}"></label>
      <div class="price-check">${PLATFORM_KEYS.map(p =>
        `<a class="btn" data-act="price-link" data-p="${p}" href="${esc(PLATFORMS[p].search(calcQuery()))}" target="_blank" rel="noopener">🔎 ${PLATFORMS[p].name}${p === "ebay" ? " " + tr("(verkauft)") : ""}</a>`).join("")}</div>
      <p class="small">${tr("Was zahlen Leute dafür? Den üblichen Preis oben bei „Verkaufspreis“ eintragen. Findet willhaben nichts: Suchwörter kürzen.")}</p>
      <div class="row2">
        ${moneyInput("transport", tr("Transport / Abholung"), CALC.transport)}
        ${moneyInput("repair", tr("Reparatur / Sonstiges"), CALC.repair)}
      </div>
      <div class="field"><span>${tr("Verkaufen auf (für Gebühr und Inserat-Text)")}</span>${platformSeg("calc-platform", CALC.platform)}</div>
      <label class="field"><span>${tr("Aurena-Link (optional)")}</span>
        <input name="url" type="url" inputmode="url" maxlength="300" value="${esc(CALC.url)}" placeholder="https://www.aurena.at/posten/…"></label>
      <p class="small">${feeLine(c)} <button type="button" class="linkish" data-act="nav" data-page="einst">${tr("ändern")}</button></p>
    </form>
  </section>
  <div id="calcResult">${calcResultHTML(calcDeal(calcInput(), c), c, CALC.platform)}</div>
  <section class="card">
    <div class="btns">
      <button type="button" class="btn primary" data-act="calc-bought">✓ ${tr("Gekauft – zu meiner Ware")}</button>
      <button type="button" class="btn" data-act="calc-keep">☆ ${tr("Merken")}</button>
      <button type="button" class="btn" data-act="calc-clear">${tr("Leeren")}</button>
    </div>
    <p class="small">${tr("Vachari bietet nie selbst. Geboten wird nur auf aurena.at – dort kannst du auch den Biet-Roboter mit deinem Höchstgebot nutzen.")}</p>
  </section>`;
}

function feeLine(c) {
  return c.vatOn
    ? tr("Aurena: {f} Auktionsgebühr + {v} MwSt. (privat).", { f: fmtPct(c.feePct), v: fmtPct(c.vatPct) })
    : tr("Aurena: {f} Auktionsgebühr, MwSt. nicht gerechnet (Firma).", { f: fmtPct(c.feePct) });
}

function calcResultHTML(d, c, platform, soldLabel, hideMax) {
  const s = DB.settings;
  const rows = [
    [tr("Gebot"), d.bid],
    [tr("Auktionsgebühr {p}", { p: fmtPct(c.feePct) }), d.fee],
    c.vatOn ? [tr("MwSt. {p}", { p: fmtPct(c.vatPct) }), d.vat] : null,
    d.transport ? [tr("Transport / Abholung"), d.transport] : null,
    d.repair ? [tr("Reparatur / Sonstiges"), d.repair] : null,
  ].filter(Boolean);
  let h = `<section class="card result ${d.verdict}">`;
  if (d.verdict) {
    const v = { good: ["✅", tr("Lohnt sich")], meh: ["⚠️", tr("Knapp – unter deinem Ziel")], bad: ["⛔", tr("Lohnt sich nicht")] }[d.verdict];
    h += `<div class="verdict">${v[0]} ${v[1]}</div>`;
  }
  h += `<div class="calc">${rows.map(r => `<div class="calc-row"><span>${r[0]}</span><span class="c-val">${fmtEUR(r[1])}</span></div>`).join("")}
    <div class="calc-row total"><span>${tr("Gesamtkosten")}</span><span class="c-val">${fmtEUR(d.cost)}</span></div>`;
  if (d.resale > 0) {
    h += `<div class="calc-row"><span>${soldLabel || tr("Verkauf")}</span><span class="c-val">${fmtEUR(d.resale)}</span></div>`;
    if (d.sellFee) h += `<div class="calc-row"><span>${tr("Gebühr {name} {p}", { name: PLATFORMS[platform].name, p: fmtPct(c.sellFeePct) })}</span><span class="c-val">− ${fmtEUR(d.sellFee)}</span></div>`;
    h += `<div class="calc-row total ${d.profit >= 0 ? "pos" : "neg"}"><span>${tr("Gewinn")} <small>${tr("Rendite {p}", { p: fmtPct(d.roi) })}</small></span><span class="c-val">${fmtEUR(d.profit)}</span></div>`;
  }
  h += `</div>`;
  if (hideMax) {
    // schon gekauft – ein Höchstgebot ist nicht mehr wichtig
  } else if (d.maxBid !== null && !soldLabel) {
    h += `<div class="maxbid"><span>${tr("Dein Höchstgebot")}</span><b>${fmtEUR(d.maxBid, 0)}</b>
      <small>${tr("Bis zu diesem Gebot bleiben mindestens {g} Gewinn und {r} Rendite.", { g: fmtEUR(s.minProfit, 0), r: fmtPct(s.minRoi) })}</small></div>`;
  } else if (d.maxBid === null) {
    h += `<p class="small">${tr("Trag den geschätzten Verkaufspreis ein – dann siehst du Gewinn und dein Höchstgebot.")}</p>`;
  }
  return h + `</section>`;
}

function readCalcForm() {
  const f = $("#calcForm");
  if (!f) return;
  ["title", "url", "bid", "resale", "transport", "repair"].forEach(n => { CALC[n] = f.elements[n].value; });
  // Suchwörter: selbst getippte bleiben, sonst wandern sie automatisch mit dem Titel mit
  const qf = f.elements.q;
  if (qf) {
    if (document.activeElement === qf) CALC.q = qf.value.trim() === searchWords(CALC.title) ? "" : qf.value;
    else if (!String(CALC.q || "").trim()) qf.value = searchWords(CALC.title);
  }
  saveCalc();
  const c = currentCalc(CALC.platform);
  $("#calcResult").innerHTML = calcResultHTML(calcDeal(calcInput(), c), c, CALC.platform);
}

function calcToItem(status) {
  readCalcForm();
  const title = CALC.title.trim();
  if (!title) { toast(tr("Bitte zuerst eintragen, was es ist."), "error"); const t = $("#calcForm [name=title]"); if (t) t.focus(); return; }
  const v = calcInput();
  if (status === "gekauft" && !(v.bid > 0)) { toast(tr("Bitte den Preis eintragen, zu dem du gekauft hast."), "error"); return; }
  const now = new Date().toISOString();
  const it = normalizeItem({
    id: newId(), status, title, url: httpsUrl(CALC.url) ? fixAurenaUrl(CALC.url.trim(), title) : "", img: CALC.img,
    bid: v.bid, transport: v.transport, repair: v.repair, resale: v.resale, platform: CALC.platform,
    calc: currentCalc(CALC.platform), created: now, updated: now, boughtDate: status === "gekauft" ? todayISO() : "",
  });
  DB.items.unshift(it);
  saveData();
  CALC = blankCalc();
  saveCalc();
  toast(status === "gekauft" ? tr("Gespeichert unter „Meine Ware“.") : tr("Gemerkt unter „Meine Ware“."));
  ui.wareFilter = "alle";
  ui.open = it.id;
  go("ware");
}

/** Such-Link (willhaben, Vinted, eBay) kurz vor dem Öffnen auf die aktuellen Suchwörter setzen */
function priceLink(el, ev) {
  readCalcForm();
  const q = calcQuery();
  if (!q || !PLATFORMS[el.dataset.p]) { ev.preventDefault(); toast(tr("Bitte zuerst eintragen, was es ist."), "error"); return; }
  el.href = PLATFORMS[el.dataset.p].search(q);
}

// ======================================================================
// Seite „Meine Ware“
// ======================================================================
function renderWare() {
  const sum = summary();
  let h = `<section class="card hero${sum.profit < 0 ? " neg" : ""}">
    <div class="hero-label">${tr("Gewinn mit verkaufter Ware")}</div>
    <div class="hero-value">${fmtEUR(sum.profit)}</div>
    <div class="hero-sub">${tr("{n} verkauft · {m} im Lager ({x} gebunden)", { n: sum.sold, m: sum.stock, x: fmtEUR(sum.stockCost, 0) })}</div>
  </section>`;
  if (!DB.items.length) {
    return h + `<section class="card"><p class="empty">${tr("Noch keine Ware. Im Rechner „Prüfen“ auf „Gekauft“ oder „Merken“ tippen.")}</p>
      <button type="button" class="btn primary block" data-act="nav" data-page="pruefen">🧮 ${tr("Zum Rechner")}</button></section>`;
  }
  h += `<div class="chips">${["alle", ...STATUSES].map(st => {
    const n = itemsOf(st).length;
    return `<button type="button" class="chip${ui.wareFilter === st ? " on" : ""}" data-act="ware-filter" data-v="${st}">${st === "alle" ? tr("Alle") : tr(STATUS_LABEL[st])} (${n})</button>`;
  }).join("")}</div>`;
  const list = itemsOf(ui.wareFilter).sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  if (!list.length) return h + `<section class="card"><p class="empty">${tr("Hier ist gerade nichts.")}</p></section>`;
  return h + `<section class="card"><ul class="list">${list.map(itemRow).join("")}</ul></section>`;
}

function itemRow(it) {
  const d = itemDeal(it);
  const open = ui.open === it.id;
  const sold = it.status === "verkauft";
  const right = sold
    ? `<span class="e-amt-main ${d.profit >= 0 ? "pos" : "neg"}">${fmtEUR(d.profit)}</span><span class="e-amt-sub">${tr("Gewinn")}</span>`
    : `<span class="e-amt-main">${fmtEUR(d.cost)}</span><span class="e-amt-sub">${d.resale > 0 ? tr("Plan: {x}", { x: fmtEUR(d.resale, 0) }) : tr("Kosten")}</span>`;
  return `<li>
    <button type="button" class="entry${open ? " on" : ""}" data-act="item-open" data-id="${esc(it.id)}">
      <span class="e-main"><span class="e-text">${esc(it.title)}</span>
        <span class="e-sub"><span class="badge st-${it.status}">${tr(STATUS_LABEL[it.status])}</span>${it.listing && it.status === "inseriert" ? " · " + esc(PLATFORMS[it.listing.platform].name) : ""}${sold && it.soldDate ? " · " + fmtDate(it.soldDate) : ""}</span></span>
      <span class="e-amt">${right}</span>
    </button>
    ${open ? itemEditor(it) : ""}
  </li>`;
}

function itemEditor(it) {
  return `<form id="itemForm" class="item-editor" data-id="${esc(it.id)}" autocomplete="off" novalidate>
    ${httpsUrl(it.img) ? `<img class="calc-img" src="${esc(it.img)}" alt="" referrerpolicy="no-referrer">` : ""}
    <label class="field"><span>${tr("Was ist es?")}</span><input name="title" maxlength="150" value="${esc(it.title)}"></label>
    <label class="field"><span>${tr("Stand")}</span><select name="status">${STATUSES.map(st =>
      `<option value="${st}"${st === it.status ? " selected" : ""}>${tr(STATUS_LABEL[st])}</option>`).join("")}</select></label>
    <div class="row2">
      ${moneyInput("bid", tr("Gebot / Zuschlag"), inputNum(it.bid))}
      ${moneyInput("resale", tr("Geplanter Verkaufspreis"), inputNum(it.resale))}
    </div>
    <div class="row2">
      ${moneyInput("transport", tr("Transport / Abholung"), inputNum(it.transport))}
      ${moneyInput("repair", tr("Reparatur / Sonstiges"), inputNum(it.repair))}
    </div>
    <label class="field"><span>${tr("Verkaufen auf")}</span><select name="platform">${PLATFORM_KEYS.map(p =>
      `<option value="${p}"${p === it.platform ? " selected" : ""}>${PLATFORMS[p].name}</option>`).join("")}</select></label>
    <div id="soldBox"${it.status === "verkauft" ? "" : " hidden"}>
      ${moneyInput("soldPrice", tr("Verkauft für"), inputNum(it.soldPrice))}
    </div>
    <label class="field"><span>${tr("Notiz")}</span><input name="note" maxlength="500" value="${esc(it.note)}" placeholder="${esc(tr("z. B. Abholung Fr. 8–15 Uhr in Marz"))}"></label>
    <div id="itemResult">${itemResultHTML(it)}</div>
    <div class="btns">
      <button type="submit" class="btn primary">💾 ${tr("Speichern")}</button>
      ${it.status !== "verkauft" ? `<button type="button" class="btn" data-act="item-listing" data-id="${esc(it.id)}">📝 ${tr("Inserat erstellen")}</button>` : ""}
      ${it.url ? `<a class="btn" href="${esc(fixAurenaUrl(it.url, it.title))}" target="_blank" rel="noopener">Aurena ↗</a>` : ""}
      <button type="button" class="btn" data-act="item-close">${tr("Schließen")}</button>
      <button type="button" class="btn danger" data-act="item-delete" data-id="${esc(it.id)}">${tr("Löschen")}</button>
    </div>
  </form>`;
}

function itemResultHTML(it) {
  const sold = it.status === "verkauft" && it.soldPrice > 0;
  const c = Object.assign({}, it.calc);
  return calcResultHTML(itemDeal(it), c, it.platform, sold ? tr("Verkauft für") : "", it.status !== "gemerkt");
}

/** Formularwerte → Ware (ohne zu speichern) */
function itemFromForm(f, base) {
  const it = Object.assign({}, base, { calc: Object.assign({}, base.calc) });
  it.title = f.elements.title.value.trim() || base.title;
  it.status = STATUSES.includes(f.elements.status.value) ? f.elements.status.value : base.status;
  ["bid", "resale", "transport", "repair", "soldPrice"].forEach(n => { it[n] = round2(moneyVal(f.elements[n].value)); });
  if (PLATFORMS[f.elements.platform.value] && f.elements.platform.value !== base.platform) {
    it.platform = f.elements.platform.value;
    it.calc.sellFeePct = DB.settings.fees[it.platform] || 0;
  }
  it.note = f.elements.note.value.trim();
  return it;
}

function saveItemForm(f) {
  const i = DB.items.findIndex(x => x.id === f.dataset.id);
  if (i < 0) return;
  const it = itemFromForm(f, DB.items[i]);
  if (it.status === "verkauft" && !(it.soldPrice > 0)) { toast(tr("Bitte eintragen, für wie viel du verkauft hast."), "error"); f.elements.soldPrice.focus(); return; }
  if ((it.status === "gekauft" || it.status === "inseriert") && !it.boughtDate) it.boughtDate = todayISO();
  if (it.status === "verkauft" && !it.soldDate) it.soldDate = todayISO();
  it.updated = new Date().toISOString();
  DB.items[i] = normalizeItem(it);
  saveData();
  ui.open = "";
  toast(tr("Gespeichert."));
  render();
}

function deleteItem(id) {
  const it = DB.items.find(x => x.id === id);
  if (!it || !confirm(tr("„{t}“ wirklich löschen?", { t: it.title }))) return;
  DB.items = DB.items.filter(x => x.id !== id);
  saveData();
  ui.open = "";
  if (ui.listingFor === id) ui.listingFor = "";
  toast(tr("Gelöscht."));
  render();
}

// ======================================================================
// Seite „Inserat“: Text für willhaben, Vinted oder eBay
// ======================================================================
function blankListing(it) {
  return normalizeListing({
    platform: it ? it.platform : DB.settings.platform, title: it ? it.title : "", condition: "Gut",
    price: it && it.resale ? it.resale : null, vb: true, place: DB.settings.place, ship: false, privat: true,
  });
}
function currentListing() {
  const it = ui.listingFor ? DB.items.find(i => i.id === ui.listingFor) : null;
  if (it) return it.listing || blankListing(it);
  return DB.draft || blankListing(null);
}
function storeListing(L) {
  const it = ui.listingFor ? DB.items.find(i => i.id === ui.listingFor) : null;
  if (it) it.listing = L; else DB.draft = L;
  saveData();
}

function listingText(L) {
  const lines = [L.title.trim(), "", "Zustand: " + L.condition];
  if (L.included.trim()) lines.push("Lieferumfang: " + L.included.trim());
  if (L.defects.trim()) lines.push("Mängel / Hinweise: " + L.defects.trim());
  if (L.desc.trim()) lines.push("", L.desc.trim());
  lines.push("");
  if (L.price) lines.push("Preis: " + fmtAT(L.price) + " €" + (L.vb ? " VB" : ""));
  const where = L.place.trim();
  if (where || L.ship) lines.push((where ? "Abholung in " + where : "Abholung") + (L.ship ? " oder Versand möglich." : "."));
  if (L.privat) lines.push("Privatverkauf – keine Garantie, keine Gewährleistung und keine Rücknahme.");
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function renderInserat() {
  if (ui.listingFor && !DB.items.some(i => i.id === ui.listingFor)) ui.listingFor = "";
  const it = ui.listingFor ? DB.items.find(i => i.id === ui.listingFor) : null;
  const L = currentListing();
  const choices = DB.items.filter(i => i.status !== "verkauft" || i.id === ui.listingFor);
  const P = PLATFORMS[L.platform];
  return `<section class="card">
    <form id="listingForm" autocomplete="off" novalidate>
      <label class="field"><span>${tr("Für welche Ware?")}</span><select name="item">
        <option value="">${tr("— ohne Ware aus meiner Liste —")}</option>
        ${choices.map(i => `<option value="${esc(i.id)}"${i.id === ui.listingFor ? " selected" : ""}>${esc(i.title)} (${tr(STATUS_LABEL[i.status])})</option>`).join("")}
      </select></label>
      <div class="field"><span>${tr("Plattform")}</span>${platformSeg("listing-platform", L.platform)}</div>
      <label class="field"><span>${tr("Titel")} <em class="counter" id="titleCount"></em></span>
        <input name="title" maxlength="120" value="${esc(L.title)}" placeholder="${esc(tr("Marke, Modell, das Wichtigste"))}"></label>
      <label class="field"><span>${tr("Zustand")}</span><select name="condition">${CONDITIONS.map(c =>
        `<option value="${esc(c)}"${c === L.condition ? " selected" : ""}>${esc(tr(c))}</option>`).join("")}</select></label>
      <label class="field"><span>${tr("Was ist dabei?")}</span><input name="included" maxlength="300" value="${esc(L.included)}" placeholder="${esc(tr("z. B. 2 Akkus, Ladegerät, Koffer"))}"></label>
      <label class="field"><span>${tr("Mängel (ehrlich angeben)")}</span><input name="defects" maxlength="300" value="${esc(L.defects)}" placeholder="${esc(tr("z. B. Kratzer am Gehäuse"))}"></label>
      <label class="field"><span>${tr("Beschreibung")}</span><textarea name="desc" rows="4" maxlength="2000" placeholder="${esc(tr("Was kann es? Wie alt? Warum gut?"))}">${esc(L.desc)}</textarea></label>
      <div class="row2">
        ${moneyInput("price", tr("Preis"), inputNum(L.price))}
        <label class="check grow-none"><input type="checkbox" name="vb"${L.vb ? " checked" : ""}> ${tr("VB (verhandelbar)")}</label>
      </div>
      <label class="field"><span>${tr("Abholung in (Ort)")}</span><input name="place" maxlength="60" value="${esc(L.place)}" placeholder="${esc(tr("z. B. 1100 Wien"))}"></label>
      <label class="check"><input type="checkbox" name="ship"${L.ship ? " checked" : ""}> ${tr("Versand möglich")}</label>
      <label class="check"><input type="checkbox" name="privat"${L.privat ? " checked" : ""}> ${tr("Hinweis „Privatverkauf, keine Gewährleistung“ anfügen")}</label>
    </form>
  </section>
  <section class="card">
    <h2>📝 ${tr("Dein Inserat")} <small class="muted">(${esc(P.name)})</small></h2>
    <pre class="listing-out" id="listingOut"></pre>
    <div class="btns">
      <button type="button" class="btn primary" data-act="copy-text">📋 ${tr("Text kopieren")}</button>
      <button type="button" class="btn" data-act="copy-title">📋 ${tr("Titel kopieren")}</button>
      <a class="btn" href="${esc(P.sell)}" target="_blank" rel="noopener">${tr("{name} öffnen", { name: esc(P.name) })} ↗</a>
      ${it && it.status !== "inseriert" && it.status !== "verkauft" ? `<button type="button" class="btn" data-act="mark-listed">✓ ${tr("Als inseriert markieren")}</button>` : ""}
    </div>
    <p class="small">${tr("So geht's: Text kopieren → {name} öffnen → neue Anzeige → Text einfügen, Fotos dazu, Preis eintragen.", { name: esc(P.name) })}</p>
    <p class="hint warn">📷 ${tr("Mach eigene Fotos. Die Bilder von Aurena gehören Aurena und dürfen nicht einfach verwendet werden.")}</p>
  </section>`;
}

function readListingForm() {
  const f = $("#listingForm");
  if (!f) return null;
  const L = normalizeListing({
    platform: currentListing().platform,
    title: f.elements.title.value, condition: f.elements.condition.value, included: f.elements.included.value,
    defects: f.elements.defects.value, desc: f.elements.desc.value, price: moneyVal(f.elements.price.value),
    vb: f.elements.vb.checked, place: f.elements.place.value, ship: f.elements.ship.checked, privat: f.elements.privat.checked,
  });
  storeListing(L);
  return L;
}

function updateListingOut() {
  const L = currentListing();
  const out = $("#listingOut");
  if (out) out.textContent = listingText(L) || "…";
  const cnt = $("#titleCount");
  if (cnt) {
    const max = PLATFORMS[L.platform].titleMax;
    const n = L.title.trim().length;
    cnt.textContent = max ? `${n}/${max}` : String(n);
    cnt.className = "counter" + (max && n > max ? " over" : "");
  }
}

async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch (e) { showCopyBox(text, $("#listingOut")); }
}

// ======================================================================
// Seite „Einstellungen“
// ======================================================================
function renderEinst() {
  return renderWatchCard() + renderSearchCard() + renderMailCard() + renderCalcSettings()
    + renderUpdateCard() + renderShareCard() + renderBackupCard() + renderHintsCard()
    + `<p class="footer small">Vachari · ${tr("Version {v}", { v: APP_VERSION })}</p>`;
}

function renderWatchCard() {
  let h = `<section class="card sync-card"><h2>🛰 ${tr("Wächter (Google-Script)")}</h2>`;
  if (watchOn()) {
    const busy = watchState.busy;
    h += watchStatusHTML() + `
      <div class="btns">
        <button type="button" class="btn" data-act="watch-refresh"${busy ? " disabled" : ""}>🔄 ${tr("Abgleichen")}</button>
        <button type="button" class="btn" data-act="watch-save"${busy ? " disabled" : ""}>📤 ${tr("An Wächter senden")}</button>
      </div>
      <details class="sync-setup"><summary>${tr("Weitere Geräte & Trennen")}</summary>
        <p class="small">${tr("Vachari auch am PC oder Tablet? Diesen Code dort unter ⚙ → „Ich habe einen Code“ einfügen. Den Code niemandem sonst geben.")}</p>
        <button type="button" class="btn block" data-act="watch-code">🔑 ${tr("Code für ein zweites Gerät")}</button>
        <button type="button" class="btn danger block" data-act="watch-off" style="margin-top:8px">${tr("Vom Wächter trennen")}</button>
      </details>`;
    return h + `</section>`;
  }
  h += `<p>${tr("Der Wächter ist ein kleines Programm in deinem Google-Konto. Er sieht alle 10 Minuten auf Aurena nach und schickt dir E-Mails. Wie du ihn einrichtest, steht in der Anleitung (Schritt 2).")}</p>
    <p class="choice-q">${tr("Wie möchtest du verbinden?")}</p>
    <button type="button" class="btn block choice${ui.connMode === "setup" ? " on" : ""}" data-act="conn-mode" data-m="setup">
      <span class="choice-icon">🛠</span><span><b>${tr("Erste Einrichtung")}</b><small>${tr("Du hast den Wächter gerade bereitgestellt und eine Adresse (…/exec) bekommen.")}</small></span></button>
    <button type="button" class="btn block choice${ui.connMode === "code" ? " on" : ""}" data-act="conn-mode" data-m="code">
      <span class="choice-icon">🔑</span><span><b>${tr("Ich habe einen Code")}</b><small>${tr("Vachari läuft schon auf einem anderen Gerät – von dort den Code holen.")}</small></span></button>`;
  if (ui.connMode === "setup") {
    h += `<form id="connForm" class="sync-form" data-m="setup" novalidate>
      <label class="field"><span>${tr("Adresse des Wächters")}</span>
        <textarea id="connUrl" rows="3" placeholder="https://script.google.com/macros/s/…/exec">${esc(ui.connVal.url)}</textarea></label>
      <button type="submit" class="btn primary block"${ui.connBusy ? " disabled" : ""}>${ui.connBusy ? "⏳ " + tr("Verbinde …") : tr("Verbinden")}</button></form>`;
  } else if (ui.connMode === "code") {
    h += `<form id="connForm" class="sync-form" data-m="code" novalidate>
      <label class="field"><span>${tr("Code (beginnt mit VACHARI1:)")}</span>
        <textarea id="connCode" rows="3" placeholder="VACHARI1:…">${esc(ui.connVal.code)}</textarea></label>
      <button type="submit" class="btn primary block"${ui.connBusy ? " disabled" : ""}>${ui.connBusy ? "⏳ " + tr("Verbinde …") : tr("Verbinden")}</button></form>`;
  }
  if (ui.connErr) h += `<p class="sync-state bad sync-msg">⚠ ${esc(ui.connErr)}</p>`;
  return h + `</section>`;
}

function renderSearchCard() {
  const editing = DB.searches.find(s => s.q === ui.searchEdit);
  return `<section class="card"><h2>🔎 ${tr("Suchwörter")}</h2>
    <p class="small">${tr("Vachari sucht auf Aurena nach diesen Wörtern. „Höchstens“: teurere Angebote werden ignoriert. „Verkauf ca.“: dann rechnet Vachari gleich den Gewinn aus.")}</p>
    ${DB.searches.length ? `<ul class="list searches">${DB.searches.map((s, i) => `<li>
        <button type="button" class="entry" data-act="search-edit" data-i="${i}"><span class="e-main"><span class="e-text">${esc(s.q)}</span>
          <span class="e-sub">${[s.maxBid ? tr("höchstens {x}", { x: fmtEUR(s.maxBid, 0) }) : "", s.resale ? tr("Verkauf ca. {x}", { x: fmtEUR(s.resale, 0) }) : ""].filter(Boolean).join(" · ") || tr("ohne Preisgrenze")}</span></span></button>
        <button type="button" class="del-btn" data-act="search-del" data-i="${i}" aria-label="${esc(tr("Löschen"))}">✕</button></li>`).join("")}</ul>`
      : `<p class="empty">${tr("Noch keine Suchwörter.")}</p>`}
    <form id="searchForm" class="search-form" autocomplete="off" novalidate>
      <label class="field"><span>${editing ? tr("Suchwort ändern") : tr("Neues Suchwort")}</span>
        <input name="q" maxlength="60" enterkeyhint="done" value="${esc(editing ? editing.q : "")}" placeholder="${esc(tr("z. B. Makita, Stihl, Siebträger"))}"></label>
      <div class="row2">
        ${moneyInput("maxBid", tr("Höchstens (optional)"), editing ? inputNum(editing.maxBid) : "")}
        ${moneyInput("resale", tr("Verkauf ca. (optional)"), editing ? inputNum(editing.resale) : "")}
      </div>
      <div class="btns">
        <button type="submit" class="btn primary">${editing ? "💾 " + tr("Speichern") : "＋ " + tr("Hinzufügen")}</button>
        ${editing ? `<button type="button" class="btn" data-act="search-cancel">${tr("Abbrechen")}</button>` : ""}
      </div>
    </form>
    ${!watchOn() ? `<p class="hint warn">${tr("Damit Vachari wirklich sucht und E-Mails schickt, oben den Wächter verbinden.")}</p>`
      : W.dirty ? `<p class="small">⏳ ${tr("Wird an den Wächter gesendet …")}</p>` : ""}
    <p class="small">${tr("Tipp: Genaue Wörter (Marke, Modell) bringen bessere Treffer als allgemeine wie „Werkzeug“.")}</p>
  </section>`;
}

function renderMailCard() {
  const s = DB.settings;
  const opts = [15, 30, 60, 120, 180, 360, 720, 1440];
  if (!opts.includes(s.notifyMin)) opts.push(s.notifyMin);
  return `<section class="card"><h2>✉️ ${tr("E-Mail kurz vor Auktionsende")}</h2>
    <label class="field"><span>${tr("E-Mail schicken, wenn eine Auktion endet in weniger als")}</span>
      <select data-set="notifyMin">${opts.sort((a, b) => a - b).map(m => `<option value="${m}"${m === s.notifyMin ? " selected" : ""}>${durationText(m)}</option>`).join("")}</select></label>
    <p class="small">${tr("Vachari sieht alle 10 Minuten nach. Bei „30 Minuten“ kommt die E-Mail also etwa 20 bis 30 Minuten vor dem Ende. Jeder Posten wird nur einmal gemeldet.")}</p>
    <label class="check"><input type="checkbox" data-set="active"${s.active ? " checked" : ""}> ${tr("Wächter eingeschaltet")}</label>
    <button type="button" class="btn block" data-act="watch-test"${!watchOn() || watchState.busy ? " disabled" : ""}>✉️ ${tr("Test-E-Mail senden")}</button>
    <p class="small">${tr("Die E-Mails gehen an die Gmail-Adresse des Google-Kontos, in dem der Wächter läuft.")}</p>
  </section>`;
}

function setInput(key, label, value, unit) {
  return `<label class="field"><span>${label}</span><div class="unit-input">
    <input data-set="${key}" inputmode="decimal" autocomplete="off" value="${esc(value)}"><em>${unit}</em></div></label>`;
}
function renderCalcSettings() {
  const s = DB.settings;
  const pct = n => String(n).replace(".", ",");
  return `<section class="card"><h2>🧮 ${tr("Rechnung")}</h2>
    <div class="row2">${setInput("feePct", tr("Auktionsgebühr Aurena"), pct(s.feePct), "%")}${setInput("vatPct", tr("MwSt."), pct(s.vatPct), "%")}</div>
    <label class="check"><input type="checkbox" data-set="vatOn"${s.vatOn ? " checked" : ""}> ${tr("Ich kaufe privat – die MwSt. zählt als Kosten")}</label>
    <p class="small">${tr("Bei Aurena steht die Auktionsgebühr in jedem Posten unter „Gebühren und Bedingungen“. Meist 18 %.")}</p>
    <div class="row2">${setInput("minProfit", tr("Mindestgewinn"), pct(s.minProfit), "€")}${setInput("minRoi", tr("Mindestrendite"), pct(s.minRoi), "%")}</div>
    ${setInput("transport", tr("Transport / Abholung pauschal je Kauf"), pct(s.transport), "€")}
    <h3>${tr("Verkaufsgebühren")}</h3>
    <div class="row3">${PLATFORM_KEYS.map(p => setInput("fee-" + p, PLATFORMS[p].name, pct(s.fees[p]), "%")).join("")}</div>
    <p class="small">${tr("willhaben und Vinted: für private Verkäufer meist kostenlos (der Käufer zahlt). eBay: bitte die aktuellen Gebühren auf ebay.at prüfen. Gebühren ändern sich.")}</p>
    <label class="field"><span>${tr("Meistens verkaufe ich auf")}</span><select data-set="platform">${PLATFORM_KEYS.map(p =>
      `<option value="${p}"${p === s.platform ? " selected" : ""}>${PLATFORMS[p].name}</option>`).join("")}</select></label>
    <label class="field"><span>${tr("Abholort für Inserate")}</span><input data-set="place" maxlength="60" value="${esc(s.place)}" placeholder="${esc(tr("z. B. 1100 Wien"))}"></label>
  </section>`;
}

function renderShareCard() {
  return `<section class="card"><h2>📤 ${tr("App weitergeben")}</h2>
    <p class="small">${tr("Schickt nur den Link zur App – keine Daten. Wer Vachari nutzen will, richtet sich einen eigenen Wächter ein.")}</p>
    <button type="button" class="btn block" data-act="share-app">📤 ${tr("App mit Freunden teilen")}</button></section>`;
}

function renderBackupCard() {
  const undo = getSafetyCopy();
  return `<section class="card"><h2>💾 ${tr("Sicherung")}</h2>
    <p class="small">${tr("Deine Ware und Einstellungen sind nur auf diesem Gerät gespeichert. Mach ab und zu eine Sicherung (z. B. in iCloud Drive oder per E-Mail an dich).")}</p>
    <div class="btns">
      <button type="button" class="btn primary" data-act="backup">💾 ${tr("Sicherung speichern")}</button>
      <button type="button" class="btn" data-act="pick-file">📂 ${tr("Sicherung laden")}</button>
      ${undo ? `<button type="button" class="btn" data-act="undo-import">↩ ${tr("Laden rückgängig")}</button>` : ""}
    </div>
    <input type="file" id="importFile" accept=".json,application/json" hidden>
  </section>`;
}

function renderHintsCard() {
  return `<section class="card hints"><h2>💡 ${tr("Gut zu wissen")}</h2><ul>
    <li>${tr("Ein Zuschlag bei Aurena ist ein verbindlicher Kauf. Abholung meist selbst am Standort – die Termine stehen im Posten.")}</li>
    <li>${tr("Gebote in der letzten Minute verlängern die Auktion um 60 Sekunden.")}</li>
    <li>${tr("Wer regelmäßig mit Gewinn weiterverkauft, betreibt meist ein Gewerbe (Gewerbeschein, Steuern). Im Zweifel einen Steuerberater fragen.")}</li>
    <li>${tr("Vinted ist für private Verkäufe gedacht. Gewerblich verkaufen geht dort nur mit einem Pro-Konto.")}</li>
    <li>${tr("Der Wächter liest Aurena ohne offizielle Schnittstelle. Ändert Aurena seine Seite, kann er aufhören zu funktionieren – dann kommt eine Warn-E-Mail.")}</li>
  </ul></section>`;
}

// ---------------- Einstellungen ändern ----------------
const WATCH_FIELDS = ["notifyMin", "active", "feePct", "vatPct", "vatOn", "minProfit", "minRoi", "transport", "platform"];
function changeSetting(el) {
  const key = el.dataset.set;
  const s = DB.settings;
  let watchRelevant = WATCH_FIELDS.includes(key);
  if (key === "active" || key === "vatOn") s[key] = el.checked;
  else if (key === "notifyMin") s.notifyMin = clamp(el.value, 10, 1440, s.notifyMin);
  else if (key === "platform") s.platform = PLATFORMS[el.value] ? el.value : s.platform;
  else if (key === "place") s.place = str(el.value, 60).trim();
  else {
    const n = parseNum(el.value);
    const bad = !isFinite(n) || n < 0;
    if (key.startsWith("fee-")) {
      const p = key.slice(4);
      if (!bad) s.fees[p] = clamp(n, 0, 100, s.fees[p]);
      watchRelevant = p === s.platform;
    } else if (!bad) {
      const max = { feePct: 100, vatPct: 100, minRoi: 1000 }[key] || 1e6;
      s[key] = clamp(n, 0, max, s[key]);
    }
    if (bad && String(el.value).trim()) toast(tr("Bitte eine Zahl eintragen."), "error");
  }
  DB.settings = normalizeSettings(s);
  saveData();
  if (watchRelevant) scheduleWatchSave();
  if (key === "active") toast(s.active ? tr("Wächter eingeschaltet.") : tr("Wächter ausgeschaltet – es kommen keine E-Mails."));
  softRender();
}

function submitSearch(f) {
  const q = f.elements.q.value.replace(/\s+/g, " ").trim();
  if (!q) { toast(tr("Bitte ein Suchwort eintragen."), "error"); f.elements.q.focus(); return; }
  const entry = { q, maxBid: optMoney(moneyVal(f.elements.maxBid.value)), resale: optMoney(moneyVal(f.elements.resale.value)) };
  const list = DB.searches.slice();
  const editIdx = ui.searchEdit ? list.findIndex(s => s.q === ui.searchEdit) : -1;
  const same = list.findIndex(s => s.q.toLowerCase() === q.toLowerCase());
  if (editIdx >= 0) {
    if (same >= 0 && same !== editIdx) list.splice(same, 1);
    list[list.findIndex(s => s.q === ui.searchEdit)] = entry;
  } else if (same >= 0) {
    list[same] = entry;
  } else {
    if (list.length >= 25) { toast(tr("Höchstens 25 Suchwörter."), "error"); return; }
    list.push(entry);
  }
  DB.searches = normalizeSearches(list);
  ui.searchEdit = "";
  saveData();
  scheduleWatchSave(400);
  toast(tr("Suchwort gespeichert."));
  render();
}

async function connectWatch(f) {
  const mode = f.dataset.m;
  const val = (mode === "setup" ? $("#connUrl") : $("#connCode")).value;
  ui.connVal[mode === "setup" ? "url" : "code"] = val;
  ui.connErr = "";
  // Code im Adressfeld oder Adresse im Codefeld? Freundlich erkennen.
  if (mode === "setup" && /VACHARI1:/.test(val)) { ui.connErr = tr("Das ist ein Code, keine Adresse. Bitte „Ich habe einen Code“ wählen."); render(); return; }
  if (mode === "code" && /script\.google\.com/.test(val) && !/VACHARI1:/.test(val)) { ui.connErr = tr("Das ist eine Adresse, kein Code. Bitte „Erste Einrichtung“ wählen."); render(); return; }
  ui.connBusy = true;
  render();
  try {
    if (mode === "setup") await watchConnectNew(val);
    else await watchConnectCode(val);
    ui.connMode = ""; ui.connVal = { url: "", code: "" };
    toast(tr("Verbunden! Der Wächter ist bereit."));
  } catch (e) {
    ui.connErr = watchErrorText(e.code, e.detail);
  }
  ui.connBusy = false;
  render();
}

// ---------------- Teilen, Sicherung ----------------
function appUrl() { return location.origin + location.pathname.replace(/index\.html$/, ""); }

async function shareText(data, copiedMsg, anchor) {
  const touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.share) {
    try { await navigator.share(data); return; } catch (e) { if (e && e.name === "AbortError") return; }
  }
  const text = data.url ? data.text + "\n" + data.url : data.text;
  try { await navigator.clipboard.writeText(text); toast(copiedMsg); }
  catch (e) { showCopyBox(text, anchor); }
}
function showCopyBox(text, anchor) {
  let box = $("#copyBox");
  if (!box) {
    box = document.createElement("textarea");
    box.id = "copyBox"; box.className = "code-out"; box.rows = 7; box.readOnly = true;
    if (anchor) anchor.insertAdjacentElement("afterend", box); else $("#main").prepend(box);
  }
  box.value = text;
  box.focus(); box.select();
  toast(tr("Text markiert – jetzt kopieren."));
}
function shareApp(anchor) {
  const text = tr("Vachari – findet Angebote auf Aurena und rechnet aus, ob sich der Weiterverkauf lohnt. Kostenlos. Den Link in Safari (iPhone) oder Chrome (Android) öffnen und als App speichern:");
  shareText({ title: "Vachari", text, url: appUrl() }, tr("Link kopiert – jetzt z. B. in WhatsApp einfügen."), anchor);
}

async function shareOrDownload(filename, content, mime) {
  const file = new File([content], filename, { type: mime });
  const touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return true; }
    catch (e) { if (e && e.name === "AbortError") return false; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return true;
}
async function backupNow() {
  if (await shareOrDownload("Vachari-Sicherung-" + todayISO() + ".json", backupJSON(), "application/json")) toast(tr("Sicherung erstellt."));
}
function importFile(file) {
  const r = new FileReader();
  r.onload = () => {
    let data;
    try { data = parseBackup(String(r.result)); } catch (e) { toast(tr("Das ist keine Vachari-Sicherung."), "error"); return; }
    if (!confirm(tr("Sicherung laden? Deine jetzigen Daten werden ersetzt ({n} Waren in der Sicherung).", { n: data.items.length }))) return;
    saveSafetyCopy();
    DB = data;
    saveData();
    scheduleWatchSave();
    toast(tr("Sicherung geladen."));
    render();
  };
  r.readAsText(file);
}
function undoImport() {
  const old = getSafetyCopy();
  if (!old || !confirm(tr("Den Stand vor dem Laden zurückholen?"))) return;
  DB = old;
  saveData();
  storageRemove(SAFETY_KEY);
  scheduleWatchSave();
  toast(tr("Zurückgeholt."));
  render();
}

// ======================================================================
// Bedienung
// ======================================================================
function go(page) {
  ui.page = page;
  render();
  window.scrollTo(0, 0);
}

document.addEventListener("click", ev => {
  const el = ev.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act;
  if (act === "nav") {
    if (el.dataset.page !== ui.page) { ui.connErr = ""; ui.searchEdit = ""; }
    go(el.dataset.page);
  } else if (act === "lot-filter") {
    ui.lotFilter = el.dataset.v;
    render();
  } else if (act === "lot-check") {
    lotToCalc(Number(el.dataset.lid));
  } else if (act === "watch-run") {
    watchDo("run", true);
  } else if (act === "watch-refresh") {
    watchDo("status", true).then(ok => { if (ok) toast(tr("Abgeglichen.")); });
  } else if (act === "watch-save") {
    watchDo("save", true);
  } else if (act === "watch-test") {
    watchDo("test-mail", true);
  } else if (act === "watch-code") {
    shareText({ text: makeCode(W.url, W.key) }, tr("Code kopiert."), el);
  } else if (act === "watch-off") {
    if (confirm(tr("Vom Wächter trennen? Der Wächter selbst läuft weiter und schickt weiter E-Mails. Ausschalten kannst du ihn vorher mit „Wächter eingeschaltet“."))) {
      watchDisconnect();
      render();
    }
  } else if (act === "conn-mode") {
    const u = $("#connUrl"), c = $("#connCode");
    if (u) ui.connVal.url = u.value;
    if (c) ui.connVal.code = c.value;
    ui.connMode = ui.connMode === el.dataset.m ? "" : el.dataset.m;
    ui.connErr = "";
    render();
    const f = $(ui.connMode === "code" ? "#connCode" : "#connUrl");
    if (f && f.scrollIntoView) f.scrollIntoView({ block: "center", behavior: "smooth" });
  } else if (act === "search-edit") {
    const s = DB.searches[Number(el.dataset.i)];
    ui.searchEdit = s ? s.q : "";
    render();
    const f = $("#searchForm [name=q]");
    if (f && f.scrollIntoView) f.scrollIntoView({ block: "center", behavior: "smooth" });
  } else if (act === "search-cancel") {
    ui.searchEdit = "";
    render();
  } else if (act === "search-del") {
    const s = DB.searches[Number(el.dataset.i)];
    if (s && confirm(tr("Suchwort „{q}“ löschen?", { q: s.q }))) {
      DB.searches = DB.searches.filter(x => x !== s);
      if (ui.searchEdit === s.q) ui.searchEdit = "";
      saveData();
      scheduleWatchSave(400);
      render();
    }
  } else if (act === "price-link") {
    priceLink(el, ev);
  } else if (act === "calc-platform") {
    readCalcForm();
    CALC.platform = el.dataset.p;
    saveCalc();
    render();
  } else if (act === "calc-bought") {
    calcToItem("gekauft");
  } else if (act === "calc-keep") {
    calcToItem("gemerkt");
  } else if (act === "calc-clear") {
    CALC = blankCalc();
    saveCalc();
    render();
  } else if (act === "ware-filter") {
    ui.wareFilter = el.dataset.v;
    render();
  } else if (act === "item-open") {
    ui.open = ui.open === el.dataset.id ? "" : el.dataset.id;
    render();
  } else if (act === "item-close") {
    ui.open = "";
    render();
  } else if (act === "item-delete") {
    deleteItem(el.dataset.id);
  } else if (act === "item-listing") {
    ui.listingFor = el.dataset.id;
    go("inserat");
  } else if (act === "listing-platform") {
    const L = readListingForm() || currentListing();
    L.platform = el.dataset.p;
    storeListing(L);
    render();
  } else if (act === "copy-text") {
    const L = readListingForm();
    if (!L || !L.title.trim()) { toast(tr("Bitte zuerst einen Titel eintragen."), "error"); return; }
    copyText(listingText(L), tr("Text kopiert – jetzt bei {name} einfügen.", { name: PLATFORMS[L.platform].name }));
  } else if (act === "copy-title") {
    const L = readListingForm();
    if (!L || !L.title.trim()) { toast(tr("Bitte zuerst einen Titel eintragen."), "error"); return; }
    copyText(L.title.trim(), tr("Titel kopiert."));
  } else if (act === "mark-listed") {
    const it = DB.items.find(i => i.id === ui.listingFor);
    const L = readListingForm();
    if (it) {
      it.status = "inseriert";
      if (L) { it.platform = L.platform; if (L.price) it.resale = L.price; it.calc.sellFeePct = DB.settings.fees[it.platform] || 0; }
      if (!it.boughtDate) it.boughtDate = todayISO();
      it.updated = new Date().toISOString();
      saveData();
      toast(tr("Als inseriert markiert."));
      render();
    }
  } else if (act === "share-app") {
    shareApp(el);
  } else if (act === "update-check") {
    checkForUpdate(true);
  } else if (act === "update-now") {
    updateNow(el);
  } else if (act === "install") {
    installApp();
  } else if (act === "install-off") {
    storageSet(INSTALL_OFF_KEY, "1");
    render();
  } else if (act === "backup") {
    backupNow();
  } else if (act === "pick-file") {
    $("#importFile").click();
  } else if (act === "undo-import") {
    undoImport();
  }
});

document.addEventListener("input", ev => {
  const t = ev.target;
  if (t.closest("#calcForm")) { readCalcForm(); return; }
  if (t.closest("#listingForm") && t.name !== "item") { readListingForm(); updateListingOut(); return; }
  const f = t.closest("#itemForm");
  if (f) {
    const base = DB.items.find(x => x.id === f.dataset.id);
    if (base) $("#itemResult").innerHTML = itemResultHTML(itemFromForm(f, base));
  }
});

document.addEventListener("change", ev => {
  const t = ev.target;
  if (t.id === "importFile") {
    const file = t.files && t.files[0];
    if (file) importFile(file);
    t.value = "";
    return;
  }
  if (t.dataset && t.dataset.set) { changeSetting(t); return; }
  if (t.closest("#listingForm")) {
    if (t.name === "item") { ui.listingFor = t.value; render(); return; }
    readListingForm(); updateListingOut();
    return;
  }
  const f = t.closest("#itemForm");
  if (f) {
    if (t.name === "status") $("#soldBox").hidden = t.value !== "verkauft";
    const base = DB.items.find(x => x.id === f.dataset.id);
    if (base) $("#itemResult").innerHTML = itemResultHTML(itemFromForm(f, base));
  }
});

document.addEventListener("submit", ev => {
  const f = ev.target;
  ev.preventDefault();
  if (f.id === "searchForm") submitSearch(f);
  else if (f.id === "itemForm") saveItemForm(f);
  else if (f.id === "connForm") connectWatch(f);
  else if (f.id === "calcForm") { const a = document.activeElement; if (a && a.blur) a.blur(); }
});

// ======================================================================
// Start
// ======================================================================
/** Link aus der E-Mail: …#pruefen?t=Titel&p=Preis&u=Link&r=Verkauf&i=Bild → Rechner ausfüllen */
function openFromLink() {
  const h = location.hash || "";
  if (!h.startsWith("#pruefen")) return;
  const q = new URLSearchParams(h.slice(h.indexOf("?") + 1));
  const u = q.get("u") || "";
  const title = str(q.get("t"), 150);
  CALC = Object.assign(blankCalc(), {
    title, bid: inputNum(moneyVal(q.get("p"))), resale: inputNum(moneyVal(q.get("r"))),
    url: u.startsWith(AURENA_LOT) ? fixAurenaUrl(u.slice(0, 300), title) : "", img: httpsUrl(q.get("i")) ? str(q.get("i"), 300) : "",
  });
  saveCalc();
  ui.page = "pruefen";
  try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* egal */ }
}

openFromLink();
render();
// App ist schon offen und der E-Mail-Link ändert nur das #… am Ende der Adresse
window.addEventListener("hashchange", () => {
  if (!(location.hash || "").startsWith("#pruefen")) return;
  openFromLink();
  render();
  window.scrollTo(0, 0);
});
watchDo("status", false);
setTimeout(() => { if (navigator.onLine !== false) checkForUpdate(false); }, 4000);
// Countdown in der Angebotsliste frisch halten
setInterval(() => { if (ui.page === "angebote" && watchOn() && document.visibilityState === "visible") softRender(); }, 30000);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
