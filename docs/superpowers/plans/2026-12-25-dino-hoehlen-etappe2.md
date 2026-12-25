# Dino-Höhlen Etappe 2 (Spiel, Freitagskampf) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Der Freitagskampf um die vier Dino-Höhlen ist im Spiel zu sehen und zu spielen: Schild, Fenster, Angriff, Verstärkung, Allianz-Rallye, Berichte, Eventkalender.

**Architecture:** Was Schild und Fenster sagen, steht als reine Funktionen in `src/game/caveView.ts`, das HTML dazu in `src/game/caveMarkup.ts` (Muster: `fireRainView.ts`, `fireRainMarkup.ts`). `gameRuntime.js` schließt beides nur an. Der einzelne Trupp läuft über die vorhandene Angriffsliste (`pvpMarches.ts`), die Rallye über die vorhandenen Fenster. Der Server bekommt drei kleine Ergänzungen (Task 1).

**Spec:** `docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md` (freigegeben). Etappe 2 am 25.12.2026 freigegeben, nur lokal, ohne Hochladen.

## Global Constraints
- Name überall „Dino-Höhle“, Zeichen 🦴. Von den Kammern (Etappe 3 und 4) steht noch nichts im Spiel.
- Fehlt `caves` im Weltstand (abgeschaltet, alter Server), gibt es weder Schild noch Fenster noch Kalendereintrag. Kein Schild im Nebel und keines im Ansehen-Modus einer anderen Welt.
- Kein Zurückrufen, weder unterwegs noch aus der Höhle. Das Fenster sagt das.
- Zeiten laufen nach `gameNow()`. Die Zeit des Besetzers zählt der Browser ab `asOf` weiter, höchstens bis `fight.endsAt`.
- Jede Ablehnung steht dort, wo der Spieler gerade ist: im Fenster der Truppwahl, nicht nur im Allianzfenster (`showToast` ist absichtlich leer).
- Neue Texte in 8 Sprachen in `src/shared/uiTextCaves.ts`. Namen von Stämmen und Allianzen: `escapeHtmlMp` und `data-no-i18n`.
- Handy zuerst (360 bis 390 px), vorhandener Stil (dunkles Braun, Bernstein).
- Höchstens 30 Anfragen je Minute an `/world/pvp`: zusätzliche Abfragen nur für Spieler mit eigenem Trupp und höchstens alle 5 Sekunden.

## Eigene Entscheidungen (im Entwurf offen)
- Den Bericht einer Höhlen-Rallye schreibt der Server. Der Browser erfindet für Rallyes heute die Zahlen des Gegners, bei Höhlen entfällt das.
- Die feste Angabe „(70%) / (30%)“ im Rallye-Bericht und in der Truppwahl gilt nur für Dinos und Bosse. Bei Vulkan, Nest und Höhle bucht der Server anders, dort fällt sie weg.
- Das Schild im Kampf nennt neben der Restzeit auch, wer gerade drin sitzt.
- Kein Eintrag auf der kleinen Übersichtskarte.

## Review Focus
- Das Fenster zeichnet sich jede Sekunde neu: Ein Antippen der Knöpfe darf dabei nicht verloren gehen.
- Trupp unterwegs → in der Höhle → hinausgeworfen oder Kampf vorbei: Soldaten und Helden gelten in jedem Moment entweder als unterwegs oder als frei, nie beides, auch nach einer Rallye und nach dem Neuladen.
- Der Kampf endet, während die Truppwahl offen ist, oder die Höhlen werden abgeschaltet, während das Fenster offen ist.
- Name oder Kürzel mit HTML-Zeichen; sehr lange Namen auf 360 px.
- Geräteuhr falsch gestellt: Restzeit und Besetzungszeit stimmen trotzdem.

### Task 1: Kleine Ergänzungen am Server
**Files:** `src/shared/caveBattle.ts`, `src/shared/apiTypes.ts`, `src/server/pvpAttacks.ts` (`pvpOverview`), `src/server/caveAttacks.ts`, `src/server/caveReports.ts`; Tests `caveBattle`, `pvpAttacks`, `caveAttacks`, `caveRally`, `caveServer`.
**Produces:**
- `caveRefusal(who: { allianceId?: string | null; bonfire: number; held: number; own: boolean; previousOwners: readonly string[] }): { code: 'no_alliance' | 'bonfire' | 'cave_limit'; error: string } | null` (die drei Sätze aus `caveCheck`, dort benutzt).
- `PvpOwnAttackDTO.cave?: { caveId: string; back: boolean }` (`back` = `status === 'returning'`).
- `caveRallyMail(rally, uid, fight, caveName, atMs)`: jeder Mitkämpfer bekommt Kampfkraft der Rallye, Kampfkraft des Gegners und eigene Verluste. Verstärkung per Rallye, die nicht ganz passt: `caveRestMail` wie beim einzelnen Trupp.
- [ ] Tests zuerst: jede Ablehnung und keine; eigener Marsch hin und zurück; Rallye gewonnen, verloren, nachgefüllt mit Rest und ohne; ein Bericht je Mitkämpfer mit seinen eigenen Zahlen; alle Zeilen übersetzt.
- [ ] Umsetzen, grün, Commit.

**Stand 25.12.2026 (Pause wegen Nutzungslimit):** Fertig sind `caveRefusal`, das Kennzeichen am eigenen Marsch und aus Task 2 der Teil in `pvpMarches.ts`, mit Tests. Offen: `caveRallyMail` und die Restmeldung bei Verstärkung per Rallye. Im Spiel ist noch nichts zu sehen.

### Task 2: Höhlen-Stand im Browser
**Files:** `src/multiplayerBridge.ts`, `src/services/gameApiClient.ts` (`postCaveAttack`, `garrisons` in `getPvpOverview`), `src/hooks/useMultiplayer.ts`, `src/shared/pvpMarches.ts`, `src/game/worldHuntAndCombat.js`, `src/game/gameRuntime.js` (`refreshPvp`, `onWorldUpdate`); Tests `pvpMarches`, `rallyHeroDeploy`.
**Produces:** `mpWorld.caves: CavesDTO | null`, `state.caveGarrisons: Record<caveId, { heroIds, troops }>` (zählt als unterwegs), `PvpMarch.cave?: { caveId, back }`, `refreshPvpSoon()`.
- [ ] Tests zuerst: Ein Höhlen-Marsch kehrt nur um, wenn der Server es sagt, und bleibt bis dahin bestehen; Besatzung in der Höhle zählt bei Soldaten und Helden; fehlt der Eintrag, sind sie frei.
- [ ] Umsetzen, grün, Commit.

### Task 3: Anzeige-Regeln `src/game/caveView.ts` (Test `tests/caveView.test.ts`)
**Produces:** `caveStandings(cave, caves, nowMs)`, `caveSign(cave, caves, myAllianceId, nowMs) → { meta, tone: 'free' | 'own' | 'enemy', fight }`, `caveCard(...)` (alles, was das Fenster braucht: Titel, Unterzeile, Besetzer, Besatzung, eigener Trupp, Zeiten, Grenze, Knöpfe oder Grund).
- [ ] Tests zuerst: Zeit des Besetzers läuft weiter und stoppt am Ende; Reihenfolge; Wächter drin; eigene Höhle; Grenze 1 und 2; ohne Allianz; Signalfeuer 5; Kampf gerade vorbei; Besitzer mit und ohne nächsten Termin; niemand.
- [ ] Umsetzen, grün, Commit.

### Task 4: Schild und Antippen auf der Karte
**Files:** `src/game/caveMarkup.ts` (`caveSignHtml`), `src/game/gameRuntime.js` (`renderWorldMap`, Klick auf Schild und Höhle), `src/worldmap3d.ts` (Trefferfläche, `caves` in den Kartendaten), `src/styles/game.css`; Test `caveMarkup`.
- [ ] Umsetzen, im Browser bei 390 px ansehen (nah, weit, Nebel, Ansehen-Modus), Commit.

### Task 5: Fenster mit Angriff und Verstärkung
**Files:** `src/game/caveMarkup.ts` (`caveWindowHtml`, `caveActionsHtml`), `src/game/gameRuntime.js` (`openCaveSheet`, `renderCaveSheet`, `launchCaveAttack`), `src/game/gameRuntime.d.ts`, `src/components/GameShell.tsx`, `src/App.tsx`, `src/components/RallyTroopModal.tsx`.
**Consumes:** `caveCard`, `caveTarget`, `postCaveAttack`. **Produces:** `launchCaveAttack(caveId, heroIds, troops): Promise<{ ok, message? }>`, Hook `onRequestCaveAttack(target, own)`, `RallyTroopModal` mit eigenem Titel je Ziel und `onConfirmAttack`, das warten darf.
- [ ] Umsetzen: Feuerring-Frage, Ablehnung im Fenster, Marschkarte mit 🦴, Commit.

### Task 6: Allianz-Rallye
**Files:** `src/components/RallyTroopModal.tsx`, `src/components/RallyPanel.tsx`, `src/components/RallyBattleReportModal.tsx`, `src/hooks/useAllianceRallies.ts`, `src/App.tsx`, `src/game/gameRuntime.js` (`applyRallyReturn`).
- [ ] Ablehnung bei Start und Beitritt im Fenster, Höhlen-Bericht nur vom Server, Texte für „zu spät“, 🦴 in der Liste, richtige Marschzeit, Commit.

### Task 7: Eventkalender und Texte
**Files:** `src/shared/eventCalendar.ts`, `src/components/EventCalendarView.tsx`, `src/components/VolcanoStatusWidget.tsx`, `src/shared/uiTextCaves.ts`; Tests `eventCalendar`, `uiTexts`, `germanGuard`.
- [ ] „Höhlenkampf“ läuft / nächster mit Countdown, alle neuen Texte in 8 Sprachen, Commit.

### Task 8: Gegenprobe, Spieltest, Abschluss
- [ ] Absichtliche Fehler in Regeln, Anzeige und Ergänzungen am Server: Jeder muss einen Test umwerfen.
- [ ] Spieltest mit zwei Allianzen auf eigenem Testserver bei 390 px: Angriff, Sieg, Verstärkung, zweite Höhle abgelehnt, Rauswurf, Rallye, Kampfende, Besitzer, Neustart mit zwei Höhlen, Höhlen aus.
- [ ] `npm run lint`, `npm test`, `npm run build`, `docs/api.md`, Entwurf auf „Etappe 2 fertig“, letzte Selbstprüfung des ganzen Unterschieds, Commit. Kein Push.
