# Dino-Höhlen Etappe 3 (Server, Kammern) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Wer beim Kampfende Mitglied der Besitzer-Allianz war, schickt Trupps durch die 10 Kammern der Höhle. Kampf, Beute, Wochenstand und Zugang rechnet allein der Server. Im Spiel gibt es dafür noch keine Knöpfe (Etappe 4).

**Architecture:** Kammern, Beute und die Rechnung Kammer für Kammer stehen als reine Funktionen in `src/shared/dinoCaves.ts`, damit das Spiel in Etappe 4 dieselbe Vorschau zeigt. Zugang, Losschicken und Heimholen stehen in `src/server/economyCaves.ts`. Höhlenzüge und Kammerstand liegen im Wirtschaftsbuch (`ledger.world`), wie Jagden und Sammelzüge. Das Ergebnis steht beim Losschicken fest, gebucht wird beim Heimholen.

**Spec:** `docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md` (freigegeben). Etappe 3 am 25.12.2026 freigegeben, nur lokal, ohne Hochladen.

## Global Constraints
- Hinein darf, wer in `cave.owner.members` steht und noch in `owner.allianceId` ist. Keine Besitzer, 2. Gebiet im Nebel oder `DINO_CAVES=off`: zu. Offen bis zum Beginn des nächsten Kampfs. Heimholen geht immer.
- 10 Kammern der Reihe nach, 5 und 10 sind Schatzkammern. Stärke aus `getDinoCombatPower`, mit `CAVE_EASY=true` ein Hundertstel. Arten, Stufen und Beute wie in den Tabellen des Entwurfs.
- Bis zu 3 Helden, mindestens 1 Soldat, 25 Ausdauer, ein freier Marsch. Je Höhle nur ein eigener Trupp.
- Chance `(r − 0,5) × 2`, begrenzt auf 0 bis 1 (r = Stärke des Trupps geteilt durch Stärke der Kammer). Verwundete je gewonnener Kammer `(1,35 − r) × 0,32`, höchstens 22 %, ab r = 1,35 keine. Sie fehlen in der nächsten Kammer. Scheitern: 25 % des ganzen Trupps.
- Ziel erreicht: Beute aller Kammern dieses Zugs, sie bleiben leer. Gescheitert: keine Beute, kein Fortschritt; früher Geräumtes bleibt.
- 1 Minute je betretener Kammer plus Marsch hin und zurück. Marschzeit vom Server, so lang wie bei einem Angriff auf die Höhle.
- Kammerstand gehört zu Höhle und Kampf (`startsAt`). Alte Bücher laden weiter und beginnen bei 0.
- Alle Zahlen in `src/shared/dinoCaves.ts` (HIER ANPASSEN). Neue Ablehnungen in 8 Sprachen.

## Eigene Entscheidungen (im Entwurf offen)
- **Niemand fällt.** Alle Verwundeten kommen ins Krankenzelt, auch wenn die Betten voll sind. Der Entwurf sagt „nichts für immer“.
- Beim Scheitern ist es jeder vierte Soldat des ganzen Trupps, nicht zusätzlich zu den schon Verwundeten. Hat es unterwegs schon mehr getroffen, gilt diese Zahl.
- Wie bei der Jagd: jede Heldenrolle nur einmal, 4 % Vorteil mit der passenden Rolle, die Forschung „Schildwall“ senkt die Verwundeten, Marsch-Tempo wirkt auf Hin- und Rückweg (nicht auf die Zeit in den Kammern).
- Kein Angriff auf andere, also bleibt der Feuerring. Wochenziele zählen Höhlenzüge nicht mit.
- Verwundete bucht der Server beim Heimholen. Bis dahin gilt der ganze Trupp als unterwegs, und die Höhle ist für den nächsten eigenen Trupp besetzt.
- Mitgliederlisten bleiben geheim. Jeder erfährt nur seinen eigenen Zugang (`openCaves` in `GET /world/pvp`). Der Weltstand nennt zusätzlich die Woche (`week`) und im Test `easy`.

## Review Focus
- Neuer Kampf, Austritt oder abgeschaltete Höhlen, während ein Trupp unterwegs ist: Beute kommt heim, die neue Woche beginnt trotzdem bei 0.
- Dieselben Helden oder Soldaten zweimal: Höhle und Jagd, Sammeln, Angriff, Rallye, Besatzung, in beide Richtungen.
- Doppelt getippt, doppelt abgeholt, zu früh abgeholt, dieselbe Marsch-Kennung noch einmal: Beute und Verwundete genau einmal.
- Alte und kaputte Bücher; Speichern und Laden mit laufendem Zug.
- Gast wird Konto: Zugang, Kammerstand und laufender Zug ziehen mit.

### Task 1: Regeln `src/shared/dinoCaves.ts` (Test `tests/dinoCaves.test.ts`)
**Produces:** `DELVE { chamberMs, failLoss, … }`; `CHAMBER_COUNT`; `chamberAt(n) → { species, level, treasure }`; `chamberPower(n, easy?)`; `chamberLoot(caveId, n)`; `delveLoot(caveId, from, to)`; `delveChance(ratio)`; `planDelve({ from, to, troops, powerOf(troops, species), lossFactor, easy? }): DelveStep[]` mit `DelveStep { chamber, power, squadPower, chance, standing }` (`standing` = Soldaten, die nach einem Sieg noch stehen); `ChamberProgress { fight, cleared }`; `clearedChambers(progress, caveId, fight): number`.
- [x] Tests: Stärken und Arten aus der Tabelle des Entwurfs, Stufen im erlaubten Bereich der Art; Beute je Kammer und die Wochensummen bis Kammer 3, 6, 8 und 10; jeder Gegenstand ist im Rucksack bekannt; Chance an den Rändern (0,5 / 0,75 / 1); die sechs Beispiel-Trupps (sicher bis, Chance auf die nächste); das Beispiel im Fenster (Kammer 6 und 7, etwa 1.190 Verwundete); Verwundete fehlen in der nächsten Kammer, Helden nicht; Schildwall; leichter Testmodus; Stand einer anderen Woche zählt 0.
- [x] Fehlschlag prüfen, umsetzen, grün, Commit.

### Task 2: Wochenstand und Zugang `src/server/economyCaves.ts` (Test `tests/economyCaves.test.ts`)
**Files:** dazu `src/shared/apiTypes.ts` (`DelveJobDTO`, `WorldStateDTO.delves`, `.chambers`, `CavesDTO.week`, `.easy`), `src/server/economyHunt.ts` (`sanitizeWorld`), `src/server/caves.ts` (`cavesView`), `src/server/caveAttacks.ts` (`CaveContext.easy`), `src/server/worldStore.ts`.
**Produces:** `CaveAccess = { ok: true; caveId; fight; easy } | { ok: false; code; error }`; `caveAccess(cc, uid, caveId): CaveAccess`; `openCaves(cc, uid): string[]`; `cleanCaveState(delves, chambers)` für `sanitizeWorld`. Codes: `no_cave`, `locked`, `cave_closed`, `not_owner`, `joined_late`.
- [x] Tests: jeder Code; Mitglied beim Kampfende; später beigetreten; ausgetreten; wieder eingetreten; Allianz aufgelöst; Kampf läuft; Höhle ohne Besitzer; nächste Woche; Gast wird Konto; Laden mit laufendem Zug, alten und kaputten Werten; Ansicht nennt Woche und Testmodus, aber keine Mitglieder.
- [x] Fehlschlag prüfen, umsetzen, grün, Commit.

### Task 3: Losschicken und Heimholen (Test `tests/economyCaves.test.ts`, `tests/marchBoost.test.ts`)
**Files:** `src/server/economyCaves.ts`, `src/server/economyGather.ts` (`awayHeroes`, `awayTroops`, `marchCount`; `prepareHuntSquad` aus `startHunt` herausgezogen, von Jagd und Höhle benutzt), `src/server/economyHunt.ts`, `src/server/marchBoost.ts` (`boostDelve`), `src/server/economyCommands.ts`, `src/shared/apiTypes.ts`.
**Produces:** `startDelve(ledger, access, { marchId, depth, heroIds, troops, travelSec }, nowMs, rand, reserved?)`; `collectDelve(ledger, marchId, nowMs)`; Befehle `delve_start` (Tiefe in `depth`, Marsch-Kennung in `expeditionId`, Höhle in `targetId`, Helden in `itemIds`, Soldaten in `huntTroops`) und `delve_collect` (`expeditionId`), Antwort `delveCollected: DelveJobDTO & { items }`; `CommandContext.cave?: CaveAccess`. Codes: `duplicate`, `cave_busy`, `all_cleared`, `invalid_depth`, `no_delve`, `not_ready`, sonst wie bei der Jagd.
- [x] Tests: Sieg über mehrere Kammern, Scheitern in der ersten und in einer späteren, Zeiten, Beute und Fortschritt erst beim Heimholen, Weitermachen, alle 10, Verwundete genau einmal (Modus `infirmary`), jede Ablehnung ohne Kosten, jede Zeile aus „Review Focus“, Marsch-Tempo hin, drinnen und zurück, Wochenziele unverändert.
- [x] Fehlschlag prüfen, umsetzen, grün, Commit.

### Task 4: Anschluss (Test `tests/caveServer.test.ts`)
**Files:** `server.ts` (Befehlsliste, `depth`, vor dem Losschicken `settleCavesAndBroadcast`, Marschzeit, `openCaves` in `GET /world/pvp`), `src/game/gameRuntime.js` (Verwundete aus der Höhle zählen nicht als Vulkan-Verwundete), `src/shared/uiTextCaves.ts`.
- [x] Tests zuerst: Stellen in `server.ts` und `gameRuntime.js`; jede neue Ablehnung in 8 Sprachen.
- [x] Umsetzen, grün, Commit.

### Task 5: Gegenprobe, Probelauf, Abschluss
- [x] Absichtliche Fehler in Regeln, Zugang, Losschicken und Heimholen: Jeder muss einen Test umwerfen.
- [x] Probelauf an einem echten Server mit eigenem Datenordner: Höhle gewinnen, Kampfende, Fremder und Spätzugang abgelehnt, Zug mit Sieg, Neustart während des Zugs, Heimholen, tiefer weiter, Scheitern, Verwundete im Krankenzelt. Dazu ein zweiter mit den Testschaltern `CAVE_BATTLE=now` und `DINO_CAVES=off`.
- [x] `npm run lint`, `npm test`, `npm run build`, `docs/api.md`, Entwurf auf „Etappe 3 fertig“, letzte Selbstprüfung des ganzen Unterschieds, Commit. Kein Push.

## Für Etappe 4 gemerkt
- Vorschau mit `planDelve`, dabei `caves.easy` und den eigenen Stand (`clearedChambers(world.chambers, Höhle, caves.week)`) beachten.
- `GET /world/pvp` neu holen, wenn sich ein Besitzer oder die eigene Allianz ändert, sonst stimmt `openCaves` nicht mehr.
- Helden und Soldaten aus `world.delves` als unterwegs zählen, wie `garrisonsOf` in `worldHuntAndCombat.js`.
- Heimholen von selbst ab `returnAt`, wie bei Jagd und Sammeln. Der Auftrag kennt das Ergebnis schon beim Losschicken: Das Spiel verrät es erst bei der Rückkehr.
- Rückkehr-Meldung: „Dino-Höhle West: Kammer 8 geräumt. 4 PvP-Malerei, 6 PvE-Malerei, 590 Verwundete.“ oder „Dino-Höhle West: Kammer 8 war zu stark. Ohne Beute zurück, 750 Verwundete.“
