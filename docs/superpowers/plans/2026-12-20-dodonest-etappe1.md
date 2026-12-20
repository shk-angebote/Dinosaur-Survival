# Dodonest Etappe 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Allianzen können ein Dodonest im eigenen Allianzgebiet bauen und ausbauen (Server und Regeln, Etappe 1a). Angriff aufs Nest und Karten-/Menü-Oberfläche folgen in Etappe 1b.

**Architecture:** Das Nest ist ein einzelnes Bauwerk wie das zweite HQ (`alliance.nest`), gebaut über die vorhandene Baustelle (`ConstructionKind` bekommt `'nest'`). Es hat KEIN eigenes Gebietsfeld (erweitert das Gebiet nicht). Alle Regeln sind reine Funktionen in `src/shared/dodoNest.ts`; Server prüft alles selbst.

**Spec:** `docs/superpowers/specs/2026-12-20-dodonest-design.md`

## Global Constraints
- Nest nur im Allianzgebiet: Mittelpunkt liegt in einem Feld von Hauptstützpunkt, zweitem HQ oder aktivem Totem (`structureFields` + `activeTotems` + `isTileInsideField`).
- Eines je Allianz. Hauptstützpunkt oder zweites HQ muss stehen. Nur Rang mit `canBuildAllianceStructure` (R4/R5).
- Mindestabstand 3 Kacheln zu allen eigenen Bauwerken (`ALLIANCE_STRUCTURE_MIN_SPACING`). Stufen 1 bis 5.
- Alle Zahlen in `src/shared/dodoNest.ts` (HIER ANPASSEN). Neue deutsche Server-Texte brauchen Übersetzungen in `src/shared/uiTextServer.ts` (Wächtertest `germanGuard`).
- Neue Endpunkte: Anmeldung per Token, Anfragelimit wie die Nachbar-Endpunkte.

## Review Focus
- Zweites Nest bauen oder Nest bauen, während eine andere Baustelle läuft: abgelehnt (409).
- Nest an Totem, das inaktiv ist (keine Verbindung zum HQ): abgelehnt.
- Nest-Mittelpunkt knapp außerhalb des Feldes: abgelehnt; genau am Rand: erlaubt.
- Ausbau über Stufe 5 oder ohne genug Lager: abgelehnt, Lager unverändert.
- Alte Weltdateien ohne `nest` laden weiter.

### Task 1: Regeln `src/shared/dodoNest.ts` (Test `tests/dodoNest.test.ts`)
**Interfaces — Produces:**
`DODO_NEST_MAX_LEVEL = 5`, `DODO_NEST_BUILD_COST: Record<ResourceKey, number>`, `dodoNestUpgradeCost(level: number): Record<ResourceKey, number> | null` (Kosten von `level` auf `level+1`, `null` ab Maximum), `checkDodoNestPlacement(a: {hq?, hq2?, totems?, nest?, construction?}, tileX, tileY): { ok: true } | { ok: false; code: string; error: string }`.
- [ ] Test zuerst: ok in HQ-Feld; `no_hq` ohne HQ; `construction_busy`; `already_built`; `outside_territory` knapp außerhalb (Feldrand +1) und ok genau am Rand; inaktives Totem zählt nicht; `too_close` unter 3 Kacheln zu HQ/Totem; `upgradeCost(5) === null`, `upgradeCost(1)` steigt mit Stufe.
- [ ] Test laufen lassen, Fehlschlag prüfen. Implementieren (Prüfreihenfolge wie oben), Test grün.

### Task 2: Typen, Baustelle, Speicherung
**Files:** `src/shared/apiTypes.ts` (`AllianceNestDTO` = HQ-Felder + `level: number`, `nest?: AllianceNestDTO | null` in `AllianceDTO`), `src/shared/allianceConstruction.ts` (`'nest'` in `ConstructionKind`, `CONSTRUCTION_WORK.nest = 21_600_000`), `src/server/worldStore.ts` (Normalisierung `normNest` mit `level` 1–5, in beiden Rückgabeobjekten).
- [ ] Test: `tests/allianceConstruction.test.ts` um `nest` ergänzen (Bauaufwand, Fertigstellung). `npm run lint` zeigt jede Stelle, die `Record<ConstructionKind,…>` braucht; anpassen.
- [ ] Test: Alliance ohne `nest` und mit kaputtem `nest` normalisiert ohne Fehler (neuer Test in `tests/dodoNest.test.ts`, benutzt `normNest`, falls exportierbar, sonst über `worldStore.upsertAlliance`).

### Task 3: Server-Endpunkte (`server.ts`)
- [ ] `POST /api/v1/alliances/nest/build` ({tileX, tileY}): Aufbau wie `totem/build` (Rang, Baustelle frei, Koordinaten, `checkDodoNestPlacement`, Zone `checkAllianceField(…,'totem')`, Terrain frei, Lagerkosten abbuchen, `startConstructionSite(alliance,'nest',…)`). `COST_OF.nest = DODO_NEST_BUILD_COST`.
- [ ] `finishConstruction`: Zweig für `kind === 'nest'` (setzt `alliance.nest` mit `level: 1`, Besatzung wie HQ, Aktivitätseintrag und Allianz-Chat-Hinweis, `publishAllianceUpdate`, Allianz-EP wie bei anderen Bauwerken).
- [ ] `POST /api/v1/alliances/nest/upgrade`: Rang, Nest steht, `dodoNestUpgradeCost`, Lager prüfen und abbuchen, `level + 1`, Aktivität.
- [ ] Nur-Server-Test in `tests/dodoNest.test.ts` für Kosten-Abbuchung ist nicht möglich ohne Serverstart: stattdessen reine Funktion `applyNestUpgrade(alliance)` in `dodoNest.ts` (prüft + bucht + hebt Stufe) mit Test (genug/zu wenig Lager, Maximum, Lager unverändert bei Ablehnung); der Endpunkt ruft sie auf.
- [ ] Übersetzungen der neuen Texte in `src/shared/uiTextServer.ts`, `npm test` und `npm run lint` grün.

### Task 4: Abschluss
- [ ] `docs/api.md` (zwei Endpunkte, Feld `nest`), Commit. Lokal prüfen: Server neu starten, Test per Skript-Aufruf der Endpunkte.
- Etappe 1b (nächste Freigabe): Angriff und Besatzung des Nests (`structureSiege`, `structureAttacks`), Platzieren und Anzeige auf der Karte und im Allianzmenü (`gameRuntime.js`, `AllianceOverviewTab.tsx`).
