# Vachari – Anleitung

**Vachari** hilft dir, auf **Aurena.at** günstig zu kaufen und mit Gewinn weiterzuverkaufen:

1. Ein kleiner **Wächter** in deinem Google-Konto sieht alle 10 Minuten auf Aurena nach deinen Suchwörtern.
2. Kurz bevor eine passende Auktion endet, bekommst du eine **E-Mail**.
3. Du **entscheidest selbst**, ob du bietest. Vachari bietet nie von selbst.
4. Vachari **rechnet** mit Aurena-Gebühr und MwSt. aus, ob nach dem Weiterverkauf Gewinn bleibt und wie hoch du höchstens bieten solltest.
5. Nach dem Kauf schreibt Vachari den **Inserat-Text** für willhaben, Vinted oder eBay. Du kopierst ihn und fügst ihn dort ein.

---

## Was liegt im Ordner `Desktop\Vachari`?

| Datei / Ordner | Wofür |
|---|---|
| `app` | Die App selbst. **Den Inhalt** dieses Ordners lädst du zu GitHub hoch (Teil 3). |
| `Google-Script-fuer-Vachari.txt` | Der Wächter. Kommt in eine Google-Tabelle (Teil 2). |
| `App_am_PC_testen.bat` | Doppelklick = App am PC ausprobieren (Teil 1). |
| `Anleitung.md` | Diese Anleitung. |

---

## Teil 1: Am PC ausprobieren (2 Minuten)

1. Doppelklick auf **`App_am_PC_testen.bat`**.
2. Ein schwarzes Fenster geht auf, danach der Browser mit Vachari.
3. Probier den Reiter **„Prüfen“** aus. Der Rechner funktioniert auch ohne Wächter.
4. Zum Beenden das schwarze Fenster schließen.

> Wenn nichts passiert: Python muss installiert sein. Beim GIO-Trainer und bei Giosie hat es schon funktioniert, also ist es da.

---

## Teil 2: Den Google-Wächter einrichten (einmalig, ca. 15 Minuten)

Der Wächter läuft **in deinem eigenen Google-Konto** und kostet nichts. Er schickt die E-Mails an dein Gmail.

### 2a) Tabelle und Script anlegen

1. Im Browser **sheets.new** eingeben. Eine neue, leere Google-Tabelle geht auf.
2. Oben links auf „Unbenannte Tabelle“ klicken und **Vachari** hineinschreiben.
3. Im Menü **Erweiterungen → Apps Script** klicken. Ein neuer Tab geht auf.
4. Oben links auf **„Unbenanntes Projekt“** klicken und **Vachari** hineinschreiben → **Umbenennen**.
5. Im großen Textfeld steht schon etwas (`function myFunction() …`). **Alles markieren (Strg+A) und löschen.**
6. Die Datei **`Google-Script-fuer-Vachari.txt`** mit dem Editor öffnen (Rechtsklick → Öffnen mit → Editor). **Alles markieren (Strg+A), kopieren (Strg+C)**.
7. Zurück im Apps-Script-Tab: **einfügen (Strg+V)**.
8. **Speichern**: Strg+S oder das Disketten-Symbol 💾.

### 2b) Einmal starten und erlauben

1. Oben neben „▷ Ausführen“ steht eine Auswahl. Dort **`einrichten`** auswählen.
2. Auf **▷ Ausführen** klicken.
3. Es kommt „Autorisierung erforderlich“ → **Berechtigungen prüfen** → dein Google-Konto wählen.
4. Google warnt: **„Google hat diese App nicht überprüft“**. Das ist normal, denn es ist **dein eigenes** Script.
   Klicke auf **Erweitert** → **„Zu Vachari wechseln (unsicher)“**.
5. Google zeigt, was das Script darf → **Zulassen**. Das braucht es dafür:
   - *Tabelle bearbeiten*: Es schreibt die gefundenen Angebote in **diese eine** Tabelle.
   - *Mit externen Diensten verbinden*: Es fragt Aurena nach Angeboten.
   - *E-Mails senden*: Es schickt dir die Hinweise.
   - *Ausführen, wenn du nicht da bist*: Es sieht alle 10 Minuten nach.
6. Unten erscheint „Ausführung abgeschlossen“. In deinem Gmail liegt jetzt die E-Mail **„Vachari-Test: Der Wächter funktioniert“**.

### 2c) Als Web-App bereitstellen

1. Oben rechts **Bereitstellen → Neue Bereitstellung**.
2. Beim Zahnrad ⚙ neben „Typ auswählen“ → **Web-App**.
3. Ausfüllen:
   - Beschreibung: `Vachari`
   - Ausführen als: **Ich**
   - Zugriff: **Jeder**
4. **Bereitstellen** klicken (eventuell nochmal „Zugriff autorisieren“ wie oben).
5. Es erscheint die **Web-App-URL**. Sie beginnt mit `https://script.google.com/macros/s/` und endet auf **`/exec`**.
   **Kopieren** und kurz aufheben (z. B. in eine Notiz). Du brauchst sie in Teil 5.

> **Ist „Zugriff: Jeder“ gefährlich?** Nein. Die Adresse ist lang und geheim. Und ohne das Passwort, das die App beim ersten Verbinden festlegt, antwortet der Wächter niemandem.
> **Deshalb:** Verbinde die App gleich danach (Teil 5). Das erste Gerät, das sich verbindet, legt das Passwort fest.

---

## Teil 3: Die App ins Internet stellen (GitHub Pages, ca. 10 Minuten)

Das kennst du schon von Giosie. Du brauchst dein GitHub-Konto.

### 3a) Neues Repository

1. Auf **github.com** anmelden → oben rechts **＋** → **New repository**.
2. Repository name: **`vachari`**
3. **Public** auswählen (GitHub Pages ist nur bei „Public“ kostenlos).
   *Keine Sorge:* In den App-Dateien stehen **keine** Passwörter und keine Daten von dir.
4. Haken bei **„Add a README file“** setzen.
5. **Create repository**.

### 3b) Dateien hochladen (ohne Programmieren)

1. Im neuen Repository: **Add file → Upload files**.
2. Im Windows-Explorer den Ordner **`Desktop\Vachari\app`** öffnen.
3. **Alles darin markieren (Strg+A).** Das sind die Ordner `css`, `icons`, `js` und die Dateien `index.html`, `manifest.webmanifest`, `sw.js`.
4. Alles zusammen **mit der Maus in das GitHub-Fenster ziehen** und loslassen.
   (Ordner gehen nur mit Ziehen, nicht mit „choose your files“.)
5. Warten, bis alle Dateien aufgelistet sind → unten **Commit changes**.
6. **Prüfen:** In der Dateiliste von GitHub muss `index.html` **direkt** zu sehen sein, nicht in einem Ordner `app`.

### 3c) Seite einschalten

1. Im Repository oben **Settings** → links **Pages**.
2. Bei „Build and deployment“ → Source: **Deploy from a branch**.
3. Branch: **main**, Ordner **/ (root)** → **Save**.
4. 1–2 Minuten warten, dann die Seite neu laden. Oben steht dann:
   **„Your site is live at https://DEINNAME.github.io/vachari/“**. Das ist die Adresse deiner App.

---

## Teil 4: Die App aufs Handy holen

**iPhone (Safari):**
1. Die Adresse `https://DEINNAME.github.io/vachari/` in **Safari** öffnen (nicht in Chrome).
2. Unten auf **Teilen** tippen (Viereck mit Pfeil nach oben).
3. **„Zum Home-Bildschirm“** → **Hinzufügen**.
4. Ab jetzt Vachari **immer über das Symbol auf dem Home-Bildschirm** öffnen.

**Android (Chrome):**
1. Die Adresse in **Chrome** öffnen.
2. Oben rechts **⋮** → **„App installieren“** oder **„Zum Startbildschirm hinzufügen“**.
   Manchmal zeigt Vachari selbst einen Knopf **„Jetzt installieren“**.

---

## Teil 5: Wächter verbinden und Suchwörter eintragen

1. Vachari öffnen → oben rechts **⚙** (Einstellungen).
2. Bei **„Wächter (Google-Script)“** auf **„Erste Einrichtung“** tippen.
3. Die **Web-App-URL** aus Teil 2c einfügen → **Verbinden**.
4. Es erscheint **„Verbunden! Der Wächter ist bereit.“**
5. Darunter bei **„Suchwörter“** eintragen, was du suchst. Zum Beispiel:
   - Suchwort: `Makita` · Höchstens: `150` · Verkauf ca.: `300`
   - Suchwort: `Siebträger` · Höchstens: leer lassen · Verkauf ca.: leer lassen
   - **„Höchstens“**: teurere Angebote werden gar nicht gemeldet.
   - **„Verkauf ca.“**: dann rechnet Vachari schon in der E-Mail den Gewinn aus.
6. Bei **„E-Mail kurz vor Auktionsende“** einstellen, wie früh du gewarnt werden willst (z. B. **30 Minuten** oder **1 Stunde**).
7. **„Test-E-Mail senden“** antippen. In deinem Gmail kommt eine Test-E-Mail an.
8. Zur Kontrolle: Reiter **„Angebote“** → **„Jetzt auf Aurena nachsehen“**. Die gefundenen Angebote erscheinen mit Bild, Restzeit und Rechnung.

**Tipps zu Suchwörtern**
- Genaue Wörter (Marke, Modell) finden bessere Sachen als allgemeine Wörter wie „Werkzeug“.
- **Nicht mehr als etwa 15 Suchwörter.** Google erlaubt jedem Script nur eine bestimmte Rechenzeit pro Tag.

---

## Teil 6: Zweites Gerät oder Partner verbinden

Auf dem Gerät, das schon verbunden ist:
1. **⚙** → **„Weitere Geräte & Trennen“** → **„Code für ein zweites Gerät“**.
2. Der Code beginnt mit `VACHARI1:`. Schick ihn dir selbst oder deinem Partner (z. B. per WhatsApp).
   **Der Code ist wie ein Passwort.** Gib ihn nur Menschen, denen du vertraust.

Auf dem neuen Gerät:
1. Vachari installieren (Teil 4) → **⚙** → **„Ich habe einen Code“**.
2. Den ganzen Code einfügen → **Verbinden**.
3. Die Suchwörter kommen automatisch mit.

> Die **E-Mails** gehen immer an das Gmail-Konto, in dem der Wächter läuft (also deins).
> Gekaufte Ware unter „Meine Ware“ wird **nicht** zwischen den Geräten abgeglichen. Jedes Gerät hat seine eigene Liste.

---

## Teil 7: So arbeitest du jeden Tag

1. **E-Mail kommt:** „Vachari: 3 Auktionen enden bald“. Darin stehen zu jedem Angebot das aktuelle Gebot, die **Gesamtkosten** und, wenn du „Verkauf ca.“ eingetragen hast, der **Gewinn** und dein **Höchstgebot**.
2. **Prüfen:** Öffne Vachari → **Angebote** → beim Angebot **„Prüfen“**.
   - Mit den Knöpfen **willhaben / Vinted / eBay (verkauft)** siehst du, was Leute wirklich dafür zahlen.
     *eBay „verkauft“ zeigt echte Verkaufspreise. Das ist am ehrlichsten.*
   - Trag einen **realistischen** Verkaufspreis ein, eher etwas weniger.
   - Vachari zeigt: **Lohnt sich / Knapp / Lohnt sich nicht** und **„Dein Höchstgebot“**.
3. **Bieten:** Das machst **du selbst auf Aurena** („Aurena ↗“). **Nie über dein Höchstgebot!**
   Gebote in der letzten Minute verlängern die Auktion um 60 Sekunden.
4. **Gewonnen?** Im Rechner das echte Zuschlags-Gebot eintragen → **„Gekauft – zu meiner Ware“**.
   Bezahlen und abholen läuft über Aurena. Die Abholtermine stehen im Posten.
5. **Inserieren:**
   - Zu Hause **eigene Fotos** machen. Die Fotos von Aurena gehören Aurena und dürfen nicht verwendet werden.
   - Reiter **„Inserat“** → Ware wählen → Plattform wählen → Zustand, Zubehör, Mängel ausfüllen.
   - **„Text kopieren“** → **„willhaben öffnen ↗“** (bzw. Vinted/eBay) → neue Anzeige → Text einfügen, Fotos dazu, Preis eintragen.
   - Zurück in Vachari: **„Als inseriert markieren“**.
6. **Verkauft:** Reiter **„Meine Ware“** → Ware antippen → Stand **„Verkauft“** → **„Verkauft für“** eintragen → **Speichern**.
   Oben siehst du deinen **Gewinn mit verkaufter Ware**.

> **iPhone-Hinweis:** Tippst du in der E-Mail auf „In Vachari prüfen“, öffnet sich Vachari in **Safari** und nicht in der App vom Home-Bildschirm. Safari hat einen eigenen Speicher. Zum Nachrechnen ist das in Ordnung.
> **Zum Speichern** („Gekauft“) aber bitte **die App vom Home-Bildschirm** öffnen → Angebote → Prüfen. Sonst landet die Ware in Safari und nicht in deiner App.

---

## Teil 8: So rechnet Vachari (Beispiel)

Du bietest **100 €** und willst um **300 €** auf willhaben verkaufen:

| | |
|---|---|
| Gebot | 100,00 € |
| + 18 % Aurena-Auktionsgebühr | 18,00 € |
| + 20 % MwSt. auf (Gebot + Gebühr) | 23,60 € |
| **= Gesamtkosten** | **141,60 €** |
| Verkauf auf willhaben | 300,00 € |
| **= Gewinn** | **158,40 €** |

**Höchstgebot:** Vachari rechnet zurück, wie viel du höchstens bieten darfst, damit noch **mindestens 50 € Gewinn** und **mindestens 30 % Rendite** übrig bleiben. Im Beispiel sind das **162 €**.

Alles einstellbar unter **⚙ → Rechnung**:
- Auktionsgebühr (18 %) und MwSt. (20 %). Bitte im jeweiligen Posten prüfen, manche Posten haben andere Gebühren.
- „Ich kaufe privat – die MwSt. zählt als Kosten“ (eingeschaltet, weil du privat kaufst).
- Mindestgewinn, Mindestrendite, Transport pauschal.
- **Verkaufsgebühren** je Plattform: willhaben 0 %, Vinted 0 %, eBay 10 %.
  **eBay bitte selbst nachsehen**, was für dich gilt, und den Wert anpassen.

---

## Teil 9: Updates

**Neue App-Version (wenn Claude etwas verbessert hat):**
1. Auf GitHub im Repository `vachari`: **Add file → Upload files**.
2. Die geänderten Dateien aus `Desktop\Vachari\app` hineinziehen. Gleiche Namen werden ersetzt. Bei Unterordnern (z. B. `js`) den **ganzen Ordner** ziehen.
3. **Commit changes** → 1–2 Minuten warten.
4. In Vachari: **⚙ → Updates → „Nach Updates suchen“ → „Jetzt aktualisieren“**.
   Deine Daten bleiben dabei erhalten. Oft erscheint der Hinweis „Neue Version“ auch von selbst.

**Neue Wächter-Version (wenn sich das Google-Script ändert):**
1. Google-Tabelle „Vachari“ → **Erweiterungen → Apps Script**.
2. Alles löschen → den neuen Text aus `Google-Script-fuer-Vachari.txt` einfügen → **Speichern**.
3. **Bereitstellen → Bereitstellungen verwalten** → Stift ✏️ → Version: **„Neue Version“** → **Bereitstellen**.
4. Die Adresse bleibt gleich. In der App musst du nichts ändern.

---

## Teil 10: Sicherung

Deine Waren, Suchwörter und Einstellungen liegen **nur auf dem Handy**.
- **⚙ → Sicherung → „Sicherung speichern“** erstellt eine Datei. Bewahre sie z. B. in iCloud, Google Drive oder per E-Mail an dich auf.
- **„Sicherung laden“** holt sie zurück, etwa auf einem neuen Handy.
- **„Laden rückgängig“** holt den Stand von vor dem Laden zurück, falls du die falsche Datei erwischt hast.
- Das Wächter-Passwort ist **nicht** in der Sicherung. Nach dem Laden auf einem neuen Gerät verbindest du den Wächter mit dem Code (Teil 6).

---

## Teil 11: Ehrlich gesagt – bitte lesen

- **Wie viel Geld?** Das hängt ganz von deinen Funden ab. Realistisch sind am Anfang ein paar gute Käufe im Monat mit 30–150 € Gewinn pro Stück. Dafür brauchst du Zeit für Abholung, Reinigung, Fotos, Nachrichten und Versand. Manche Ware verkauft sich langsam oder hat versteckte Mängel. Fang klein an.
- **Aurena hat keine offizielle Schnittstelle.** Der Wächter liest dieselben Daten wie die Aurena-Webseite. Wenn Aurena seine Seite umbaut, kann der Wächter aufhören zu funktionieren. Dann kommt die E-Mail **„Vachari: Aurena antwortet nicht“**, und Claude muss das Script anpassen.
- **Ein Zuschlag ist ein verbindlicher Kauf.** Abholung meist selbst am Standort.
- **Gewerbe:** Wer regelmäßig einkauft, um mit Gewinn weiterzuverkaufen, betreibt in Österreich meist ein **Gewerbe** (Gewerbeschein, Steuern, Gewährleistung). Im Zweifel einen **Steuerberater** fragen, bevor es mehr wird.
- **Vinted** ist für private Verkäufe gedacht. Gewerblich geht dort nur mit einem **Vinted-Pro-Konto**.
- **Der Hinweis „Privatverkauf, keine Gewährleistung“** im Inserat gilt nur, wenn du wirklich privat verkaufst.
- **Konten** bei willhaben, Vinted, eBay, Aurena und Zahlungsanbietern legst **du selbst** an. Vachari tippt nirgends Zahlungs- oder Bankdaten ein.

---

## Teil 12: Wenn etwas nicht geht

| Problem | Lösung |
|---|---|
| „Die Adresse muss mit https://script.google.com/macros/s/ beginnen und auf /exec enden.“ | Du hast die falsche Adresse kopiert, z. B. die der Tabelle. Nimm die **Web-App-URL** aus Teil 2c. |
| „Das Google-Script antwortet nicht richtig …“ | Bei der Bereitstellung stand nicht **„Zugriff: Jeder“**. Bereitstellen → Bereitstellungen verwalten → ✏️ → Zugriff: Jeder → Neue Version → Bereitstellen. |
| „Das Passwort passt nicht zu diesem Google-Script.“ | Ein anderes Gerät war zuerst da. Verbinde dich mit dem **Code** von dem Gerät (Teil 6). |
| Keine E-Mails | ⚙ → „Wächter eingeschaltet“ muss an sein. Suchwörter eingetragen? Im Gmail auch unter **Spam** nachsehen. „Test-E-Mail senden“ probieren. |
| „Problem beim letzten Durchlauf: Aurena …“ | Meist nur kurz. Wenn es länger als einen Tag bleibt, Claude fragen. |
| App zeigt alte Version | ⚙ → „Nach Updates suchen“. Sonst App schließen und neu öffnen. |
| Ganz neu anfangen mit dem Wächter | In Apps Script links **Projekteinstellungen** (Zahnrad) → ganz unten „Script-Properties“ → `SCHLUESSEL` löschen. Danach in der App „Vom Wächter trennen“ und „Erste Einrichtung“ neu machen. |
