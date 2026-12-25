# Glutregen Etappe 2 (Spiel) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Der Glutregen ist im Spiel zu sehen und zu spielen: Brocken fallen auf die Weltkarte, eine Leiste zeigt die Restzeit, ein Fenster die Beute, ein Trupp holt sie ab, Kalender und Server-Nachricht kündigen den Regen an.

**Architecture:** Der Server ist fertig (Etappe 1) und bekommt nur die Startnachricht dazu. Die Rechnung und die Texte für Leiste, Fenster und Rückkehr stehen als reine Funktionen in `src/game/fireRainView.ts`, das 3D-Modell in `src/fireChunk3d.ts`. `gameRuntime.js`, `worldmap3d.ts` und `multiplayerBridge.ts` rufen sie nur auf. Marsch, Truppwahl und Abholen laufen über den vorhandenen Weg des Sammelns.

**Spec:** `docs/superpowers/specs/2026-12-24-glutregen-design.md` (freigegeben am 24.12.2026), Abschnitt „So sieht es aus“.

## Global Constraints
- Alle Zahlen kommen aus `FIRE_RAIN` (`src/shared/fireRain.ts`), im Browser steht keine zweite Kopie.
- Zeit im Browser immer über `gameNow()`. Ob es regnet und welche Brocken noch da sind, entscheidet die Uhr: Das Verschwinden meldet der Server nicht.
- Fehlt `fireRain` in den Weltdaten (abgeschaltet oder alter Server), gibt es keine Leiste, keine Brocken und keinen Kalendereintrag, auch keinen Fehler.
- Kein Stufen-Bonus und kein Rückruf-Knopf bei Brocken.
- Neue Texte in 8 Sprachen (`de|en|tr|fr|pl|nl|ko|zh`).
- Nur lokale Commits auf `alpha-0.1`, kein Hochladen. `FIRE_RAIN=off` bleibt auf den Live-Welten.

## Entscheidungen, die der Entwurf offen lässt
- **Fallen:** Ein Brocken fällt, wenn er im Browser zum ersten Mal ins Bild kommt, aus Richtung des Vulkans. Sonst sähe es fast niemand, denn der Ausschnitt zeigt nur wenige Prozent der Karte. Vergebene Brocken liegen gleich am Boden, ebenso alle, wenn das Gerät „Bewegung reduzieren“ eingestellt hat.
- **Direkt starten** schickt einen Soldaten, ohne Soldaten den schwächsten freien Helden. Die Beute ist für jeden Trupp gleich, und mit dem heutigen Vorschlag (3 beste Helden und alle Soldaten) könnten kleine Spieler nur einen Brocken holen, solange der erste Trupp unterwegs ist.
- **Zum nächsten Brocken** springt zum freien Brocken, der dem eigenen Dorf am nächsten liegt, und öffnet sein Fenster. Nochmal gedrückt, geht es zum nächstweiteren.
- **Beschriftung:** Brocken tragen ihren Namen immer sichtbar auf der Karte, vergebene in Grau „Vergeben“.

## Review Focus
- Der Regen endet oder ein anderer schnappt den Brocken weg, während mein Fenster offen ist: Das Fenster zeigt es, kein toter Knopf.
- Neu laden, während der eigene Trupp unterwegs ist: Marschkarte, Fenster und Meldung bei der Rückkehr stimmen weiter.
- Verbindung bricht ab und kommt wieder: Brocken stehen richtig da und fallen nicht noch einmal.
- Kleiner Spieler (ein Held, wenige Soldaten) holt drei Brocken gleichzeitig.
- Asche-Limit des Tages erreicht: Das Fenster verspricht keine Vulkanasche mehr.
- Lange Texte (Französisch, Polnisch) auf 360 Pixel Breite: Leiste und Fenster passen.

### Task 1: Rechnung und Texte (`src/game/fireRainView.ts`, Test `tests/fireRainView.test.ts`)
**Produces** in `src/shared/fireRain.ts`: `visibleFireChunks(rain: FireRainDTO | null | undefined, nowMs): FireChunkDTO[]` (freie bis `endsAt`, vergebene bis `takenUntil`).
**Produces** in `src/game/fireRainView.ts`:
- `isFireRaining(rain, nowMs): boolean`; `mergeFireChunk(rain, chunk): FireRainDTO | null` (ersetzt per Kennung, unbekannte kommen dazu, `null` bleibt `null`)
- `freeFireChunks(rain, nowMs, home: { xPct, yPct }): FireChunkDTO[]` (nächster zuerst); `nextFireChunk(free, currentId): FireChunkDTO | null` (reihum)
- `fireChunksLeft(rain, tally, nowMs): number`; `fireAshLeft(tally, nowMs): number`
- `fireLoot(stonePerHour, ashLeft, nameOf): { sure: string; luck: string }`; `fireReturnText(stone, items, nameOf): string`
- `smallestSquad(troops: Record<string, number>, freeHeroIds: string[]): { heroIds: string[]; troops: Record<string, number> }` (Helden schwächster zuerst)
- `fireRainBar(rain, tally, nowMs, home): { left: string; count: string; next: 'button' | 'none_free' | 'limit' } | null`
- [x] Tests zu jeder Funktion, Grenzen auf die Millisekunde, dann umsetzen.

### Task 2: Daten bis ins Spiel
**Files:** `src/multiplayerBridge.ts` (Feld `fireRain`, `world:init`, REST-Start, `world:fire_rain`, `world:fire_chunk`), `src/hooks/useMultiplayer.ts`, `src/game/gameRuntime.js` (`mpWorld.fireRain`, Zähler aus `resp.world.fireRain` als `state.fireRainTally`).
- [x] Fehlt `fireRain` im Weltstand, wird der alte Wert gelöscht.
- [x] Prüfung im Browser: `window.DinoMultiplayer.getWorldData().fireRain`.

### Task 3: Brocken auf der Karte
**Files:** `src/fireChunk3d.ts` (neu), `src/worldmap3d.ts` (`WorldMapEntitiesPayload.fireChunks?: { id, wx, wy, taken }[]`, Treffer-Art `fire_chunk`), `src/shared/worldPreview.ts`, `src/game/gameRuntime.js` (Marker, Übersichtskarte, 3D-Abgleich), `src/styles/game.css`. Test `tests/fireChunk3d.test.ts`, `tests/worldPreview.test.ts`.
**Produces:** `fireChunkFall(ageMs): { height: number; back: number; impact: number | null }` (Höhe 1 → 0 beschleunigt, Einschlagring 0 → 1), `createFireChunkLayer(scene, mats)` mit `sync(items)`, `update(t, camera)`, `scale(s)`, `hitMeshes()`.
- [x] Freier Brocken: dunkler Fels, glühende Risse, Schein am Boden. Vergeben: erkaltet, ohne Schein, Punkt auf der Übersichtskarte grau.
- [x] Bäume weichen wie bei Sammelstellen (`updateClearings`).

### Task 4: Leiste, Fenster, Trupp
**Files:** `src/game/gameShellMarkup.ts` (`#wmFireRainBar`), `src/game/gameRuntime.js`, `src/styles/game.css`.
- [x] Truppprüfung und Truppauswahl aus `launchWorldMarch` und `renderWorldNodeSheet` als Hilfsfunktionen herausziehen (Verhalten unverändert), für Brocken wiederverwenden.
- [x] Leiste, Fenster, „Trupp wählen“, „Direkt starten“, Marschkarte ohne Stufe und Rückruf, Meldung bei der Rückkehr.
- [x] Im Ansehen-Modus ist die Leiste weg.

### Task 5: Kalender und Startnachricht
**Files:** `src/shared/eventCalendar.ts` (Art `fire_rain`), `src/components/EventCalendarView.tsx`, `src/components/VolcanoStatusWidget.tsx`, `src/server/fireRain.ts` (`fireRainStartMessage(freeChunks): string`), `server.ts`. Tests `tests/eventCalendar.test.ts`, `tests/fireRainServer.test.ts`.
- [x] „Glutregen läuft“ mit Restzeit, „Nächster Glutregen“ mit Uhrzeit, nichts bei fehlenden Daten.
- [x] Nachricht genau einmal je Regen, nicht nach einem Neustart mitten im Regen.

### Task 6: Übersetzungen, Patchnote, Doku
**Files:** `src/shared/uiTextWorld.ts`, `uiTextGameAlliance.ts`, `uiTextServer.ts`, `patchnotes/0.11.0.json`, `docs/api.md`.

### Task 7: Anspielen und Abschluss
- [x] Eigener Testserver mit `FIRE_RAIN=now`: Handy- und Desktop-Größe, alle Punkte aus „Review Focus“, dazu ein zweiter Spieler.
- [x] Gegenprobe mit absichtlichen Fehlern, `npm run lint`, `npm test`, eigene Durchsicht des ganzen Unterschieds, Commit.
