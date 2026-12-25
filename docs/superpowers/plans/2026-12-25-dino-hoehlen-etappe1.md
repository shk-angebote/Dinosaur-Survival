# Dino-Höhlen Etappe 1 (Server, Freitagskampf) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Jeden Freitag 30 Minuten Kampf um die vier Dino-Höhlen, komplett auf dem Server: Wächter, Anmarsch, Besatzung, Rallye, Zeiten, Grenze je Allianz, Besitzer für eine Woche. Im Spiel gibt es dafür noch keine Knöpfe (Etappe 2).

**Architecture:** Zeitplan, Grenze und Auswertung als reine Funktionen in `src/shared/caveBattle.ts`. Der Stand der vier Höhlen liegt im Weltstand (`src/server/caves.ts`), jede Höhle ist ein Dinonest mit Besetzungszeit, damit `volcanoAssault.ts` und `volcanoControl.ts` unverändert rechnen. Einzelangriffe laufen über die Angriffsliste (`pvpAttacks`, Feld `cave`), Rallyes über die Rallye-Liste. Beide Ankünfte wertet eine Stelle aus (`src/server/caveAttacks.ts`), in der Reihenfolge ihrer Ankunft.

**Spec:** `docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md` (freigegeben am 25.12.2026, mit höchstens zwei Höhlen je Allianz)

## Global Constraints
- Freitag 19:00 bis 19:30 UTC, Ankündigung 10 Minuten vorher, alle vier Höhlen zugleich. Erster Kampf am ersten Freitag, an dem das 2. Gebiet beim Beginn offen ist.
- Mitglied einer Allianz und Signalfeuer 6. Angriff und Rallye erst nach dem Beginn.
- Wächter „Raptor-Rudel“ = `getDinoCombatPower('velociraptor', 3)`. Platz = Rallye-Größe des Eroberers. Höchstens 3 Helden je Spieler. Kein 2,5-Millionen-Deckel für Angreifer.
- Grenze 1, mit einer Höhle aus der Vorwoche 2, nie mehr. Sie gilt für gleichzeitiges Besetzen (Start und Ankunft) und für die Auswertung.
- Auswertung: alle Zeiten über 0 absteigend, eine Höhle geht an die erste Allianz unter ihrer Grenze. Gleichstand: wer am Ende drin sitzt.
- Verluste wie am Vulkan, sofort beim Kampf gebucht. Angreifer: gewonnen `capacity`, verloren `split`. Verteidiger: hinausgeworfen `capacity`, gehalten `infirmary`. Keine Beute, keine Allianz-EP. Nur wer kämpft, verliert den Feuerring; Nachfüllen nicht.
- Alle Zahlen in `CAVE_BATTLE` (HIER ANPASSEN). Schalter: `DINO_CAVES=off`; nur außerhalb des Live-Betriebs `CAVE_BATTLE=now` und `CAVE_EASY=true`. Bis Etappe 4 bleibt im Live-Betrieb alles aus (`CAVES_LIVE = false`).
- Neue Texte in 8 Sprachen. Alte Weltdateien laden weiter, alte Browser übergehen die neuen Felder.

## Eigene Entscheidungen (im Entwurf offen)
- Käme ein Trupp oder eine Rallye erst nach dem Kampfende an, lehnt der Server schon den Start ab. So verliert niemand umsonst seinen Feuerring.
- Fällt ein Freitag ganz aus, weil der Server steht, behalten die Besitzer ihre Höhlen bis zum nächsten Kampf.
- Eine leere Besatzung gibt es nicht: Dann stehen wieder die Wächter da, die Zeit der Allianz bleibt gutgeschrieben.
- Wird `DINO_CAVES=off` mitten im Kampf gesetzt, gehen alle heim und der Kampf zählt nicht.

## Review Focus
- Neustart mitten im Kampf und erst nach dem Kampfende: gleiche Zeiten, Ankünfte aus der Pause zählen mit ihrer echten Ankunftszeit, dann Auswertung.
- Trupp unterwegs, und inzwischen: Allianz verlassen, Grenze erreicht, Kampf vorbei, Höhle verloren, Besatzung voll.
- Besatzung wird hinausgeworfen, während Verluste noch nicht abgeglichen sind: Soldaten weder doppelt noch verloren, Helden sofort frei.
- Rallye auf eine Höhle landet nie im Vulkankampf und überschreibt keine fremde Rallye.
- Spieler wird zurückgesetzt, umbenannt (Gast wird Konto), hinausgeworfen, Allianz aufgelöst.

### Task 1: Regeln `src/shared/caveBattle.ts`, Lage in `src/shared/caveSpots.ts` (Test `tests/caveBattle.test.ts`)
**Produces:** `CAVE_SPOTS: { id, name, x, y }[]` (`cave_north`, `cave_south`, `cave_west`, `cave_east`), `isCaveId(id)`; `CAVES_LIVE`; `CAVE_BATTLE`; `CaveWindow { startsAt, endsAt }`; `caveWindow(nowMs, openAt): CaveWindow | null` (laufender oder nächster Kampf); `testCaveWindow(testStartedAt, nowMs): CaveWindow | null` (nur solange er läuft); `caveGuardianPower(easy)`; `caveLimit(previousOwners, allianceId)`; `CaveClaim { caveId, allianceId, ms, inside }`; `awardCaves(claims, limitOf): Map<caveId, CaveClaim>`.
- [x] Tests: Freitag auf die Millisekunde (davor, Beginn, Ende, danach), Welt 1 (01.01.2027) und Welt 2 (08.01.2027), 2. Gebiet öffnet mitten am Freitag, Grenze 1 und 2, Beispiel aus dem Entwurf, zu viele Höhlen vorn → Rest an die nächste Allianz, Gleichstand, niemand, 0 Sekunden zählen nicht.
- [x] Fehlschlag prüfen, umsetzen, grün, Commit.

### Task 2: Stand der Höhlen `src/server/caves.ts`, `src/server/worldStore.ts` (Test `tests/caves.test.ts`)
**Produces:** `Cave` (= `NestDTO` + `phase, battleEndsAt, holds, holdCreditedAt, owner`), `CaveOwner { allianceId, ms, members }`, `CaveWorld { startsAt, endsAt, fighting, announcedFor, guardianPower, previousOwners, caves }`; `createCaves(saved?)`; `caveSwitches(env, live?) → { enabled, testFight, easy }`; `settleCaves(world, window, nowMs, guardianPower, allianceOf) → { changed, events: CaveEvent[] }`; `stopCaves(world)`; `evictFromCaves(world, isOut, nowMs)`; `renameCavePlayer`; `cavesView(world, window, nowMs, allianceOf): CavesDTO`; `caveGarrisonsOf(world, uid)`. Weltstand: `worldStore.caves`, `.caveWindow(nowMs)`, `.settleCaveWorld(nowMs)`.
- [x] Tests: Ankündigung genau einmal, Beginn stellt Wächter auf und merkt sich die Besitzer der Vorwoche, Ende schickt alle heim und schreibt Besitzer samt Mitgliederliste, Neustart davor, mittendrin und danach, ausgefallener Freitag, Testkampf zählt als neue Woche, Eroberer geht (Nachfolger), alle gehen (Wächter zurück), aufgelöste Allianz, Speichern und Laden in Datei und SQLite, alte Weltdatei, kaputte Werte, Schalter, Live-Sperre, Ansicht ohne Namen und Truppen einzelner Spieler.
- [x] Umsetzen, grün, Commit.

### Task 3: Anmarsch und Kampf `src/server/caveAttacks.ts` (Test `tests/caveAttacks.test.ts`)
**Files:** dazu `src/server/volcanoAssault.ts` (Optionen `powerCap`, `guardianName`), `src/server/pvpAttacks.ts` (`tickPvp` lässt Ankünfte mit `cave` liegen), `src/server/caveReports.ts`, `src/shared/apiTypes.ts` (`PvpAttackDTO.cave { caveId, startsAt }`).
**Produces:** `CaveContext` (= `PvpContext` und die Höhlen, ein gemeinsames Paket statt zwei); `caveCheck(cc, uid, caveId, atMs) → { ok, cave, side, own } | { ok: false, code, error }`; `startCaveAttack(cc, req, nowMs): StartPvpResult`; `enterCave(cc, goal, attackers, leaderUid, battleId, atMs) → { fight, home }`; `caveArrivals(cc, nowMs, rallies) → { changed, back, rallies }`. Codes: `no_cave`, `cave_closed`, `locked`, `no_ledger`, `no_alliance`, `bonfire`, `cave_limit`, `garrison_full`, `invalid_heroes`, `shield_warning`, `too_late`, sonst wie `pickSquad`.
- [x] Tests zu jedem Code und jeder Zeile aus „Review Focus“, dazu: Sieger bleibt gebunden drin, Verlierer läuft geschwächt heim, Verluste beider Seiten einmal und mit dem richtigen Modus, Nachfüllen mit Rest, Feuerring, Stärke über 2,5 Millionen, Berichte.
- [x] Umsetzen, grün, Commit.

### Task 4: Allianz-Rallye (Test `tests/caveRally.test.ts`, `tests/rallyStore.test.ts`)
**Files:** `src/shared/volcanoRallyTarget.ts` (`caveTarget`), `src/server/caveAttacks.ts` (`resolveCaveRally`, aufgerufen von `caveArrivals`), `src/server/rallyStore.ts` (`newRallyId(map, nowMs, rand?)`: die Kennung vergibt immer der Server, ein Wunsch aus dem Browser zählt nicht), `src/server/worldStore.ts` (`bookRallyEp` ohne Höhlen), `server.ts` (Start, Beitritt, Auswertung).
- [x] Tests: Sieg, Niederlage, Nachfüllen, verpasst (Kampfende, Grenze, Anführer nicht mehr in der Allianz), Mitstreiter ohne Allianz kämpft nicht mit, keine EP, Rallye-Kennung immer vom Server.
- [x] Umsetzen, grün, Commit.

### Task 5: Anschluss in `server.ts`, Meldungen, Texte
**Files:** `server.ts`, `src/server/caveReports.ts`, `src/shared/uiTextCaves.ts` (neu, in `mailI18n.ts` eingehängt), `src/shared/apiTypes.ts`.
**Produces:** `POST /api/v1/world/caves/attack` (30 Anfragen je Minute), Weltstand-Feld und Live-Meldung `caves` / `world:caves`, eigene Besatzungen in `GET /world/pvp` (`garrisons`), Meldungen im Ereignis-Chat (Ankündigung, Beginn, Ergebnis).
- [x] Alle 3 Sekunden sowie vor Angriff, Rallye-Start und Beitritt: fällige Ankünfte (allein und Rallye) nach Ankunftszeit, dann Zeitplan. Höhlen zählen in `troopReservation`.
- [x] Alle Texte in 8 Sprachen, Test in `tests/uiTexts.test.ts` und `tests/mailI18n.test.ts`. Dabei die Nest-Berichte mit übersetzen (heute teils deutsch).

### Task 6: Abschluss
- [x] Gegenprobe: absichtliche Fehler müssen auffallen. `npm run lint`, `npm test`.
- [x] Probelauf an einem echten Server mit eigenem Datenordner: zwei Allianzen, Wächter besiegen, verstärken, hinauswerfen, Rallye, zweite Höhle abgelehnt, Neustart mitten im Kampf, Auswertung, danach zwei Höhlen erlaubt.
- [x] `docs/api.md`, Entwurf auf „Etappe 1 fertig“, Commit.
