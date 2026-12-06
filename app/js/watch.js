/* Vachari – Verbindung zum eigenen Google-Wächter
 *
 * Der Wächter (Google-Script-fuer-Vachari.txt) läuft in deinem Google-Konto, sieht alle 10 Minuten auf
 * aurena.at nach und schickt E-Mails. Die App schickt ihm deine Suchwörter und holt die gefundenen
 * Angebote ab. Vachari bietet nie selbst.
 */
"use strict";

const WATCH_KEY = "vachari-waechter";     // eigener Speicher: das Passwort gehört nicht in Sicherungsdateien
const WATCH_EVERY_MS = 2 * 60 * 1000;

function loadWatch() {
  try { const s = JSON.parse(storageGet(WATCH_KEY)); return s && typeof s === "object" ? s : {}; } catch (e) { return {}; }
}
let W = loadWatch();                       // {url, key, data, fetched, err, dirty}
function saveWatch() { storageSet(WATCH_KEY, JSON.stringify(W)); }
function watchOn() { return !!(W.url && W.key); }

const watchState = { busy: "", timer: null };

function validScriptUrl(u) {
  return /^https:\/\/script\.google\.com\/(a\/[^/\s]+\/)?macros\/s\/[\w-]+\/exec\/?$/.test(String(u || "").trim());
}
function randomKey() {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
}

/** Code für ein zweites Gerät = Adresse + Passwort in einem Text */
function makeCode(url, key) {
  return "VACHARI1:" + btoa(JSON.stringify({ u: url, k: key })).replace(/=+$/, "");
}
function parseCode(code) {
  const raw = String(code || "");
  for (const s of [raw, raw.replace(/\s/g, "")]) {
    const m = s.match(/VACHARI1:([A-Za-z0-9+/_-]+)/);
    if (!m) continue;
    try {
      let b = m[1].replace(/-/g, "+").replace(/_/g, "/");
      while (b.length % 4) b += "=";
      const o = JSON.parse(atob(b));
      if (validScriptUrl(o.u) && typeof o.k === "string" && o.k.length >= 20) return { url: o.u.trim(), key: o.k };
    } catch (e) { /* kaputter Code – nächster Versuch */ }
  }
  return null;
}

function watchError(code) { const e = new Error(code); e.code = code; return e; }

/** Was der Wächter von der App wissen muss */
function watchSettings() {
  const s = DB.settings;
  return {
    searches: DB.searches, notifyMin: s.notifyMin, active: s.active,
    feePct: s.feePct, vatPct: s.vatPct, vatOn: s.vatOn, sellFeePct: s.fees[s.platform] || 0,
    transport: s.transport, minProfit: s.minProfit, minRoi: s.minRoi, appUrl: appUrl(),
  };
}

async function callWatch(url, key, action, extra, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 30000);
  let text;
  try {
    // text/plain: so braucht Google keine Vorab-Anfrage (CORS)
    const res = await fetch(url, {
      method: "POST", body: JSON.stringify(Object.assign({ key, action }, extra || {})), redirect: "follow", cache: "no-store",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, signal: ctrl.signal,
    });
    text = await res.text();
  } catch (e) {
    throw watchError(navigator.onLine === false ? "offline" : "network");
  } finally {
    clearTimeout(timer);
  }
  let data;
  try { data = JSON.parse(text); } catch (e) { throw watchError("format"); }
  if (!data || !data.ok) {
    const c = data && data.error;
    const err = watchError(c === "auth" ? "auth" : c === "busy" ? "busy" : c === "script" ? "script" : "format");
    err.detail = data && data.message ? String(data.message) : "";
    throw err;
  }
  if (!Array.isArray(data.lots) || !data.settings) throw watchError("format");
  return data;
}

/** Antwort des Wächters übernehmen (Suchwörter vom Wächter gelten, außer es wartet noch eine eigene Änderung) */
function takeWatchData(data) {
  W.data = { lots: data.lots, lastRun: data.lastRun || 0, lastError: data.lastError || "", takt: !!data.takt, version: data.version || "" };
  W.fetched = Date.now();
  W.err = "";
  if (!W.dirty && data.settings) {
    DB.searches = normalizeSearches(data.settings.searches);
    DB.settings.notifyMin = clamp(data.settings.notifyMin, 10, 24 * 60, DB.settings.notifyMin);
    DB.settings.active = data.settings.active !== false;
    saveData();
  }
  saveWatch();
}

function watchErrorText(code, detail) {
  if (code === "auth") return tr("Das Passwort passt nicht zu diesem Google-Script. Bitte neu verbinden.");
  if (code === "format") return tr("Das Google-Script antwortet nicht richtig. Bei der Bereitstellung muss „Zugriff: Jeder“ eingestellt sein.");
  if (code === "url") return tr("Die Adresse muss mit https://script.google.com/macros/s/ beginnen und auf /exec enden.");
  if (code === "code") return tr("Der Code ist unvollständig. Bitte den ganzen Code kopieren (beginnt mit VACHARI1:).");
  if (code === "busy") return tr("Der Wächter ist gerade beschäftigt. Bitte in einer Minute nochmal versuchen.");
  if (code === "script") return tr("Fehler im Google-Script: {x}", { x: detail || "?" });
  return tr("Keine Verbindung zum Internet. Bitte später nochmal versuchen.");
}

async function watchDo(what, manual) {
  if (!watchOn()) return false;
  if (watchState.busy) return false;
  watchState.busy = what;
  if (typeof watchChanged === "function") watchChanged();
  try {
    let data;
    if (what === "save" || W.dirty) {
      const sent = JSON.stringify(watchSettings());
      data = await callWatch(W.url, W.key, "save", { settings: JSON.parse(sent) });
      if (JSON.stringify(watchSettings()) === sent) W.dirty = false;   // inzwischen nichts Neues geändert
    }
    if (what === "run") data = await callWatch(W.url, W.key, "run", null, 90000);
    else if (what === "test-mail") data = await callWatch(W.url, W.key, "test-mail", null, 45000);
    else if (!data) data = await callWatch(W.url, W.key, "status");
    takeWatchData(data);
    if (manual) {
      if (what === "test-mail") toast(tr("Test-E-Mail ist unterwegs – schau in dein Gmail."));
      else if (what === "save") toast(tr("Beim Wächter gespeichert."));
      else if (what === "run") toast(tr("Aurena durchsucht: {n} passende Angebote.", { n: data.lots.length }));
    }
    return true;
  } catch (e) {
    W.err = e.code || "network";
    W.errDetail = e.detail || "";
    saveWatch();
    if (manual) toast(watchErrorText(e.code, e.detail), "error");
    return false;
  } finally {
    watchState.busy = "";
    if (typeof watchChanged === "function") watchChanged();
  }
}

/** Nach einer Änderung (Suchwort, Einstellung): kurz warten, dann an den Wächter schicken */
function scheduleWatchSave(ms) {
  W.dirty = true;
  saveWatch();
  if (!watchOn()) return;
  clearTimeout(watchState.timer);
  watchState.timer = setTimeout(() => {
    if (watchState.busy) { scheduleWatchSave(1500); return; }
    watchDo("save", false);
  }, ms || 1200);
}

/** Erste Einrichtung: neues Passwort, Suchwörter hinschicken */
async function watchConnectNew(url) {
  url = String(url || "").trim().replace(/\/$/, "");
  if (!validScriptUrl(url)) throw watchError("url");
  const key = randomKey();
  const data = await callWatch(url, key, "save", { settings: watchSettings() });
  W = { url, key, dirty: false };
  takeWatchData(data);
}
/** Zweites Gerät: mit Code verbinden, Suchwörter vom Wächter übernehmen */
async function watchConnectCode(code) {
  const c = parseCode(code);
  if (!c) throw watchError("code");
  const data = await callWatch(c.url, c.key, "status");
  W = { url: c.url, key: c.key, dirty: false };
  takeWatchData(data);
}
function watchDisconnect() {
  W = {};
  saveWatch();
}

// Automatisch auffrischen: beim Zurückkehren in die App, alle 2 Minuten und wenn das Netz wieder da ist
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Date.now() - (W.fetched || 0) > 30000) watchDo("status", false);
});
window.addEventListener("online", () => watchDo("status", false));
setInterval(() => { if (document.visibilityState === "visible") watchDo("status", false); }, WATCH_EVERY_MS);
