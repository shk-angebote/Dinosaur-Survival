# Glutregen Etappe 1 (Server) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Der Server lässt zweimal am Tag Glutbrocken fallen, nimmt Trupps dorthin an und bucht die Beute. Im Spiel ist davon noch nichts zu sehen (Etappe 2).

**Architecture:** Regeln und Zeitplan als reine Funktionen in `src/shared/fireRain.ts`. Die Brocken liegen als eigene Liste im Weltstand (`src/server/fireRain.ts`, gespeichert im `worldStore`). Ein Trupp zum Brocken ist ein normaler Sammelauftrag (`ledger.world.gathers`), bei dem Beute und alle Zeiten schon beim Start feststehen (`resolved: true`, `fireRain: true`). Abholen, Truppen-Bindung und Wochenziele laufen dadurch über den vorhandenen Weg.

**Spec:** `docs/superpowers/specs/2026-12-24-glutregen-design.md` (freigegeben am 24.12.2026)

## Global Constraints
- Regen 11:00 und 18:00 UTC, je 60 Minuten. Brocken: 10 + 2 je aktivem Spieler (7 Tage, ohne Testbots), höchstens 120.
- Höchstens 3 Brocken pro Spieler und Regen, gezählt beim Losschicken. Bergung 120 Sekunden für jeden.
- Beute je Brocken: Stein = 10 Minuten eigene Produktion, mindestens 400; 3 `amethystSmall`; `volcanicAsh` 50 % (höchstens 3 je UTC-Tag, getrennt vom Expeditions-Limit); `amethystLarge` 25 %; `speedup5m` 20 %; `goldenBones` 10 %. Keine Knochen, keine Helden-XP.
- Alle Zahlen in `FIRE_RAIN` (HIER ANPASSEN). Schalter `FIRE_RAIN=now` (Test: Regen ohne Pause ab Serverstart) und `FIRE_RAIN=off`.
- Neue Server-Texte brauchen Zeilen in `src/shared/uiTextServer.ts` (8 Sprachen). Alte Browser dürfen an den neuen Feldern nicht scheitern.

## Review Focus
- Zwei Spieler wollen denselben Brocken: Der erste bekommt ihn, beim zweiten wird nichts gezählt und nichts gebunden.
- Abgelehnter Start (kein Trupp, zu viele Soldaten, Limit): Brocken bleibt frei, Zähler unverändert.
- Neustart mitten im Regen: gleiche Brocken, Reservierungen und Zähler; laufende Trupps bringen ihre Beute.
- Trupp kommt erst nach dem Ende des Regens an: Beute trotzdem.
- Kennung aus dem vorigen Regen: klare Meldung, keine Buchung.
- Tempo-Item auf dem Hinweg: Bergung und Rückkehr rücken mit vor; während der Bergung abgelehnt und nicht verbraucht.

### Task 1: Regeln `src/shared/fireRain.ts` (Test `tests/fireRain.test.ts`)
**Produces:** `FIRE_RAIN`; `FireRainWindow { active, startsAt, endsAt, nextStartsAt }`; `fireRainWindow(nowMs)`; `testFireRainWindow(testStartedAt, nowMs)`; `fireChunkCount(activePlayers)`; `fireChunkStone(stonePerHour)`; `rollFireChunk(stonePerHour, ashLeft, rand): { stone, items }`; `FireRainTally { rainAt, chunks, ashDay, ash }`; `fireRainTally(prev, rainAt, nowMs)`; `isFireChunkId(id)`; `FireChunkDTO { id, xPct, yPct, takenUntil? }`; `FireRainDTO` (Fenster plus `chunks`).
- [x] Tests: Grenzen des Fensters auf die Millisekunde, Tageswechsel, nie zugleich mit dem Vulkankampf, Anzahl (0 → 10, 10 → 30, 1000 → 120, ungültig → 10), Stein (Mindestmenge, 10 Minuten), Würfel-Grenzen, Asche-Limit, Zähler bei neuem Regen und neuem Tag, kaputte Werte.
- [x] Fehlschlag prüfen, umsetzen, grün.

### Task 2: Brocken im Weltstand (Test `tests/fireRainServer.test.ts`)
**Files:** `src/server/fireRain.ts`, `src/server/worldStore.ts`.
**Produces:** `FireRainState { startsAt, endsAt, chunks }`; `emptyFireRain()`; `sanitizeFireRain(raw)`; `settleFireRain(state, window | null, nowMs, spawn): { started, changed }`; `fireRainView(state, window | null): FireRainDTO | undefined`; `worldStore.fireRain`, `.fireRainWindow(nowMs)`, `.settleFireRainWorld(nowMs, rand?)`.
- [x] Tests: Anzahl und Lage (offen, Abstand 24 zu Dörfern, 22 zu Dinos, Stellen, Brocken), kein zweites Auffüllen im selben Regen, Ende (freie weg, vergebene bis `takenUntil`), Schalter `off`, Speichern und Laden über `PersistentWorldStore`, Testbots zählen nicht, `removePlayers` gibt Brocken frei.
- [x] Neu gesetzte Dinos und Stellen halten Abstand zu Brocken (`settleDinoWorld`, `settleNodeWorld`).

### Task 3: Losschicken und Beute
**Files:** `src/server/fireRain.ts` (`startFireChunk`), `src/server/economyGather.ts` (Truppprüfung als `pickSquad` herausziehen, `cleanGather` behält `fireRain`), `src/server/economyHunt.ts` (`sanitizeWorld` behält `fireRain`), `src/server/marchBoost.ts`, `src/server/economyCommands.ts` (`ctx.fireRain`), `src/shared/apiTypes.ts`, `src/shared/uiTextServer.ts`.
**Produces:** `startFireChunk(ledger, rain, uid, req, nowMs, rand, reserved?): StartGatherResult`, Fehlercodes `no_chunk`, `chunk_taken`, `chunk_limit`, sonst wie `startGather`.
- [x] Tests zu jeder Zeile aus „Review Focus“, dazu: Abholen genau einmal und nicht zu früh, Truppen und Helden unterwegs gebunden, Feuerring bleibt, Wochenziel zählt, Asche-Limit über zwei Regen.

### Task 4: Anschluss in `server.ts`
- [x] Alle 3 Sekunden, vor jedem Befehl und bei jeder Weltabfrage `settleFireRainWorld`. Neuer Regen als `world:fire_rain` (ganzer Stand), vergebener oder beschleunigter Brocken als `world:fire_chunk`. Weltstand bekommt `fireRain`.
- [x] Ziel für Marschzeit und Nebel-Prüfung: Brocken oder Sammelstelle. `spawnAvoidPoints` kennt die Brocken.

### Task 5: Abschluss
- [x] `npm run lint`, `npm test`. Probe an einem echten Server mit eigenem Datenordner und `FIRE_RAIN=now`: Gast anmelden, Trupp schicken, Brocken wird vergeben, Neustart, Beute abholen, vierter Brocken abgelehnt.
- [x] `docs/api.md`, Commit.
