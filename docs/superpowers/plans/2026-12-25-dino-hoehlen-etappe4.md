# Dino-Höhlen Etappe 4 (Spiel, Kammern) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Die Besitzer einer Höhle sehen ihre Kammern, wählen Tiefe und Trupp mit ehrlicher Vorschau, verfolgen den Trupp auf der Karte und bekommen bei der Rückkehr eine Meldung mit der Beute.

**Architecture:** Texte und Zahlen stehen als reine Funktionen in `src/game/chamberView.ts`, das HTML in `src/game/chamberMarkup.ts`, wie bei `caveView.ts` und `caveMarkup.ts`. Die Vorschau rechnet mit `planDelve`, also mit derselben Funktion wie der Server. Marschkarten entstehen allein aus der Liste des Servers (`world.delves`) in `src/game/delveMarches.ts`. In `gameRuntime.js` kommen nur Anschlüsse dazu.

**Spec:** `docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md`, Abschnitt „So sieht es aus“ (freigegeben). Etappe 4 am 25.12.2026 freigegeben, nur lokal, ohne Hochladen.

## Global Constraints
- Fenster der Besitzer, Truppwahl und Rückkehr-Meldung wie im Entwurf. Vorgeschlagen ist die tiefste Kammer, die sicher ist, mindestens die nächste.
- Der Server ist maßgeblich: Zugang (`openCaves`), Kammerstand, Marsch, Beute und Verwundete kommen von ihm. Das Spiel rechnet nur die Vorschau.
- Das Ergebnis steht schon beim Losschicken im Auftrag. Karte und Fenster verraten es nicht.
- Alle neuen Texte in 8 Sprachen, `data-no-i18n` und `escapeHtml` für Namen von Allianzen. Im Client `gameNow()` statt `Date.now()`.
- Handy zuerst: 360 bis 390 px, Knöpfe mindestens 44 px hoch. Das Neuzeichnen im Sekundentakt darf kein Antippen verschlucken (`setHtmlIfChanged`).

## Eigene Entscheidungen (im Entwurf offen)
- „Kampfkraft“ statt „Stärke“, wie überall im Spiel. Beute als „8× PvE-Malerei“, wie beim Glutregen.
- **Welche Beute eine Höhle hat, sehen alle**, auch im Kampf. Das fehlte in Etappe 2, dabei soll sich eine Allianz danach entscheiden. Dazu der Satz, dass nur die Besitzer hineindürfen.
- Wer zu spät beigetreten ist, liest den Grund statt eines Knopfs.
- Der Vorschlag für die Tiefe folgt dem Trupp, bis der Spieler − oder + drückt. Losschicken geht auch ohne Chance.
- Über dem Knopf stehen die Kampfkraft des Trupps und die Aussicht bis zur gewählten Kammer, weil die Liste beim Wählen der Soldaten nach oben aus dem Bild rutscht. Beim Scheitern nennt das Fenster die Zahl der Verwundeten.
- In der Höhle zählt die Uhr bis zum geplanten Ende. Kehrt der Trupp früher um, sieht man das in dem Moment.
- Kein Zurückrufen (Entwurf). Tempo-Items wirken auf Hin- und Rückweg.
- Die vorübergehende Sperre `CAVES_LIVE` fällt im letzten Commit ganz weg. Abschalten geht weiter mit `DINO_CAVES=off`. Auf die Live-Welten kommt es erst nach eigener Freigabe.

## Review Focus
- Der Kampf beginnt, die Allianz ändert sich oder die Höhlen werden abgeschaltet, während die Truppwahl offen ist: zurück zum Höhlen-Fenster. Ein Trupp unterwegs kommt trotzdem heim und meldet sich.
- Neu geladen, anderes Gerät, tagelang weg: Marschkarte, gebundene Helden und Meldung entstehen aus der Server-Liste, die Beute kommt genau einmal in den Rucksack.
- Vorschau gegen Server: gleiche Kampfkraft, Chance, Beute und Verwundete.
- Marschkarte und Fenster verraten eine Niederlage nicht vor der Umkehr.
- Lange Texte (Polnisch, Niederländisch) und zehn Kammern auf 360 px; Antippen genau beim Neuzeichnen.

### Task 1: Gemeinsame Regeln (Tests `tests/dinoCaves.test.ts`, `tests/combatPower.test.ts`)
**Files:** `src/shared/dinoCaves.ts`, `src/server/economyCaves.ts`.
**Produces:** `delveWounded(troops, standing, victory, lossFactor): TroopCounts` (bisher im Server); `CAVE_ENTRY = { notOwner, joinedLate }` (Sätze, die Server und Fenster benutzen).
- [x] Tests: Verwundete bei Sieg, beim Scheitern (jeder vierte, mindestens die schon Verwundeten), mit „Schildwall“; Browser und Server rechnen für alle Bewohner dieselbe Kampfkraft (drei Helden, Konter-Rolle, PvE-Fähigkeit, Ausrüstung, VIP, Forschung).
- [x] Fehlschlag prüfen, umsetzen, grün, Commit.

### Task 2: Höhlentrupps als Märsche (Test `tests/delveMarches.test.ts`)
**Files:** Create `src/game/delveMarches.ts`; Modify `src/game/worldHuntAndCombat.js`.
**Produces:** `DelveMarch { id, kind: 'delve', job, targetName, targetTileX, targetTileY, targetX, targetY, heroes, troops, phase: 'marching_out' | 'exploring' | 'marching_back', startedAt, phaseEndsAt, travelSec }`; `advanceDelveMarch(march, nowMs)`; `syncDelveMarches(marches, delves, nowMs)` (Höhlentrupps stehen vorn, damit die Karten nicht springen).
- [x] Tests: Phasen und Uhren an jeder Grenze; in der Höhle bis zum geplanten Ende, auch wenn der Trupp scheitert; Ziel ist die Höhle auf der Karte; fremde Märsche bleiben, verschwundene Aufträge verschwinden; Reihenfolge stabil zusammen mit `syncPvpMarches`; Helden und Soldaten gelten als unterwegs.
- [x] Fehlschlag prüfen, umsetzen, grün, Commit.

### Task 3: Texte und Zahlen (Tests `tests/chamberView.test.ts`, `tests/caveView.test.ts`)
**Files:** Create `src/game/chamberView.ts`; Modify `src/game/caveView.ts`, `src/shared/uiTextCaves.ts`.
**Produces:** `caveTheme(caveId)`; `lootList(loot, nameOf)`; `chamberBoard({ caveId, week, cleared, easy, delve, nowMs, nameOf }): ChamberBoard`; `delvePreview({ caveId, from, depth, troops, powerOf, lossFactor, easy, nameOf }): DelvePreview`; `delveProblem({ freeMarches, stamina, soldiers, freeSoldiers })`; `delvePhaseText(march, nowMs)`; `delveNotice(job, items, nameOf): { title, detail }`; `caveOwnersKey(caves)`; `CaveViewer.access: boolean | null` und `CaveCard.open`.
- [x] Tests: das Beispiel aus dem Entwurf (Kammer 6 und 7, sicher und 41 %, etwa 1.190 Verwundete); Vorschlag mit starkem, schwachem und leerem Trupp; Grenzen 6 bis 10; „sicher“ nur bei voller Chance, nie „100 %“ oder „0 %“; Aussicht über mehrere Kammern; Beute nur für diesen Zug; alle Fälle des Höhlen-Fensters (Besitzer, zu spät, unbekannt, fremd, Kampf); eigener Trupp unterwegs, auch aus der Vorwoche; alles geräumt; Meldungen mit und ohne Verwundete; jeder Text ist übersetzt.
- [x] Fehlschlag prüfen, umsetzen, grün, Commit.

### Task 4: Fenster als HTML und Gestaltung (Test `tests/chamberMarkup.test.ts`)
**Files:** Create `src/game/chamberMarkup.ts`; Modify `src/game/caveMarkup.ts`, `src/styles/game.css`.
**Produces:** `chamberBoardHtml(board)`, `chamberActionsHtml(board, clock)`, `delvePlanHtml(preview, { beds, duration })`, `delveSendHtml(caveId, preview, problem)`, `delveMarchHtml(march, phase, clock, boosts)`; Knöpfe `data-delve-open`, `data-delve-depth` (Wert = neue Tiefe), `data-delve-send`.
- [x] Tests: zehn Felder mit geräumt, dran, wartend und Schatzkammer; − und + an den Grenzen gesperrt; Knopf nur ohne Problem; alle sichtbaren Texte übersetzt.
- [x] Fehlschlag prüfen, umsetzen, grün, Commit.

### Task 5: Anschluss im Spiel (Test `tests/delveGame.test.ts`)
**Files:** `src/game/gameRuntime.js`.
**Inhalt:** `mirrorWorld` übernimmt `delves` und `chambers`; `refreshPvp` übernimmt `openCaves`; Truppwahl der Jagd wird zu `huntPickerHtml()` und von beiden Fenstern benutzt; Fenster `delve`; Losschicken mit `delve_start`; Marschkarte mit Tempo-Knöpfen; Heimholen mit `delve_collect`; Rückkehr-Meldung (`pendingNotices`, Art `cave`).
- [x] Tests zuerst, mit den echten Funktionen aus der Datei: Heimholen genau einmal, Beute einmal, Wiederholung nach einem Fehler; Losschicken mit den richtigen Feldern; Absage wird angezeigt.
- [x] Umsetzen, grün, `npm run lint`, Commit.

### Task 6: Gegenprobe und Spieltest
- [x] Absichtliche Fehler in Vorschau, Märschen, Fenster und Anschluss: Jeder muss einen Test umwerfen.
- [x] Spieltest im Browser mit 360 und 390 px an einem eigenen Testserver (eigener Datenordner, `WORLD_PHASE=2`, `CAVE_BATTLE=now`, `CAVE_EASY=true`): Höhle gewinnen, Kammern räumen, Neuladen unterwegs, Tempo-Item, zu tief schicken, Rückkehr-Meldung, zu spät beigetreten, andere Sprache. Beute und Verwundete mit der Vorschau vergleichen.

### Task 7: Abschluss
- [x] Live-Sperre `CAVES_LIVE` entfernt, mit Test, `patchnotes/0.12.0.json`, `docs/api.md`, Entwurf auf „Etappe 4 fertig“, `npm run lint`, `npm test`, `npm run build`, letzte Selbstprüfung des ganzen Unterschieds, Commit. Kein Push.
