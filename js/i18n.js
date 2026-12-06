/* Vachari – Texte (nur Deutsch)
 *
 *   tr("Text mit {x}", {x: 1})  → setzt {x} ein
 * Alle Texte stehen direkt auf Deutsch im Programm. Eine zweite Sprache gibt es nicht.
 */
"use strict";

const LOCALE = "de-AT";   // Zahlen und Datum wie in Österreich

function fill(s, v) {
  return v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s;
}
function tr(s, v) { return fill(s, v); }
