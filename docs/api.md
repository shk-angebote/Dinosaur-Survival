# Dinosaur Survival — Spielserver-API Dokumentation (v1)

Diese dokumentierte HTTP- & WebSocket-API wird gemeinsam vom **Web-Client (React + TypeScript + Three.js)** und von den späteren Android-, iOS- und Steam-Clients (Verpackungen desselben Web-Clients) genutzt.

- **Basis-URL (Entwicklung / Cloud Run):** `https://<host>` (lokal `http://localhost:3000`)
- **Echtzeit-WebSocket:** `wss://<host>/ws`
- **Authentifizierung:** `Authorization: Bearer <token>`
  - **Google/Firebase-Konto:** Reguläres Firebase Auth ID-Token (`user.getIdToken()` im Web-SDK). Der Server prüft die RS256-Signatur kryptographisch gegen Googles öffentliche Zertifikate (ohne IAM-Abhängigkeit).
  - **Gast-Modus:** Signiertes HMAC-SHA256-Gasttoken über `POST /api/v1/auth/guest` (wird im Client nur im Arbeitsspeicher gehalten).

---

## 1. Gesundheit & Server-Uhr

### `POST /api/v1/economy/sync` (M2b, Server führt die Rohstoffe)

Authentifiziert (Bearer-Token, der Spieler kommt nur aus dem Token). Der Browser meldet seinen Stand und angemeldete Gutschriften, der Server antwortet mit dem maßgeblichen Bestand.

```json
{
  "state": { "resources": {"meat":0,"wood":0,"stone":0,"fur":0}, "ember": 80, "morale": 100,
             "pop": {"total":5,"growthProgress":0,"injured":0,"injuryHealsAt":0},
             "buildings": {"hunter":{"level":2,"workers":2}}, "economyInputs": {} },
  "claims": [ { "id": "k1", "reason": "crate", "amounts": { "wood": 5000 } } ]
}
```

Ablauf auf dem Server: Produktion seit dem letzten Abgleich nachrechnen, Gutschriften prüfen (Grund-Code, Obergrenze pro Rohstoff und Stunde, jede Kennung nur einmal), gemeldeten Bestand vergleichen (weniger = Ausgabe, der Server folgt; mehr = Überschuss, abgelehnt). Grund-Codes: `crate`, `hunt_loot`, `expedition_loot`, `world_loot`, `gift_code`, `trade`, `daily_reward`, `refund`, `other` (alles Unbekannte zählt als `other`).

**Stand 13.12.2026: Gutschriften sind geschlossen.** Der Spielserver lehnt jede vom Browser gemeldete Gutschrift ab (`claimsClosed`), auch für Gegenstände und Saphire. Alle Belohnungen bucht der Server selbst (Befehle, Vulkan-Angriff, Rallye, Handel). Die unten beschriebenen Grund-Codes und Obergrenzen wirken nur noch ohne diese Sperre (Tests).

Antwort:

```json
{ "ok": true, "authoritative": true, "mode": "online", "serverTimeMs": 1795730000000,
  "resources": {"meat":0,"wood":0,"stone":0,"fur":0},
  "corrections": {"meat":0,"wood":0,"stone":0,"fur":0},
  "acknowledgedClaimIds": ["k1"],
  "claimResults": [ { "id": "k1", "status": "approved" } ] }
```

`corrections` ist der maßgebliche Bestand minus der gemeldete. Der Browser addiert nur diese Korrektur. Seit M3a Etappe 2a übernimmt der Server beim ersten Abgleich die Bauschleifen und Saphire des Browsers (Felder `activeBuild`, `activeBuild2`, `secondBuildQueueUnlockedUntil`, `isSecondBuildQueuePermanent`, `sapphires`). Danach führt er Gebäudestufen und Bauschleifen selbst und liefert `build`, `buildingLevels`, `completed` und `sapphires` zurück; vom Browser gemeldete Stufen werden ignoriert, die Arbeiterzahl nicht. Die Saphire sind bis M3b/M3c noch vom Browser gemeldet. Mit `ECONOMY_AUTHORITY=false` am Server protokolliert er nur und überschreibt nichts (`authoritative: false`, Korrekturen 0). `GET /api/v1/economy/state` liefert den Rohstoffbestand aus dem Wirtschaftsbuch, sobald es existiert.

**Pausen (Hintergrund, gesperrtes Handy, geschlossenes Spiel):** Browser und Server rechnen verpasste Zeit mit derselben Funktion nach (`advanceEconomy` in `src/shared/economyCatchUp.ts`): bis 120 Sekunden Sekunde für Sekunde, darüber in einem Schritt mit gleichbleibenden Raten, höchstens 7 Tage. Ausbauten und Forschungen, die in der Pause fertig wurden, zählen ab ihrem Ende. Der Browser ruft `catchUpMissedTime` (`gameRuntime.js`) im Spielschritt, beim Öffnen und **vor jeder Meldung** auf, sobald mehr als 5 Sekunden fehlen. Ohne das meldet er zu wenig, und der Server bucht den Unterschied als Ausgabe. Neue Meldungen mit Rohstoffen müssen deshalb erst nachrechnen und direkt vor dem Senden entstehen. Tests: `tests/economyCatchUp.test.ts`.

### Wirtschafts-Schattenrechnung (intern)

Bei jedem `POST /api/v1/player/save` vergleicht der Server die gemeldeten Ressourcen, Glut und Bevölkerung mit einer Vorausrechnung nach Serverzeit (gemeinsame Regeln aus `src/shared`) und protokolliert Auffälligkeiten in `data/economy-shadow.log`. Er verändert und lehnt nichts ab. Der Browser legt dafür im Spielstand ein Feld `economyInputs` ab (Forschung, Heldenboni, VIP, Vulkan, Feuermodus). Diese Werte sind vorläufig nicht gegen Manipulation geschützt.

### `GET /api/v1/time`

Liefert nur die Serverzeit. Der Client gleicht damit seine Spieluhr (`gameNow()`) ab, damit das Umstellen der Geräteuhr keinen Vorteil bringt.

```json
{ "ok": true, "serverTimeMs": 1795730000000 }
```

### `GET /api/v1/health`
Liefert Serverstatus, Serverzeit (`serverTimeMs`), Online-Spielerzahl und Speicherstatus.

## 2. Zentrale Spielkonfiguration (Single Source of Truth)

### `GET /api/v1/config`
Liefert verbindliche Konstanten für alle Clients:
- `maxLevel` (`25`), `marchQueueUnlockLevels` (`[1, 4, 9, 15, 21]`), `worldGrid` (`48 × 27`), Gebäude-Regeln (Grundkosten und Bauzeit-Faktoren, abgeleitet aus `src/shared/buildingRules.ts`) und die 8 Dinosaurier-Arten inkl. Beute-Tabellen.

## 3. Gast-Sitzung & Konto-Migration

### `POST /api/v1/auth/guest`
Erzeugt oder erneuert eine kryptographisch signierte Gast-Sitzung.
```json
{ "existingGuestUid": "guest_optional", "recoveryKey": "optional, nur zusammen mit existingGuestUid" }
```
Ohne gültigen `recoveryKey` vergibt der Server **immer eine neue Kennung**. Eine bestehende Kennung wird nur mit dem Schlüssel erneuert, den der Server beim ersten Gastzugang ausgegeben hat. Der Schlüssel gehört nur ins eigene Gerät.

Antwort:
```json
{ "ok": true, "uid": "guest_...", "token": "guest.<payload>.<sig>", "expiresAtMs": 1798322000000, "recoveryKey": "...", "isNewIdentity": false, "serverTimeMs": 1795730000000 }
```

### `POST /api/v1/world/migrate-guest` *(Bearer: Firebase ID-Token erforderlich)*
Überführt eine bisherige Gast-Siedlung und einen Gast-Spielstand atomar auf die verifizierte Firebase-UID und entfernt den alten Gast-Eintrag live von der Weltkarte.
```json
{ "guestToken": "guest.<payload>.<sig>" }
```

## 4. Dauerhafter Spielstand (Server & Cloud Firestore)

### Zurückgesetztes Dorf (`village_reset`)
Hat die Verwaltung ein Dorf zurückgesetzt, antwortet der Server auf jede angemeldete Anfrage dieses Dorfs mit `409 { code: 'village_reset', mark, started }`, bis das Gerät die Kennung `mark` im Kopf `X-Village-Reset` mitschickt (mehrere mit Komma, höchstens 10). `started: true` heißt: Das neue Dorf gibt es schon, das Gerät holt es, statt neu anzufangen. Ausgenommen sind `/world/migrate-guest`, `/client/report` und `/characters`. Regeln in `src/shared/villageReset.ts` und `src/server/villageReset.ts`.

Wird die ganze Welt zurückgesetzt (`POST /panel/v1/world/reset`, nur intern), bekommt jeder Spieler mit Dorf dieselbe neue Kennung. Dasselbe gilt, wenn eine Sicherung zurückgeholt wird (zusätzlich `backup` mit dem Dateinamen aus `GET /panel/v1/world/backups`). Bis zum Neustart antwortet der Server mit `503 { code: 'restarting' }`. `worldStartedAt` in `GET /api/v1/world/state` und in `world:init` ist der Beginn der Welt: Ändert er sich, lädt eine offene Seite neu.

### `GET /api/v1/player/save` *(Bearer erforderlich)*
Lädt den dauerhaft auf dem Server gespeicherten Spielstand für die verifizierte UID.

### `POST /api/v1/player/save` *(Bearer erforderlich)*
Speichert den aktuellen Spielstand dauerhaft unter der verifizierten UID (ergänzend zur Cloud-Firestore-Sicherung unter `users/{uid}/private/save`).
```json
{ "schemaVersion": 1, "tribeName": "Glutstamm", "state": { "...": "..." } }
```

## 5. Autoritative Spiellogik

### `POST /api/v1/economy/command` (M3a Etappe 1, noch nicht vom Browser benutzt)

Server-Befehle für Bauen. Der Spieler kommt nur aus dem Token. Voraussetzung: Das Wirtschaftsbuch existiert (erst `economy/sync`), sonst 409 `no_ledger`. Mit `ECONOMY_AUTHORITY=false` antwortet der Endpunkt mit 409 `disabled`.

Befehle: `build_start`, `build_finish_free`, `build_speedup_item` (mit `itemId`, der Server prüft Sekunden und Ziel des Beschleunigers, aber noch nicht, ob du ihn besitzt: das Inventar kommt mit M3b), `build_speedup_sapphires` (Kosten 1 Saphir pro 30 s Restzeit), `build_unlock_second_queue` (1500 Saphire, 72 h), `build_activate_permanent_queue`.

Anfrage: `{ "type": "...", "buildingId"?: "quarry", "itemId"?: "speedup5m", "vipBuildSpeedPct"?: 0, "freeFinishSec"?: 0 }` (die letzten beiden Werte sind bis M3c noch vom Browser gemeldet und werden begrenzt).

Antwort: bei Erfolg 200, bei Ablehnung 422 mit `code` (`invalid_building`, `already_building`, `no_slot`, `max_level`, `requirements`, `cost`, `no_job`, `too_long`). In beiden Fällen: `resources`, `build` (Schleifen), `buildings` (Stufen), `sapphires`, `completed` (inzwischen fertige Ausbauten mit Belohnung), `serverTimeMs`. Fertige Ausbauten schließt der Server nach Serverzeit ab, auch nach Offline-Zeit.

Kennungen, die jedes JavaScript-Objekt von Haus aus kennt (`constructor`, `__proto__`, `toString` …), lehnt der Server bei allen Befehlen mit `invalid_id` ab, auch in Listen und als Schlüssel (Sicherheitsfund vom 24.12.2026, `tests/commandIds.test.ts`). Neue Schnittstellen, die mit einer Angabe aus der Anfrage in einer Tabelle nachschlagen, prüfen vorher mit `Object.hasOwn`.

### `POST /api/v1/economy/validate-build`
Prüft Gebäudestufe, Kosten, Signalfeuer-Abhängigkeiten und berechnet autoritative Bauzeit & Endzeitstempel.

### `POST /api/v1/combat/dino-hunt`
Berechnet Dino-Jagdkämpfe serverseitig inkl. Helden-Konterbonus, Runden-Kampflog, Verlusten, Beute und nächstem Dino-Level.

### `POST /api/v1/combat/exploration`
Erkundung (Stufen-Kampagne): Berechnet den Kampf gegen den Gegner einer Stufe. Gegner, Name und Gegnerstärke bestimmt der Server aus der Stufe (`src/shared/explorationConfig.ts`), nie der Client. Es gibt keine Truppenverluste; die Erstbelohnung einer Stufe schreibt der Client bei einem Sieg gut (deterministisch aus derselben Konfiguration).
```json
{ "stage": 12, "squadPower": 5400, "heroes": [ { "id": "torv", "name": "Torv", "shortName": "Torv", "role": "Nahkampf", "rarity": "rare", "color": "#f59e0b", "level": 3, "skillName": "Hieb" } ] }
```
`stage` muss zwischen 1 und 120 liegen (sonst `400`). Antwort: `victory`, `enemyName`, `enemyPower`, `squadPower`, `counterMatched`, `squadHpMax`, `dinoHpMax` und der Runden-Kampflog `rounds` (Format wie bei der Dino-Jagd).

## 6. Gemeinsame Multiplayer-Weltkarte & Welt-Chat

### `GET /api/v1/world/state`
Liefert alle aktiven Spielerdörfer (`settlements`), laufende Märsche (`marches`), aktuelle Welt-Chat-Nachrichten (`chat`) und Online-Zahl (`onlinePlayers`).

### `POST /api/v1/world/settlement` *(Bearer erforderlich)*
Registriert oder teleportiert das eigene 2×2-Dorf atomar auf dem 48×27-Raster. Gibt `409 Conflict` zurück, wenn eine der 4 Kacheln durch Hindernisse oder einen anderen Stamm belegt ist. Die Antwort enthält dieselbe Siedlung wie die Meldung `world:settlement` an alle, mit `shieldUntil` (Ende des Feuerrings, `0` = keiner aktiv).

### `POST /api/v1/world/march` *(Bearer erforderlich)*
Meldet einen aktiven Sammel- oder Jagdmarsch (`status: "active"`) oder schließt ihn ab (`status: "completed"`).

### `GET /api/v1/chat` & `POST /api/v1/chat` *(POST erfordert Bearer)*
Liest die letzten 60 Welt-Chat-Nachrichten oder sendet eine neue Nachricht (max. 240 Zeichen) an alle verbundenen Spieler.

## 7. WebSocket-Ereignisse (`/ws`)
Alle Ereignisse folgen `{ "type": string, "payload": object }`:
- `world:init` — Vollständiger Start-Snapshot
- `world:settlement` — Neue oder verschobene Spielersiedlung
- `world:settlement_removed` — Entfernte Gast-Siedlung nach Konto-Migration
- `world:march` — Neuer oder abgeschlossener Marsch
- `world:fire_rain` — Ein neuer Glutregen hat begonnen (Zeiten und alle Brocken)
- `world:fire_chunk` — Ein Glutbrocken wurde vergeben, oder sein Trupp kommt dank Tempo-Item früher an
- `world:caves` — Neuer Stand der Dino-Höhlen: Beginn und Ende des Kampfs, Besatzungen, Besetzungszeiten, Besitzer
- `chat:message` — Neue Welt-Chat-Nachricht
- `world:presence` — Aktualisierte Online-Spielerzahl

## Browser-Anbindung der Bau-Befehle (M3a Etappe 2b)

- Ist der Server erreichbar und die Server-Autorität aktiv (`ECONOMY_AUTHORITY` nicht `false`), schickt der Browser Ausbau, kostenloses Fertigstellen, Beschleuniger, Saphir-Abschluss und die 2. Bauschleife als Befehle an `POST /api/v1/economy/command`. Gebäudestufen, Bauschleifen und Abschluss-Belohnungen übernimmt der Browser aus der Antwort.
- Ist der Server nicht erreichbar, zeigt das Spiel einen Sperrbildschirm („Erneut versuchen“). Mit dem Build-Schalter `VITE_ALLOW_OFFLINE=true` bleibt Offline-Spiel möglich (nur Entwicklung).

## Rucksack im Wirtschaftsbuch (M3b Etappe 1, nur Server)

- `POST /api/v1/economy/sync`: `state.inventory` (Kennung -> Anzahl) wird gemeldet, Claims dürfen zusätzlich `items` enthalten. Der erste Bericht wird einmalig übernommen. Danach gilt: weniger gemeldet = Ausgabe, mehr ohne Gutschrift = abgelehnt, Gutschriften nur mit Grund-Code und Stundenlimit pro Gegenstand (`ITEM_CLAIM_LIMITS_PER_HOUR`). Antwort: `inventory` (maßgeblich) und `inventoryCorrections` (Differenz zum Bericht, ohne Bau-Belohnungen).
- Bau-Belohnungen (Knochen, Goldener Knochen, Beschleuniger) schreibt der Server selbst in den Rucksack. `build_speedup_item` verlangt den Gegenstand im Server-Rucksack (`no_item`).
- Der Browser sendet den Rucksack noch nicht (kommt mit Etappe 3). Bis dahin ändert sich im Spiel nichts.

## Rucksack im Browser, Kisten als Befehl (M3b Etappe 2 und 3)

- Der Browser meldet `state.inventory` bei jedem Abgleich. Jede Gutschrift eines Gegenstands (`addInventoryItem(id, anzahl, grund)`) wird als Claim mit `items` vorgemerkt (Grund-Codes wie bei Ressourcen, zusätzlich `research_reward`). Gegenstände, die der Server selbst gutgeschrieben hat (Bau-Belohnungen), werden mit `false` ohne Claim angelegt.
- Rucksack-Korrektur (`inventoryCorrections`) wird als Differenz angewendet, nie als Gesamtwert.
- Neuer Befehl `open_crate` (`itemId`, `count`): Der Server zieht die Kisten aus dem Server-Rucksack ab und schreibt die Rohstoffe gut (`crateGain`, `crateCount`). Fehlercodes: `invalid_item`, `no_inventory`, `no_item`. Kisten-Tabelle: `CRATE_DEFS` in `economyCommands.ts` (muss mit `INVENTORY_ITEMS` in `gameRuntime.js` übereinstimmen).

## Saphire im Wirtschaftsbuch (M3c Etappe 1)

- Claims dürfen `sapphires` enthalten (Limits pro Grund-Code und Stunde: `SAPPHIRE_CLAIM_LIMITS_PER_HOUR`). Der Browser meldet `state.sapphires`: weniger = Ausgabe, mehr ohne Gutschrift = abgelehnt. Antwort: `sapphireCorrection` (Serverwert minus gemeldeter Wert, nie positiv, ohne Bau-Belohnungen). Der Browser wendet nur die Differenz an.
- Bau-Belohnungen (Saphire) schreibt der Server selbst gut (`addSapphires(n, false)` im Browser, kein Claim). Browser-Gründe: `daily_reward`, `mailbox`, `research_reward`.
- Noch offen für M3c: VIP-Punkte und Tagesbelohnung als Server-Befehle, Saphir-Ausgaben außerhalb des Bauens (Forschung, Ausbildung, Heilung) als Befehle (kommt mit M4).

## Umbenennen (`rename`, seit 0.38.4)

- Befehl `rename` mit `tribeName` und `payment` (`token` = 1 Namens-Token, `sapphires` = 500 Saphire, `free` = nur solange das Dorf noch den zugeteilten Namen trägt). Regeln in `src/shared/renameRules.ts`. Antwort: `settlement` mit dem neuen Namen. Fehlercodes u. a. `not_free`, `no_item`, `sapphires`.
- `POST /world/settlement` und `POST /player/save` ändern den Namen eines bestehenden Dorfs nicht mehr. Ein mitgeschickter Name zählt nur beim Anlegen.

## VIP-Konto und Login-Belohnung (M3c Etappe 2)

- Neue Befehle: `vip_use_token` (`itemId`, `count`), `vip_buy_points` (`points`: Paket 100/500/2500 oder Rest bis zur nächsten Stufe, Preis legt der Server fest), `vip_claim_daily`, `claim_daily_login`. Fehlercodes u. a. `already_claimed`, `no_vip`, `no_daily`, `invalid_points`.
- Das Ledger hat `vip { points, dailyClaimDay }` und `daily { lastClaimDay, streak, total }`. Erster Bericht wird einmalig übernommen, danach kann der Browser sie nicht mehr erhöhen. Der Produktionsbonus der Wirtschaft (`inputs.vipResProdPct`) und Bauzeit-Bonus/Gratis-Fertig-Zeit kommen aus den Server-Punkten.
- Tageswechsel: **UTC** (`dayKeyUtc` in `src/shared/vipRules.ts`). Tabellen (VIP-Stufen, Tagesbelohnungen) stehen in `src/shared/vipRules.ts`; `tests/vipRules.test.ts` vergleicht sie mit `gameRuntime.js`.

## Forschung im Wirtschaftsbuch (M4a)

- Regeln (Kosten, Dauer, Voraussetzungen, Belohnung) stehen einmal in `src/shared/researchRules.ts`; `gameRuntime.js` übernimmt die Zahlen von dort.
- Ledger: `research { active { techId, startedAt, endsAt } | null, completed[] }`. Erster Bericht (`completedTechs`, `activeResearch`) wird einmalig übernommen, danach kann der Browser nichts mehr setzen. `inputs.completedTechs` (Produktion) kommt vom Server.
- Befehle: `research_start` (`techId`, optional `heroResearchPct`, serverseitig auf 0,5 begrenzt), `research_finish_free`, `research_speedup_item` (`itemId`), `research_speedup_sapphires`. Fehlercodes: `invalid_tech`, `busy`, `requirements`, `cost`, `no_job`, `too_long`, `invalid_item`, `wrong_item`, `no_item`, `sapphires`, `no_research`.
- Antworten (`/economy/sync` und `/economy/command`) enthalten `research` und, einmalig, `completedResearch` mit den Belohnungen (+1 Knochen, +120 Heldenerfahrung, +5 Saphire); der Browser bucht sie ohne Claim.
- Noch Browser-Eingabe: Schamanen (Arbeiter) und Helden-Bonus.

## Truppen im Wirtschaftsbuch (M4b)

- Regeln (Kosten, Dauer, Mengen, Stufenfaktoren) stehen einmal in `src/shared/troopRules.ts`; `gameRuntime.js` ruft dieselben Funktionen auf.
- Ledger: `troops { tiers, away, jobs }`. `tiers` = Truppen im Dorf je Typ (`slinger`, `clubman`, `dinorider`) und Stufe 1–8, `jobs` = ein Auftrag je Kaserne (Ausbildung oder Aufwertung, Serverzeit), `away` = alles, was das Dorf verlassen hat (Rally, Verwundete, Gefallene) und zurückkehren darf.
- Bericht des Browsers: `troopTiers`, `activeTrainings`. Erster Bericht wird einmalig übernommen. Danach: weniger gemeldet = Verlust/Abmarsch (Server folgt, Differenz nach `away`); mehr gemeldet = nur im Rahmen von `away` (Rückkehr, Heilung, Wiederbelebung) und wird der ursprünglichen Stufe zugeordnet; der Rest wird als `troopCorrections` (Differenz je Stufe) abgelehnt. Neue Truppen entstehen nur aus abgeschlossenen Server-Aufträgen (`completedTraining`, einmalig).
- Befehle: `troop_train` (`troopType`, `count`, Menge wird auf das Maximum der Kaserne gekürzt, Antwort `trainedCount`), `troop_upgrade` (`troopType`, `fromTier`, `count`), `troop_speedup_item`, `troop_speedup_sapphires`. Fehlercodes: `invalid_troop`, `no_barracks`, `busy`, `invalid_count`, `no_upgrade`, `invalid_tier`, `no_troops_in_tier`, `troops_away`, `cost`, `no_job`, `invalid_item`, `wrong_item`, `no_item`, `sapphires`, `no_troops`.
- Grenze: Verlorene Truppen dürfen im Rahmen von `away` zurückkehren. Heilung und Wiederbelebung laufen noch im Browser (M4c).

## Heilung und Wiederbelebung (M4c)

- Regeln (Betten-Kapazität, Heilkosten und -dauer, Totem-Leistung) stehen einmal in `src/shared/healRules.ts`.
- Ledger `troops.heal` (ein Auftrag, Serverzeit) mit den Truppen und ihren Herkunftsstufen; `troops.away` ist der Vorrat, aus dem Heilung und Wiederbelebung schöpfen dürfen (alles, was das Dorf verloren hat). Beim ersten Abgleich nach M4c schickt der Browser `awaySeed` (Verwundete + Gefallene + in Rally); der Server übernimmt davon einmalig den noch nicht gedeckten Teil (`awaySeeded`).
- Befehle: `troop_heal_start` (`injured` je Typ, wird auf `away` gekürzt), `troop_heal_finish_free`, `troop_heal_speedup_item`, `troop_heal_speedup_sapphires`, `speedup_all` (alle nötigen Beschleuniger auf einmal, gilt für `speedupKind` build|research|train|heal mit `buildingId` bzw. `troopType`; der Server wählt aus seinem Rucksack, erst die passenden, allgemeine nur mit `allowGeneral: true`; Antwort `speedupsUsed` und `speedupRefunds`; Regel in `src/shared/speedupPlan.ts`), `troop_revive` (`revive` je Typ; Totems = aufgerundet Summe / (5 + 3 × Friedhofsstufe), vom Server aus dem Rucksack abgezogen). Fehlercodes u. a. `no_infirmary`, `no_wounded`, `busy`, `no_graveyard`, `none_revived`, `no_totems`.
- Eine laufende Heilung lässt sich nur mit Beschleunigern oder Saphiren verkürzen. Die Kräutermedizin (Fleisch, Fell, Knochen) ist seit 0.32.0 entfernt.
- Fertige Heilung kommt einmalig als `completedHealing`, die Truppen kehren in ihre Herkunftsstufe zurück.
- Grenze: Wie viele Truppen verwundet oder gefallen sind, bestimmt weiter der Browser (Kämpfe: Aufgabe 10). Der Server begrenzt nur auf das, was das Dorf tatsächlich verloren hat.

## Geschenkcodes und Spieler-Handel (M5 Etappe 1)

- **Geschenkcodes:** Befehl `gift_redeem` (`code`, wird getrimmt und in Großbuchstaben umgewandelt). Der Server hält den Katalog (`GIFT_CODE_CATALOG` aus `src/shared/giftCodeStore.ts`), schreibt Ressourcen, Saphire und Gegenstände sofort dem Wirtschaftsbuch gut und merkt den Code im Ledger (`giftCodes`, jeder Code einmal pro Konto). Antwort enthält `gift` (Titel, Text, Belohnungen) für den Beleg im Postfach. Fehlercodes: `empty_code`, `invalid_code`, `already_redeemed`.
- Der Test-Code `ADMINTEST2026` gilt nur, wenn `NODE_ENV` nicht `production` ist **oder** `ENABLE_ADMIN_GIFT_CODES=true` gesetzt wurde. Der Server setzt dieses Flag selbst, der Browser kann es nicht beeinflussen.
- **Claim-Limits gesenkt:** `gift_code` = 0 (Geschenkcodes laufen nicht mehr über Claims), `mailbox` höchstens 500 Ressourcen, 10 Gegenstände, 0 Saphire pro Stunde. Gefälschte lokale Briefe bringen damit fast nichts. Die Demo-Belohnung im Postfach bleibt im Rahmen.
- **Spieler-Handel:** Bestätigen beide Seiten (`POST /api/v1/world/trade/respond`), bucht der Server beide Bücher um (`src/server/economyTrade.ts`): die abgegebene Ware wird sofort abgezogen (Browser sieht es als Korrektur), die erhaltene Ware liegt als `pendingCredits` bereit und kommt mit der nächsten Antwort einmalig als `tradeCredits`. Hat eine Seite nicht genug oder ist ein Partner noch nicht abgeglichen, wird der Tausch abgebrochen (HTTP 409). `WorldTradeDTO.settledByServer` zeigt, dass der Browser nicht selbst buchen darf. Der Direkt-Handel mit Nachbarn (`tradeResourcesWithNeighbor`) ist im Server-Modus abgeschaltet. **Zwischen den zwei Charakteren eines Kontos gibt es keinen Handel** (HTTP 409, `own_character`): nicht beim Tausch, nicht im Handelsforum der Allianz und nicht am Handelsposten (`isSameAccount` in `src/shared/characterRules.ts`).
- Grenze: Der Handel läuft nur, wenn beide Spieler im Server-Modus sind. Mit zwei Browsern noch nicht im Spiel getestet (nur Unit-Tests).

## Expeditionen (M5 Etappe 2a)

- Regeln (Ziele, Dauer, Beute-Spannen, Risiko, Zusatzbeute) stehen einmal in `src/shared/expeditionRules.ts`; `gameRuntime.js` übernimmt die Zahlen von dort. Server-Logik in `src/server/economyExpeditions.ts`.
- Ledger `expeditions { active[] }` (je Expedition: Ziel, Späher, Start/Ende in Serverzeit, `completed`, vom Server gewürfelte `loot`, `injured`, `items`, `heroXp`, `speciesId`). Erster Bericht (`activeExpeditions`) wird einmalig übernommen, Beute dabei auf die Spanne des Ziels gekürzt; danach kann der Browser nichts mehr setzen.
- Befehle: `expedition_start` (`targetId`; optional `heroMarchPct`, `volcanoMarchPct`, beide serverseitig auf 0,5 begrenzt; VIP-Bonus aus dem Server-Konto, Späher-Arbeiter und Netze aus dem Buch) und `expedition_collect` (`expeditionId`, schreibt Beute und Gegenstände gut, Antwort `expeditionCollected`). Fehlercodes: `invalid_target`, `requirements`, `busy`, `no_scouts`, `no_expedition`, `not_ready`, `no_expeditions`.
- Fällige Expeditionen schließt der Server bei jedem Abgleich/Befehl nach Serverzeit ab (auch offline) und würfelt dann die Beute. Antworten enthalten `expeditions`; der Browser spiegelt sie.
- Grenze: Die Prüfung „freie Bewohner“ kennt serverseitig keine Weltkarten-Sammeltrupps (die liegen noch im Browser); der Browser prüft sie weiter selbst. Verletzte Späher (`injured`) trägt weiter der Browser in seinen Bewohnerstand ein. Die Stundengrenzen für `expedition_loot` bleiben für die Erkundungs-Kampagne (Teil 2b) bestehen.

## Erkundungs-Kampagne (M5 Etappe 2b)

- **Seit 0.33.0 kämpfen nur Helden.** Gegnerkurve in `getExplorationEnemyPower`, Siegchance in `explorationWinChance` (unter 72 % der Gegnerstärke keine Chance). `EXPLORATION_SEASON` ist der Durchgang: Ein Stand mit älterem oder fehlendem `season` beginnt beim Laden wieder bei Stufe 1, die offene Idle-Beute kommt einmalig als Geschenk mit Brief (`explorationRestartGift`). Wer die Zahl erhöht, setzt die Erkundung aller Spieler zurück.
- Ledger `exploration { season, highestCleared, idleSince, battles, wins }`. Erster Bericht wird einmalig übernommen (Stufe auf 0–200 begrenzt, Zeitstempel in der Zukunft auf „jetzt"); danach kann der Browser nichts mehr setzen. Server-Logik in `src/server/economyExploration.ts`, Regeln und Kampf in `explorationConfig.ts` / `gameEngine.ts` (`resolveExplorationBattle`).
- Befehle: `exploration_fight` (`squadPower`, `heroes`; die Stufe bestimmt der Server = `highestCleared + 1`; Sieg schaltet frei und schreibt die Erstbelohnung dem Buch gut; Antwort `explorationResult`, `explorationRewards`, `exploration`) und `exploration_claim_idle` (Idle-Beute nach Serverzeit, höchstens 12 Stunden, danach `idleSince = jetzt`). Fehlercodes: `no_exploration`, `no_squad`, `max_stage`, `no_loot`.
- Der Browser bucht die Belohnung ohne Claim. Die alte zustandslose Schnittstelle `/api/v1/combat/exploration` bleibt bestehen (Server-Modus nutzt sie nicht mehr).
- Ein mitgeschicktes `squadPower` wird ignoriert, die Kraft rechnet der Server aus dem Buch. Der gewählte Begleiter zählt mit wie bei der Jagd.

## Heldenhöhle (M5 Teil 3a)

- Regeln (Cooldown des Gratis-Knochens, Ziehungs-Wahrscheinlichkeiten für Normal/Gold, Beute-Tabelle, Heldenpools nach Seltenheit) stehen einmal in `src/shared/heroCaveRules.ts`; `gameRuntime.js` benutzt `calcFreeBoneCooldownMs`. Server-Logik in `src/server/economyHeroCave.ts` und `economyCommands.ts`.
- Höchstens 5 Gratis-Knochen pro Tag (`FREE_BONES_PER_DAY`, Tageswechsel 0 Uhr Weltzeit): Nach dem fünften liegt `freeAt` auf dem nächsten Tag.
- Ledger `heroCave { freeAt, day, found }`. Erster Bericht (`heroCaveFreeAt`) wird einmalig übernommen und auf höchstens 10 Minuten in die Zukunft begrenzt; danach kann der Browser den Cooldown nicht zurücksetzen.
- Befehle: `cave_free_bone` (nur wenn bereit; +1 Knochen; neuer Cooldown nach Höhlenstufe) und `cave_summon` (`banner` normal|golden, `count` 1–10; der Server zieht Knochen bzw. Goldene Knochen ab, würfelt jede Ziehung selbst und bucht Gegenstände und Ressourcen im Buch; Antwort `summonResults`). Fehlercodes: `no_cave`, `cooldown`, `invalid_banner`, `invalid_count`, `no_item`.
- Der Browser bucht Gegenstände und Ressourcen ohne Claim (der Server hat sie schon). Zieht er Knochen nicht ab oder erfindet er welche, korrigiert der nächste Abgleich über `inventoryCorrections`.
- Grenze: Helden-Treffer (neuer Held oder +10 Splitter) liefert der Server nur als Ergebnis (`kind: 'hero'`). Freischaltung und Splitter liegen noch im Browser (Helden-Zustand = Teil 3b), weil Stern-Aufstieg und Umwandlung allgemeiner Splitter am selben Zustand hängen. Die Quelle `hero_cave` im Claim-System bleibt deshalb vorerst bestehen.

## Helden-Entwicklung (M5 Teil 3b)

- Regeln (Stufenkosten, Splitter-Kosten je Sternteil, Fähigkeits-Limit nach Sternen, Aufstiegs-Rechnung) stehen einmal in `src/shared/heroRules.ts`; Server-Logik in `src/server/economyHeroes.ts` und `economyCommands.ts`.
- Ledger `heroes { <heldId>: {unlocked, level, stars, starTier, shards, skills{pvp[3],pve[3]}} }`. Erster Bericht wird einmalig übernommen (auch bei älteren Büchern ohne `heroes`), danach ist der Server maßgeblich; erfundene Heldenstände im Abgleich werden ignoriert. Ausrüstung bleibt bis Teil 3c im Browser.
- Befehle: `hero_level_up` (Helden-XP), `hero_ascend` (Freischalten = 10 eigene Splitter; sonst Sternteil, ggf. mit allgemeinen Splittern, optional `generalShards`), `hero_convert_shards`, `hero_skill_up` (`branch`, `idx`; Malerei, Sternlimit). Fehlercodes: `no_heroes`, `unknown_hero`, `locked`, `max_level`, `max_stars`, `no_shards`, `no_item`, `invalid_skill`, `max_skill`, `star_limit`.
- `cave_summon`: Heldentreffer (neuer Held oder +10 Splitter) bucht jetzt der Server im Buch (`summonResults[].isNew`).
- Antworten enthalten `heroes` (alle Helden) und bei Befehlen `heroResult`; der Browser spiegelt das (`mirrorHeroes`).

## Ausrüstung: Kisten und Zerlegen (M5 Teil 3c-1)

- Regeln (Seltenheits-Tabelle mit Gewichten und Zerlege-XP, Namen, Würfeln) stehen in `src/shared/gearRules.ts`; Server-Logik in `src/server/economyGear.ts` und `economyCommands.ts`.
- Ledger `gear { <id>: {id, slot, role, rarity, name} }`: Verzeichnis aller Gegenstände (Tasche und angelegt, nur die festen Eigenschaften). Erster Bericht (`equipmentBag` + `heroes[].equipped`) wird einmalig übernommen, danach ignoriert der Server erfundene Gegenstände. Maximal 500.
- Befehle: `gear_open_chest` (`count` 1–100, begrenzt auf Vorrat; ab Signalfeuer Stufe 10; Server würfelt, Antwort `gearDrops`) und `gear_dismantle` (`itemId`; Helden-XP nach Seltenheit vom Server, Antwort `gearXp`). Fehlercodes: `no_gear`, `locked`, `no_item`, `bag_full`, `unknown_item`.
- Grenzen: Anlegen/Ablegen (3c-2) und Verstärken, Meisterschaft, Neu-Schmieden (3c-3) laufen noch im Browser. Beim Verstärken geopferte Teile bleiben deshalb vorerst im Server-Verzeichnis, bis 3c-3 sie dort entfernt. Der Zerlege-Knopf ist im Spiel derzeit nicht sichtbar verdrahtet (Code vorhanden, aber ohne Schaltfläche).

## Ausrüstung: Anlegen und Ablegen (M5 Teil 3c-2)

- Der Server führt je Held `heroes[id].equipped { waffe, ruestung, helm, amulett }` (Gegenstands-Kennungen). Rolle je Held: `HERO_ROLE` in `heroRules.ts`.
- Befehle: `gear_equip` (`heroId`, `itemId`; nur freigeschalteter Held, passende Rolle, Gegenstand existiert und ist nirgends sonst angelegt; der alte Gegenstand im selben Platz kehrt in die Tasche zurück), `gear_unequip` (`heroId`, `slot`), `gear_unequip_all` (`heroId`). Fehlercodes: `no_gear`, `unknown_hero`, `locked`, `unknown_item`, `wrong_role`, `in_use`, `invalid_slot`.
- `gear_dismantle` lehnt angelegte Gegenstände ab (`in_use`).
- Erste Übernahme: angelegte Teile aus dem Bericht werden geprüft (Platz, Rolle, nicht doppelt, Held freigeschaltet). Bücher aus der Zeit vor 3c-1/3c-2 (ohne Verzeichnis) bekommen die Ausrüstung einmalig aus dem Bericht; danach nie wieder.
- Browser: Schnell-Ausrüsten wählt je Platz das stärkste Teil und schickt je Teil ein `gear_equip`; erst nach der Zusage des Servers wird lokal umgebucht.
- Grenze: Verstärken, Meisterschaft, Neu-Schmieden (3c-3) laufen noch im Browser.

## Ausrüstung: Verstärken, Meisterschaft, Neu-Schmieden (M5 Teil 3c-3)

- Regeln in `src/shared/gearRules.ts`. Seit 0.40.0 hat jedes Teil zwei getrennte Werte: die **+ Stufe** (`plus`, 0–100, aus geopferten Teilen und Amethysten, +12 % auf den Grundwert je Stufe, Verstärkungs-Boni ab +20/+40/+60/+80) und das **Level** (`mastery`, 0–20, nur aus Dodo-Runen, +10 % auf das ganze Teil je Level, Kosten 10 bis 200, zusammen 2.100).
- Das Verzeichnis (`ledger.gear[id]`) führt `plus`, `mastery`, `enhanceXp`, `investedXp`, `investedDodo`. Alte Einträge mit `level` (1–100) werden beim Laden zur + Stufe mit derselben Zahl (Stufe 1 wird +0), das Level beginnt bei 0 (`gearStages`). Verzeichnisse ohne Stufen bekommen sie einmalig aus dem Bericht, später nie wieder.
- Befehle: `gear_enhance` (`itemId`, `smallAmethyst`, `largeAmethyst`, `itemIds` = geopferte Teile, höchstens 500; Amethyst klein 10 XP, groß 100 XP, Opfer-Teil = Seltenheitswert + investierte XP; Material und Opfer vom Server abgezogen), `gear_mastery` (`itemId`; kostet nur Dodo-Runen, Level +1) und `gear_reforge` (setzt auf +0 und Level 0, 50 % Rückerstattung in `gearRefund`). Fehlercodes: `no_gear`, `unknown_item`, `invalid_fodder`, `in_use`, `no_item`, `nothing_selected`, `max_level`, `nothing_to_reforge`.
- Opfer-Teile müssen im Verzeichnis existieren, einmalig sein, dürfen nicht das Ziel und nicht angelegt sein.
- Browser: bucht erst nach der Zusage um; `mirrorGearStats` übernimmt Stufen und entfernt verbrauchte Teile aus der Tasche.

## Kampfkraft auf dem Server (Aufgabe 10, Etappe A)

Der Server rechnet die Kampfkraft eines Trupps selbst aus seinem Wirtschaftsbuch. Zahlen aus der Anfrage (`squadPower`) zählen nicht mehr.

- Regeln: `src/shared/combatPower.ts` (Heldenkraft aus Stufe, Sternen, Ausrüstung und Fähigkeiten; Trupp = Helden + Truppen × Grundkraft × Soldatenstufe, mit PvE-Bonus, Gegen-Rolle und VIP). Die Soldatenstufe (1 bis 5,6-fach) zählt seit 28.12.2026 in jedem Kampf, als Durchschnitt aller Soldaten einer Art im Dorf (`averageTierMult`, Tests: `tests/troopTierPower.test.ts`). Dino-Arten: `src/shared/dinoRules.ts` (vorher nur im Browser, jetzt gemeinsam). Die Erkundung benutzt seit 0.13.0 dieselben Kennungen und Gegen-Rollen, deshalb zählen dort auch die Dino-Fähigkeiten der Helden. Konter: `huntCounterPct` (4 %, T-Rex mit allen drei Rollen 6 %), dieselbe Zahl zeigt der Kampfbericht. Die Runden des Berichts baut `src/shared/huntRounds.ts` für Jagd und Erkundung (Tests: `tests/dinoCounter.test.ts`, `tests/huntRounds.test.ts`).
- Angezeigte Gesamt-Kampfkraft (KK): `src/shared/powerRules.ts`. Gebäude zählen seit 0.20.0 nach `BUILDING_POWER` (65 × Stufe + 27 × Stufe³, Signalfeuer × 2,8, Barrikade × 1,5; voll ausgebaut rund 8 Mio.). Helden, Ausrüstung und Forschung zählen seit 0.21.0 nach `HERO_SHARE` und `RESEARCH_POWER` (voll ausgebaut rund 5, 9 und 3 Mio.); die Kraft auf der Heldenkarte, die Helden-Ranglisten und die Kämpfe benutzen weiter `heroPower`. Browser und Server benutzen dieselben Funktionen. Die KK zählt für Ranglisten, PvP-Punkte und Beitrittsgrenzen, nicht im Kampf (Tests: `tests/buildingPower.test.ts`, `tests/heroResearchPower.test.ts`).
- Server: `src/server/economyCombat.ts` (`evaluateHuntSquad`, `buildExplorationSquad`, `homeTroops`).
- `exploration_fight`: Trupp = die besten drei freigeschalteten Helden (jede Rolle einmal), ausgelesen aus dem Buch, seit 0.33.0 ohne Soldaten. Es zählt nur, wer im Dorf ist (`awayHeroes`): keine Helden auf Märschen, in Rallyes oder Besatzungen, genau wie es das Fenster anzeigt. Für Soldaten gilt das bei `troop_upgrade`: höchstens so viele, wie Soldaten dieser Art im Dorf sind, sonst `troops_away`. Ein mitgeschicktes `squadPower` wird ignoriert; ohne freien Helden Antwort `no_squad`.
- `POST /api/v1/combat/dino-hunt`: **Anmeldung ist jetzt Pflicht** (401 ohne Token). Helden (freigeschaltet, höchstens 3, jede Rolle einmal) und Truppen (nicht mehr als im Dorf) werden gegen das Buch geprüft (Antwort 422 `invalid_heroes` / `invalid_troops`), die Kraft wird neu berechnet. Ohne Buch Antwort 409 `no_ledger`; der Browser rechnet dann wie bisher lokal (fällt mit Etappe B weg).
- Offen (Etappe B/C): Truppen, die gerade auf einem Marsch sind, kennt der Server noch nicht; Dino-Stärke und Beute der Jagd stammen noch aus `gameConfig.ts` und weichen vom Browser ab.

## Ausdauer und Dinojagd auf dem Server (Aufgabe 10, Etappe B)

Neues Feld im Buch: `world` = `{ stamina, staminaRegenAt, marketClaimAt, hunts[] }` (Typen `WorldStateDTO`, `HuntJobDTO` in `apiTypes.ts`). Regeln: `src/shared/huntRules.ts`, Server-Teil: `src/server/economyHunt.ts`.

- **Ausdauer** gehört dem Server: Erholung (+1 je 2 Min., schneller mit Marktplatz, bis 300), Kosten 25 je Jagd, Marktplatz-Lieferung (+300, bis 900, einmal je Fenster; neue Lieferung um 0 und 12 Uhr Weltzeit (UTC), `MARKET_RESET_MS`, der Browser zeigt die Ortszeit). Der Browser meldet den Stand nur beim ersten Abgleich (auf 900 begrenzt) und übernimmt danach den Serverwert (`world` in jeder Antwort).
- `hunt_start` (`expeditionId` = Marsch-Kennung, `targetId` = Dino, `speciesId`, `dinoLevel`, `huntTroops`, `itemIds` = Helden, `travelSec` 20–3600): prüft Ausdauer, Art/Stufe, Helden (freigeschaltet, ≤ 3, jede Rolle einmal, nicht schon unterwegs), Truppen (≤ Dorf minus bereits unterwegs), ein Trupp je Dino, höchstens 6 Jagden. Die Kampfkraft rechnet der Server aus dem Buch, würfelt Sieg, Verluste und Beute und speichert alles als Auftrag. Höchstens so viele Soldaten wie die Marschgröße erlaubt (`march_size`, `shared/marchSize.ts`; gilt auch für `gather_start` und den eigenen Anteil an Rallyes). Ablehnungscodes: `stamina`, `invalid_target`, `invalid_level`, `invalid_troops`, `invalid_heroes`, `no_troops`, `dino_busy`, `duplicate`, `busy`.
- `hunt_recall` (`expeditionId`): Der Trupp kehrt auf dem Hinweg um. Kein Kampf, keine Beute, keine Verluste, der Dino ist sofort wieder frei, die Ausdauer bleibt verbraucht. Der Rückweg dauert so lange, wie der Trupp schon unterwegs war (`returnAt` = jetzt + bisherige Marschzeit, mindestens 1,5 s), `arriveAt` ist danach der Zeitpunkt der Umkehr. Auch danach schließt `hunt_collect` die Jagd ab. Ablehnungscodes: `no_hunt`, `too_late` (ab der Ankunft beim Dino). Geht die Antwort verloren, erkennt der Browser am geänderten `returnAt`, dass der Trupp schon umgekehrt ist.
- `hunt_collect` (`expeditionId`): frühestens zur Rückkehr (`returnAt` = Start + 2 × Marschzeit, nach Serverzeit), genau einmal. Bucht Rohstoffe, Gegenstände (Amethysten, Knochen …) und Helden-XP gut (`huntCollected` in der Antwort) und die Verluste (`losses` im Auftrag) ab: verletzt, solange Betten frei sind, sonst gefallen. Die Verluste kommen wie bei allen Kämpfen mit dem nächsten Abgleich als `casualties` beim Browser an, bis dahin zählt der ganze Trupp als unterwegs. Bis Patch 0.12.2 hieß das Feld `troopsLost`, und der Browser zog sie selbst ab; der alte Name darf nicht wiederkommen, sonst ziehen alte, noch offene Spielseiten doppelt ab. Der Browser merkt sich offene Abholungen (`pendingHuntCollects`) im Spielstand, bis der Server sie bestätigt.
- `stamina_claim`: Marktplatz-Lieferung. Ablehnung `no_marketplace` / `cooldown`.
- Offen: Der alte Endpunkt `/api/v1/combat/dino-hunt` bleibt nur für den Offline-Entwicklungsmodus.

## Gemeinsame Dino-Welt (Aufgabe 10, Etappe C1: Grundlage)

Alle Spieler sollen dieselben wilden Dinos sehen; nur der Server verändert sie. In C1 ist die Grundlage gelegt, der Browser benutzt den Server-Stand noch nicht (kommt mit C2/C3).

- `src/shared/worldDinos.ts`: Gelände, die 40 Startdinos (fester Zufallsstart, vorher im Browser) und das Neusetzen eines Dinos. Der Browser (`worldHuntAndCombat.js`) benutzt jetzt denselben Code; ein Test mit Prüfsumme hält die Startwelt fest.
- `src/server/dinoWorld.ts`: Zustand `Record<id, WorldDinoDTO>` (Ort, Art, Stufe, Version, `engagedBy`). `engageDino` reserviert einen Dino für einen Trupp (nur einer gleichzeitig), `settleDinos` schließt angekommene Jagden ab (Sieg = Server setzt Ort/Art/Stufe neu, Niederlage = frei), `sanitizeDinoWorld` lädt und repariert gespeicherte Daten.
- `worldStore.ts`: `dinoWorld` wird in der Weltdatei gespeichert (bei Reset neu), `settleDinoWorld(now)` liefert die geänderten Dinos. Alte, vom Browser gemeldete Dino-Einträge in `dynamicSpawns` werden beim Laden ignoriert.

### Etappe C2: Jagd gegen die gemeinsame Dino-Welt

- `hunt_start` liest Art und Stufe aus der Server-Dino-Welt (`targetId` = Dino-Kennung). Schickt der Browser `speciesId` und `dinoLevel` mit und steht dort inzwischen ein anderer Dino, lehnt der Server mit `dino_gone` ab. Weitere Ablehnungscodes: `no_dino`, `dino_busy` (ein anderer Spieler, oder man selbst, hat schon einen Trupp auf dem Hinweg). Bei Erfolg ist der Dino bis zur Ankunft des Trupps reserviert, oder bis zu dessen Rückruf (`hunt_recall`).
- Zur Ankunftszeit schließt der Server die Jagd ab: Sieg = Dino wird mit Ort/Art/Stufe vom Server neu gesetzt, Niederlage = wieder frei. Das passiert alle 3 s per Zeitgeber sowie vor jedem Befehl und jeder Weltabfrage, unabhängig davon, ob der Spieler die Beute abholt.
- **Welcher Dino wiederkommt** (seit 27.12.2026, `pickMissingDino` in `src/shared/worldDinos.ts`, vorher ausgelost): die Art und Stufe, von der gerade am meisten fehlt. Zuerst wird das Startgebiet aufgefüllt (Anteil nach seiner Fläche an den offenen Gebieten), der Rest geht in die inneren Gebiete. Die Anteile je Art stehen in `DINO_SPECIES_WEIGHTS_BY_ZONE`. So verschwinden die schwachen Dinos für Einsteiger nicht, auch wenn nur sie gejagt werden. Zusätzliche Dinos (Weltdichte) folgen derselben Regel. Tests: `tests/dinoMix.test.ts`.
- Der Compsognathus hat feste Stärken (`powerByLevel` in `src/shared/dinoRules.ts`: 300, 4.000 und 18.000), alle anderen Arten rechnen nach der Formel in `getDinoCombatPower`.
- Der Weltstand (`GET /api/v1/world/state` und die Live-Verbindung) enthält alle 40 Dinos als `dynamicSpawns` mit `kind: 'dino'` und neu `busy` (true = Trupp unterwegs). Jede Änderung geht als `world:spawn_update` an alle.
- `POST /api/v1/world/spawn/relocate` mit `kind: 'dino'` wird mit 403 `server_managed` abgelehnt.
- Browser (C3): Mit Serververbindung gilt immer der Server-Stand für Ort, Art und Stufe (auch gegen alte lokale Werte). `busy` sperrt den Dino für andere Spieler (Hinweis im Dino-Fenster, Markierung auf der Karte). Nach einem Sieg setzt der Browser nichts mehr selbst neu, der Server tut es. Ohne Serververbindung (Offline-Entwicklungsmodus) gilt das alte lokale Verhalten.

### Etappe D1: Sammelstellen-Welt auf dem Server (Grundlage)

- Neu: `src/shared/worldNodes.ts` (die 48 Startstellen, Formel für Vorrat/Arbeiter/Sammelzeit, Neusetzen) und `src/server/nodeWorld.ts` (`takeFromNode`, `giveBackToNode`, `settleNodes`). Der Zustand `nodeWorld` wird mit der Weltdatei gespeichert (`worldStore.settleNodeWorld`).
- Noch **nicht** an Browser und Schnittstellen angeschlossen: Das Sammeln läuft bis D2/D4 unverändert im Browser. Das Spiel verhält sich wie vorher.
- Regeln: Eine Stelle hat einen gemeinsamen Vorrat. Ein Trupp reserviert seine Menge beim Start, nie mehr als der Rest. Ist der Vorrat leer, wird die Stelle zum Ende der Sammelzeit des letzten Trupps neu gesetzt (neuer Ort, Rohstoff, Stufe, voller Vorrat).
- **Wo und als was eine Stelle wiederkommt** (seit 27.12.2026, `pickNodeRelocation`, vorher ausgelost): Zuerst wird das Startgebiet aufgefüllt (Anteil nach seiner Fläche an den offenen Gebieten, wie bei den Dinos), der Rest geht in die inneren Gebiete. So läuft das Startgebiet nicht leer, wenn weitere Gebiete öffnen. Der Rohstoff ist der, von dem es in diesem Gebiet gerade am wenigsten gibt, bei Gleichstand wird ausgelost. Sonst bliebe liegen, was niemand holt: Auf Welt 2 waren 27 von 32 Stellen im Startgebiet Holz. Die Stufe steigt wie bisher zur Mitte hin. Zusätzliche Stellen (Weltdichte) folgen derselben Regel. Tests: `tests/nodeSpread.test.ts`.

### Etappe D2: Sammel-Befehle und Verteilung der Stellen

- `POST /api/v1/economy/command` mit `gather_start`: `targetId` = Sammelstelle, `expeditionId` = Marsch-Kennung, `itemIds` = Helden (höchstens 3), `huntTroops` = Soldaten, `travelSec` = Marschzeit (vom Browser, mindestens 20 s). Pflicht: mindestens ein Held oder Soldat (`no_squad`). Der Server prüft Helden und Truppen im Buch (nicht schon auf einer Jagd oder einem anderen Sammelzug), rechnet Tragekraft, Menge und Sammelzeit selbst, reserviert die Menge im gemeinsamen Vorrat der Stelle und würfelt die Zusatzbeute (Knochen, Goldener Knochen, Helden-Erfahrung). Ablehnungscodes: `no_node`, `node_empty`, `node_own_busy`, `invalid_heroes`, `invalid_troops`, `no_squad`, `busy` (Jagden und Sammelzüge zusammen höchstens 6), `duplicate`.
- `gather_collect` (`expeditionId`): schreibt Rohstoff, Zusatzbeute und Helden-Erfahrung gut, frühestens bei der Rückkehr, genau einmal (`not_ready`, `no_gather`). Die Antwort enthält `gatherCollected`.
- `gather_recall` (`expeditionId`, seit 0.13.0): ruft den Trupp zurück. Auf dem Hinweg dreht er um, wo er ist, und braucht so lange zurück, wie er schon unterwegs war (mindestens 1,5 s). Beim Sammeln bringt er mit, was er schon hat, der Rest gehört wieder der Stelle, und sie ist sofort frei. Knochen gibt es nur für einen vollen Sammelzug, Helden-Erfahrung anteilig, und ein zurückgerufener Zug zählt nicht für das Wochenziel (`job.recalled`), sonst ließe sich beides mit lauter kurzen Zügen holen. Danach schließt `gather_collect` den Zug ab. Ablehnungscodes: `no_gather`, `too_late` (fertig gesammelt oder schon umgekehrt), `no_recall` (Glutbrocken: Seine Beute steht seit dem Losschicken fest). Regeln: `recallGather` in `src/server/nodeArrivals.ts`. Der Browser leitet die Umkehr wie alle Phasen aus dem Auftrag ab, deshalb holt er sie auch nach, wenn die Antwort verloren ging. Tests: `tests/economyGather.test.ts`, `tests/gatherGame.test.ts`.
- **Zuschlag auf die Beute** (seit 0.13.0, `gatherYieldBonus` in `src/shared/gatherRules.ts`): Helden-Fähigkeiten für diesen Rohstoff plus passende Soldatenstufe. Haben alle Soldaten im Trupp mindestens die Stufe der Stelle, bringt er 11 % (Stufe 1) bis 32 % (Stufe 8) mehr heim, sonst anteilig. Losgeschickt wird nach Art, nicht nach Stufe, deshalb zählt, welcher Anteil der Soldaten dieser Art im Dorf die Stufe hat. Der Zuschlag steht seit der Ankunft in `job.yieldMult` fest (1.12 = 12 % mehr). Die Stelle verliert dadurch nicht mehr. Popup und Truppwahl zeigen dieselbe Rechnung. Vorher stand der Zuschlag nur im Fenster und wurde nie gutgeschrieben.
- Laufende Sammelzüge stehen in `world.gathers` des Wirtschaftsbuchs.
- Ist eine Stelle leer, setzt der Server sie zum Ende der Sammelzeit des letzten Trupps neu (alle 3 s Zeitgeber sowie vor jedem Befehl und jeder Weltabfrage). Die 48 Stellen stehen mit Vorrat (`remaining`) in `dynamicSpawns` (`kind: 'node'`) und gehen bei jeder Änderung als `world:spawn_update` an alle.
- Noch offen: Der Browser benutzt die neuen Befehle erst mit D4. Der Kampf um besetzte Stellen (D3) rechnet noch mit der vom Browser gemeldeten Kampfkraft.

### Etappe D3: Ein Trupp pro Stelle, Kampf bei Ankunft (ersetzt die geteilte Stelle aus D2)

- `gather_start` reserviert nichts mehr. Der Trupp wird an der Stelle vorgemerkt (`node.pending`), Menge und Zeiten (`amount`, `gatherEndsAt`, `returnAt`) stehen erst nach der Ankunft fest (`job.resolved`). Eine leere Stelle ohne Besetzer ist nicht erreichbar (`node_empty`).
- Bei Ankunft (Server-Zeitgeber alle 3 s sowie vor jedem Befehl und jeder Weltabfrage, in Ankunftsreihenfolge) wertet `src/server/nodeArrivals.ts` aus:
  - Freie Stelle: der Trupp besetzt sie, reserviert `min(Vorrat, Tragekraft)` und legt die Sammelzeit fest.
  - Besetzte Stelle: Kampf. Kampfkraft aus dem Buch (beim Start berechnet), Glücksfaktor ±12 %, Gleichstand geht an den Angreifer, Verlustraten wie bisher. Verliert der Angreifer, kehrt er ohne Beute heim. Gewinnt er, behält der Besetzer nur seinen Fortschritt (Rest zurück in den Vorrat) und der Angreifer sammelt den Rest.
  - Stelle inzwischen neu gesetzt (`nodeVersion` stimmt nicht mehr): der Trupp kehrt mit leeren Händen heim.
- Das Ergebnis steht in `job.contest` (Rolle, Sieg, beide Kampfkräfte vor dem Kampf, eigene Verwundete `lost`, Gegner), für beide Seiten. Seit 0.13.0 bucht der Server die Verwundeten beider Seiten: Sie sind vom Trupp (`job.troops`) abgezogen und kommen mit dem nächsten Abgleich als `casualties` (`gather:<Zeit>:<Marsch>`, immer Krankenzelt, niemand fällt). `job.squadPower` sinkt im selben Verhältnis: Im nächsten Kampf und beim Tragen zählen nur die übrigen Soldaten.
- Beide Seiten bekommen einen Bericht ins Postfach (`src/server/gatherReports.ts`, Kennung `srv_gather_<Zeit>_<Marsch des Angreifers>_attacker|_defender`) mit denselben Zahlen aus dem Buch: Kampfkraft, Helden, Soldaten, Verwundete. Geschätzt wird nichts.
- `gather_collect` ist erst nach der Auswertung und Rückkehr möglich.

### Etappe D4: Browser benutzt die Server-Sammelstellen

- Der Browser startet Sammelzüge nur noch mit `gather_start` und holt sie mit `gather_collect` ab. Phasen (Marsch, Besetzen, Sammeln, Rückmarsch) leitet er aus dem Server-Auftrag ab (`world.gathers`), er rechnet keine Menge und keine Zeit selbst.
- Sammeln braucht mindestens einen Helden oder Soldaten (Dorfbewohner-Sammeln entfällt, Entscheidung des Auftraggebers).
- Stellen (Ort, Rohstoff, Stufe, Vorrat) kommen aus `dynamicSpawns` (`kind: 'node'`) und gelten mit Serververbindung immer. Besetzer meldet der Server als `world:node_occupant`, abgeleitet aus dem laufenden Sammelzug.
- Nach einem Kampf übernimmt der Browser Soldaten und Kampfkraft aus dem Auftrag und holt den Bericht aus dem Server-Postfach. Er rechnet keine Verluste und schreibt keinen eigenen Bericht mehr.
- Die Namen der Stellen (`NODE_NAMES` in `src/shared/worldNodes.ts`, Übersetzungen in `i18nWorldAndCombat.ts`) hängen nur an Rohstoff und Stufe und sind auf der Karte und im Bericht dieselben.
- Gesperrt (403 `server_managed`): `POST /api/v1/world/node/occupy` und `POST /api/v1/world/spawn/relocate` (Dinos und Sammelstellen).
- Ein neuer Trupp zur selben Stelle ist erst möglich, wenn der eigene dort fertig gesammelt hat (er muss nicht abgeholt sein).

### M6a: `player/save` und das Server-Buch

- `POST /api/v1/player/save` speichert weiter den Browser-Spielstand (Profil, Anzeige-Daten, Berichte), aber die Wirtschaftswerte darin (Ressourcen, Glut, Moral, Bewohner, Gebäudestufen und Arbeiter, Saphire, Inventar, VIP-Punkte, Ausdauer) werden beim Speichern und beim Laden (`GET /api/v1/player/save`) aus dem Server-Buch überschrieben, sobald der Spieler eines hat (`src/server/saveOverlay.ts`). Ein gefälschter Spielstand ändert nichts, ein zweites Gerät bekommt die echten Werte. Mit `ECONOMY_AUTHORITY=false` bleibt alles wie früher.
- Noch nicht abgedeckt: Truppen, Helden und Ausrüstung im gespeicherten Spielstand (der Browser korrigiert sie beim ersten Abgleich aus dem Buch). Offen ist M6b: Erstübernahme des Spielstands beim allerersten Abgleich begrenzen.

### M6b: Erstübernahme begrenzen (`ECONOMY_IMPORT`)

- Beim allerersten `POST /api/v1/economy/sync` eines Kontos übernimmt der Server den gemeldeten Stand als Startbuch. Umgebungsvariable `ECONOMY_IMPORT`:
  - `open`: alles wird übernommen (Standard lokal und in der Entwicklung, vorhandene Spielstände laufen weiter).
  - `fresh`: nur ein frischer Startstand wird übernommen (Standard bei `NODE_ENV=production`). Obergrenzen in `FRESH_LIMITS` (`src/server/economyImport.ts`): Rohstoffe Start+1500, 50 Saphire, 100 VIP-Punkte, 20 Truppen, 1 Held bis Stufe 5, Gebäudestufen höchstens 2 (Summe 6), Gegenstände je 20 (Summe 200), 12 Bewohner, Ausdauer 300, 10 Ausrüstungsteile.
  - Wird abgelehnt, antwortet der Server `403 { code: 'import_rejected', error }`. Folgeabgleiche prüfen nicht neu (dort gelten die Obergrenzen für Gutschriften).
- Der Browser fragt dann, welches Dorf gespielt werden soll (Google-Anmeldung oder neues Dorf), statt „Server nicht erreichbar“ zu zeigen (`src/game/serverLockView.ts`). Dieselbe Grenze gilt für `player/save`, solange es kein Buch gibt (403 `import_rejected`).

### Ein Dorf, eine Stelle (zwei Tabs oder Geräte)

- Jede geöffnete Spielseite schickt bei `economy/sync` und `player/save` ihre Kennung mit (`page`), beim ersten Mal zusätzlich `takeOver: true`. Das Buch merkt sich die Seite, die dran ist (`src/server/onePlace.ts`).
- Bei der Übernahme gilt das Buch: Weniger gemeldete Rohstoffe, Saphire, Gegenstände oder Truppen zählen nicht als Ausgabe, die Korrekturen heben den Browser auf den Buchstand.
- Meldet danach eine andere Seite, antwortet der Server `409 { code: 'other_place' }` und ändert nichts. Der Browser zeigt „Dein Dorf ist gerade woanders offen“ mit „Hier weiterspielen“.
- Anfragen ohne `page` (Bots, Seiten von vor dem Update) laufen wie bisher.
- Beim Öffnen gilt der Server-Spielstand, außer dieser Browser hat ihn selbst zuletzt gespeichert (`src/shared/saveSync.ts`).

### Konto: Gast wird Google-Konto

- `migrate-guest` entscheidet nach `src/server/accountMove.ts`: Google-Konto ohne Dorf = das Gast-Dorf zieht mit allem um. Zwei richtige Dörfer = beide bleiben getrennt, das Google-Konto bekommt einen Brief. Ein eben erst angefangenes Dorf (unter Signalfeuer 3, ohne Einkäufe, Allianz und zweiten Charakter) macht dem anderen Platz.
- Stufe und Kampfkraft auf Karte, in Allianz und Chat kommen aus dem Buch (`src/server/villageValues.ts`), nicht aus der Anfrage.
- Fehlt der Spielstand, baut `GET /player/save` ihn aus dem Buch.
- Ein Dorf entsteht erst mit „Siedlung betreten“, nicht schon beim Ansehen der Seite.

### Aufgabe 12a: Gruppenangriffe (Rallies) dauerhaft

- Rallies liegen jetzt im `worldStore` (`src/server/rallyStore.ts`) und werden mit der Weltdatei gespeichert (höchstens 120, die ältesten fallen weg). Ein Server-Neustart verliert keine laufenden Angriffe mehr.
- `GET /api/v1/rallies` braucht jetzt eine Anmeldung (Bearer), ohne Token `401`. Seit dem Sicherheitsfund M4 liefert der Server nur die Rallyes der eigenen Allianz (laut Konto); ein `allianceId`-Parameter wird ignoriert. `/rallies/start` und `/rallies/join` verlangen Mitgliedschaft in der Allianz der Rally (403), die Allianz kommt nie aus der Anfrage (`server/rallyAccess.ts`).
- Wird ein Gast-Konto zu einem angemeldeten Konto, ziehen Anführerschaft, Teilnahme und Beute mit.
- `/rallies/resolve` und `/rallies/claim` gehen für Mitglieder der Allianz und für Teilnehmer, die sie inzwischen verlassen haben (sonst 403). `rally:update` bekommt nur die Allianz der Rally. Für alle sichtbar sind allein die Märsche auf der Karte.

### Aufgabe 12b: nur noch ein Datenweg

- Der Browser liest und schreibt nichts mehr in Firestore. Firebase dient nur noch der Google-Anmeldung. Gäste und Google-Konten benutzen dieselben Server-Schnittstellen (Spielstand, Siedlung, Märsche, Welt-Chat, Handel, Rallies).
- Behoben (alter Fehler): Der Server-Start im Browser wartete beim Laden der Allianz auf sich selbst und wurde nie fertig. Dadurch liefen das Wiederherstellen des Server-Spielstands beim Start, der Diagnose-Knopf und Allianz-Aktionen, die auf den Start warten, ins Leere.
- Cloud-Spielstände, die nur in Firestore liegen, werden nicht mehr geladen.
- Offen: Ein neues Gerät überschreibt den Server-Spielstand mit seinem frischen Stand, weil "neuer gewinnt" nach der lokalen Uhrzeit entscheidet. Die Wirtschaftswerte bleiben durch das Server-Buch erhalten, Berichte und Postfach nicht.

### Welcher Spielstand gilt beim Start

- Bevor der Browser speichert oder abgleicht, vergleicht er einmal je Konto seinen Stand mit `GET /api/v1/player/save` (`src/shared/saveSync.ts`). Der Server-Stand gilt, wenn der Browser-Stand zu einem anderen Konto gehört, unberührt ist (neuer Browser) oder deutlich älter ist. Bis dahin: kein Speichern, kein Abgleich, keine Befehle, keine Siedlungsmeldung.
- Ein neuer Browser setzt das Konto nicht mehr zurück (der automatische Server-Reset beim ersten Start ist entfernt, der bewusste Reset in den Einstellungen bleibt).
- Berichte und Postfach liegen nicht im Spielstand und wandern weiterhin nicht auf ein anderes Gerät.

### Vulkan-Angriff: Trupp und Kampfkraft vom Server

`POST /api/v1/world/volcano/attack` (bei eingeschalteter Server-Wirtschaft):

- `squadPower` aus der Anfrage wird ignoriert. Der Server rechnet die Kraft aus seinem Buch (`volcanoSquadPower`: Helden, Ausrüstung, Truppen, VIP, +15 % für den Herrscher).
- Helden müssen freigeschaltet und frei sein, Soldaten im Dorf und nicht auf Jagd, Sammelzug oder in der Besatzung. Sonst 409 mit `code` (`no_ledger`, `invalid_heroes`, `invalid_troops`, `no_squad`).
- Die Besatzung des Herrschers zählt auch bei `hunt_start` und `gather_start` als unterwegs.
- Verluste (Etappe 2): Der Server merkt sie beim Angriff für Angreifer und Verteidiger vor (`troops.pending`) und bucht sie beim nächsten `economy/sync` ab (einmalig als `casualties` in der Antwort; der Browser sortiert sie in Krankenzelt und Friedhof). Gebuchte Verluste liegen in `troops.casualties` und kommen nur durch Heilung oder Wiederbelebung zurück, nie durch einen Browser-Bericht. `casualtiesBooked` und `battle.defenderBooked` sagen dem Browser, dass er nichts selbst abzieht.
- Offen: Die Marschzeit bestimmt der Browser. Ging die Antwort mit `casualties` verloren, zieht die Truppen-Korrektur ab, die Verwundeten fehlen dann in der Anzeige.

**Vulkanschlacht (seit 14.12.2026, Regeln in docs/vulkan.md):** Die Besatzung wird je Spieler geführt (`contributions`, `garrisonCapacity`). Wer zur Seite im Vulkan gehört (gleiche Allianz), füllt mit `attack` nach statt anzugreifen; Fehlercodes `garrison_full`, `invalid_heroes`, `march_size`. `holds` zählt die Besetzungszeit je Seite. Nach Schlachtende setzt der Server `winnerSide`, `lordUid` und die Boni der Siegerseite, die Truppen gehen heim. `POST /api/v1/world/volcano/lord` (`{uid}`): nur der Anführer der Siegerallianz, einmal. `POST /api/v1/world/volcano/lord-skin` (`{active, kind}`): nur der Feuerfürst (sonst 403), wählt Marschskin (`march`, `lordSkin`, +1,5 % Kampfbonus) oder Siedlungsskin (`settlement`, `lordCastle`, ohne Bonus) an oder ab; mit der nächsten Krönung zurückgesetzt. Testschalter: `VOLCANO_BATTLE_MINUTES=10` (kurze Schlacht ab Serverstart).

### Rally-Ziele vom Server

`POST /api/v1/rallies/start`: Aus der Anfrage zählt beim Ziel nur `target.targetId`. Stärke, Lebenspunkte und Belohnung kommen aus der Boss-Liste (`WORLD_RALLY_TARGETS`) oder, bei `map_<Dino>_lv<Stufe>`, aus dem Dino der gemeinsamen Welt (`server/rallyTargets.ts`). Marsch- und Rückzeit (je 60 s) und Kapazität setzt der Server (Kapazität aus der Forschung „Stammesruf“ des Anführers: 20.000 bis 150.000). Unbekannte Ziele: 409.

### Rally-Truppen

`POST /api/v1/rallies/start` und `/join`: Der Server prüft die Truppen gegen das Buch (frei = Dorf minus Jagd, Sammeln, Vulkan, andere Rallyes) und rechnet die Stärke selbst (Truppenstufen, VIP, Konter des Ziels, Helden mit Ausrüstung; `server/rallyTroops.ts`). Die Rechnung steht in `shared/rallyPower.ts` (ein Trupp) und `shared/rallyHeroes.ts` (`rallyCombatPower`: ganze Rallye mit Helden-Fähigkeiten). Das Rallye-Fenster rechnet mit denselben Funktionen (`game/rallyView.ts`), damit die angezeigte Stärke dem Kampf entspricht. An Vulkan, Nest und Höhle zählen wie bei der Besatzung keine Soldatenstufen; den Zuschlag des Vulkanherrschers kennt die Anzeige nicht. `participant.vipPct` ist der VIP-Bonus des Teilnehmers. Zu wenig Soldaten: 409 `invalid_troops`. Die Soldaten bleiben im Dorf-Bestand und sind bis zur Rückkehr gebunden (`participant.reserved`). Offen: keine Wartezeit je Boss.

### Rückkehr aus der Rallye

Ist ein Trupp zu Hause, bucht der Server Verluste (`mode: 'rally'` mit genauer Zahl Gefallener) und Beute (`pendingCredits`, ohne Stundenlimit) selbst ins Buch und legt den Bericht ins Postfach (`server/rallyReturns.ts`, Prüfung alle drei Sekunden). Der Spieler muss dafür nicht online sein und darf die Allianz verlassen haben. Den Text mit den echten Zahlen baut `shared/rallyReport.ts`.
Verluste und Beute kommen mit dem nächsten `/economy/sync` an. Dort nennt `rallies` die Rallyes, in denen noch eigene Soldaten unterwegs sind; alle anderen Bindungen löst der Browser.
`/claim` stößt dieselbe Buchung sofort an und antwortet mit `outcome.reported`. Ohne Server-Wirtschaft (`ECONOMY_AUTHORITY=false`) fehlt die Angabe, dann bucht und berichtet der Browser (`shared/rallyReturn.ts`).
`battleResult.reinforced`: Am Vulkan oder Nest saß schon die eigene Seite, die Rallye hat nur die Besatzung aufgefüllt. Dafür gibt es keine Allianz-EP.

### Boss-Dinos

Bosse stehen auf der Weltkarte und sind nur per Allianz-Rallye angreifbar. Die Stärke folgt aus der Stufe, mit derselben Formel wie bei den Karten-Dinos (`getDinoCombatPower`): St. 10 1.966.105, St. 17 9.548.452, St. 23 25.527.619, St. 29 53.260.192, St. 36 111.297.786. Stufe und Beute (60.000 bis 1.500.000 Rohstoffe je Boss, nach Stärke auf die Teilnehmer verteilt) stehen in `WORLD_RALLY_TARGETS` (`src/shared/rallyEngine.ts`). Freischaltung nach Serveralter, Anzahl und Wartezeit: `src/shared/bossRules.ts`. `GET /api/v1/world/state` liefert `bosses` (nur sichtbare) und `nextUnlockAt`; Änderungen kommen als `world:bosses`. `POST /rallies/start`: `target.targetId` ist die Boss-Kennung (z. B. `boss_alpha_raptor_1`); 409 `no_boss`. Mehrere Rallyes je Boss sind erlaubt; der Server wertet sie in der Reihenfolge ihrer Ankunft aus, Besteht eine Rallye nach der Sammelzeit nur aus dem Starter, wird sie storniert (`battleResult.cancelled`: kein Kampf, Truppen sofort frei); zum Testen allein: Umgebungsvariable `RALLY_ALLOW_SOLO=true`. Sonst wertet der Server in der Ankunftsreihenfolge aus, die erste siegreiche nimmt den Boss. Spätere bekommen `battleResult.missed` (kein Kampf, keine Verluste, keine Beute). Die Marschzeit (Hin- und Rückweg) hängt von der Entfernung zwischen dem Dorf des Anführers (Serverstand) und dem Boss ab: 30 s plus 0,5 s je Feld (`BOSS_MARCH_BASE_MS`, `BOSS_MARCH_MS_PER_TILE`). Nach einem Sieg erscheint der Boss nach 30 Minuten an anderer Stelle. Test: Umgebungsvariable `BOSS_UNLOCK_ALL=true` schaltet alle Typen frei.

### Dorf-Position

Den Platz bestimmt der Server (`src/server/settlementPlacement.ts`). `POST /world/settlement` ignoriert `tileX/tileY` aus der Anfrage: Ein bestehendes Dorf bleibt, ein neues oder zurückgesetztes bekommt einen zufälligen freien Platz. Umzug nur mit `POST /economy/command` `{ type: "teleport", tileX, tileY }`: verbraucht ein `teleportItem`, Antwort enthält `settlement`. Fehlercodes: `no_teleport`, `occupied`, `territory` (fremdes Allianzgebiet, nur Mitglieder).

### Rallye-Beitritt

Mitstreiter laufen erst vom eigenen Dorf zum Dorf des Starters (`rally.gatherTile`), Dauer wie zum Boss (`participants[].travelMs`). Wer vor `gatherEndsAt` ankommt, zieht mit und läuft nach dem Kampf vom Starter nach Hause. Wer später ankommt, kämpft nicht mit, bekommt nichts und verliert nichts; er ist nach Hin- und Rückweg wieder abholbar, auch ohne Kampfergebnis (`outcome.late`). Die Märsche stehen als `kind: "rally"` in den Weltmärschen und sind für alle sichtbar. Regeln: `src/shared/rallyJoin.ts`.

### Mitglieder aus einer Rallye entfernen

`POST /api/v1/rallies/kick` mit `{ rallyId, uid }`, höchstens 30 je Minute. Erlaubt für den Starter und jeden R4/R5 der Allianz, solange die Rallye sammelt; der Starter selbst bleibt immer (Regel `canKickFromRally` in `src/shared/rallyJoin.ts`). Sonst 403. Der Teilnehmer bleibt mit `kickedAt` in der Liste, zählt aber nirgends mehr mit: Sein Platz ist frei, er kämpft nicht mit und bekommt keine Beute. Der Trupp dreht um, wo er gerade ist, und ist ohne Verluste zu Hause. Ein neuer Beitritt zu derselben Rallye ist gesperrt, auch der automatische. Der Spieler bekommt sofort eine Nachricht ins Postfach (`rallyKickMail`), einen zweiten Bericht bei der Heimkehr gibt es nicht.

### Autobeitritt zu Rallyes

Befehl `rally_auto` mit `rallyAuto: { on, boss, dodo, maxSquads, heroes, keepPct }` schaltet ihn für 8 Stunden ein (`on: true`) oder aus. Das Ende (`until`) setzt der Server; ohne gewählte Art: `no_kind`. Die Einstellungen stehen im Buch (`rallyAuto`) und kommen mit `/economy/sync` zurück.

Der Server prüft alle drei Sekunden jede sammelnde Rallye (`autoJoinRallies` in `server.ts`, Auswahl in `server/rallyAuto.ts`, Werte in `shared/rallyAuto.ts`) und tritt auf demselben Weg bei wie `/rallies/join`. Der Spieler muss nicht online sein. Bedingungen: Rallye mindestens 20 Sekunden alt, Ankunft vor dem Ende der Sammelzeit, freier Marschplatz (mit VIP-Platz), höchstens `maxSquads` automatische Trupps zugleich, `keepPct` Prozent jeder Truppenart bleiben im Dorf. Gegen Bosse nur, wenn die Rallye mit allen automatischen Trupps zusammen mindestens 105 % der Boss-Stärke hat und der Spieler nicht schon gegen denselben Boss läuft. Dodo-Jagd nach den üblichen Regeln (`dodoJoinCheck`). Vulkan, Nester und Höhlen nie. Solche Teilnehmer tragen `auto: true`; der Browser bindet ihre Soldaten dann auch in seiner Anzeige (`bindAutoRally`).

### Marschzeit (Jagd, Sammeln, Expedition)

Der Server bestimmt die Dauer selbst: Entfernung vom Dorfplatz zum Ziel, Heldenbonus (Mira), VIP, Forschung „Netze“ und Vulkan-Tempo, alles aus seinen eigenen Daten (`src/server/marchTime.ts`, Formel in `src/shared/marchRules.ts`). `travelSec`, `heroMarchPct` und `volcanoMarchPct` aus der Anfrage werden ignoriert. Die Vulkan-Schlacht-Märsche sind noch nicht umgestellt.

### Tempo-Items

Befehl `march_boost` (`itemId`: `march_boost_25` oder `march_boost_50`, `expeditionId`: Marsch-Kennung) verbraucht ein Item und verkürzt die restliche Zeit des laufenden Marschs um 25 % bzw. 50 %. Gilt für Jagd, Sammeln und Angriffe auf Siedlungen, Allianz-Bauwerke und Dino-Höhlen (Hin- und Rückweg, nicht für Spähtrupps) sowie den Weg zum Rallye-Starter und zurück (`rj_…`), nicht für den gemeinsamen Rallye-Marsch, den Vulkan, Expeditionen oder die Zeit beim Sammeln selbst. Regeln: `src/server/marchBoost.ts`. Zum Testen: Geschenkcode `TEMPO2026` (10 + 10, nur außerhalb des Produktivbetriebs oder mit `ENABLE_ADMIN_GIFT_CODES=true`).

### Angriff zurückrufen

Befehl `attack_recall` (`expeditionId`: Angriffs-Kennung, `payment`: `item` oder `sapphires`). `item` verbraucht ein `recallHorn`, `sapphires` kostet 80 Saphire (Antwort: `sapphiresSpent`) und geht nur ohne Horn. Bezahlt wird nur, wenn der Trupp wirklich umkehrt. Codes: `invalid_payment`, `no_item`, `has_item`, `sapphires`, `no_march`. Danach steht der Angriff auf `returning` mit `turned` (Ort der Umkehr), und die Karte zeigt allen den Heimweg von dort. Das Horn gibt es im Saphir-Laden, beim Wanderhändler, bei den Wochenzielen (4 Ziele) und als Geschenk der Spielleitung.

### Emotes über einem Trupp

`POST /api/v1/world/march/emote` (Anmeldung nötig, `marchId`, `emote`). Erlaubt sind nur die festen Zeichen aus `src/shared/marchEmotes.ts`, nur über einem eigenen Trupp, der gerade läuft und den andere sehen (auch Bautrupps, nicht Spähtrupps), und höchstens eins je 5 Sekunden und 20 je Minute. Alle verbundenen Spieler bekommen `world:march_emote` (`marchId`, `emote`) und zeigen es 6 Sekunden. Es wird nichts gespeichert. Codes: `invalid_emote`, `no_march`, `wait`. Regeln: `src/server/marchEmotes.ts`.

### Rallye-Tempo

Befehl `rally_boost` (`itemId`: `rally_boost_25` oder `rally_boost_50`, `expeditionId`: Rallye-Kennung) verkürzt den Rest des gemeinsamen Marschs. Nur der Starter, je Weg (`boosted.out`, `boosted.back` in der Rallye) einmal, für alle Rallye-Ziele. Von Vulkan, Nestern und Höhlen gibt es keinen gemeinsamen Heimweg. Codes: `invalid_item`, `no_item`, `not_leader`, `no_march`, `already_boosted`. Verkürzt wird `marchDurationMs` oder `battleResult.returnEndsAt`, alles andere rechnet damit weiter. Regeln: `boostJointMarch` in `src/server/marchBoost.ts`. Zu bekommen für Herrscherpunkte beim Roulette.

### Shop-Angebote

Befehl `shop_buy` (`targetId`: Angebots-Kennung aus `src/shared/offersCatalog.ts`). Der Server kennt Inhalt und Kaufgrenze selbst, schreibt Saphire, Rohstoffe und Gegenstände gut und zählt die Käufe je Spieler (`shopPurchases`). Es gibt noch keine Bezahlung. Solange `SHOP_FREE` in `offersCatalog.ts` auf `true` steht, ist alles gratis, auch auf den Live-Welten (Entscheidung vom 17.12.2026). Steht es auf `false`, geht der Kauf nur noch im Testbetrieb (nicht produktiv oder `ENABLE_TEST_SHOP=true`), sonst antwortet der Server mit `shop_unavailable` (Regel `isShopOpen`). Was vor echten Zahlungen zu tun ist: `docs/shop-bezahlung.md`. `build_activate_permanent_queue` vergibt nichts mehr; die dauerhafte zweite Bauschleife kommt nur noch über den Kauf. Das Shop-Fenster benutzt diesen Befehl, sobald der Server das Konto führt; der Abgleich liefert dafür `shopPurchases` und `shopEnabled`. Die früher im Browser gezählten Käufe gelten auf dem Server nicht.

### Wanderhändler

Reiter „Wanderhändler“ im Laden. Waren, Preise und Rabatte stehen in `src/shared/traderRules.ts` (`TRADER`), die Befehle in `src/server/economyTrader.ts`, das Fenster in `src/game/shopView.js`. Die Auslage liegt je Spieler im Buch (`trader`: `roll`, `until`, `day`, `refreshes`, `offers`) und kommt mit jeder Antwort und jedem Abgleich zum Browser.

- `trader_open`: würfelt sechs neue Waren, aber nur, wenn die alten abgelaufen sind (0 und 12 Uhr Weltzeit). Neuladen bringt nichts Neues.
- `trader_refresh` (`points`: Preis, der auf dem Knopf stand): vier je Tag (Weltzeit) sind gratis, danach kosten sie 20, 40, 60, 80, 100 Saphire und dann immer 100. Codes: `price_changed`, `sapphires`. Die Antwort nennt `sapphiresSpent`.
- `trader_buy` (`idx`: 0–5, `targetId`: `roll` der Auslage): jede Ware einmal. Codes: `stale`, `invalid_offer`, `sold_out`, `sapphires`, `cost`. Die Antwort nennt `traderBought`.

### Saphir-Laden und VIP-Laden

Waren, Preise, Wochengrenzen und VIP-Stufen stehen in `src/shared/shopGoods.ts`, die Befehle in `src/server/economyShop.ts`. Beide nehmen `targetId` (Ware) und `count` (1–10) und antworten mit `shopBought` und `sapphiresSpent`.

- `sapphire_shop_buy`: feste Preise, keine Kaufgrenze. Codes: `invalid_count`, `invalid_offer`, `sapphires`. Feuerringe und VIP-Punkte im selben Reiter laufen weiter über `shield_buy` und `vip_buy_points`.
- `vip_shop_buy`: je Woche begrenzt (neu am Montag, 0 Uhr Weltzeit), manche Waren erst ab einer VIP-Stufe. Codes zusätzlich: `vip_level`, `sold_out`. Die Käufe der Woche stehen im Buch (`vipShop`: `week`, `bought`).
- Der angezeigte Rabatt ist der Unterschied zum Saphir-Laden (`vipDiscount`). Waren, die es dort nicht gibt (Rohstoffpakete, Goldene Knochen, goldene Splitter), zeigen keinen.

### Roulette (ab VIP 10)

Alle Zahlen stehen in `src/shared/rouletteRules.ts`, die Befehle in `src/server/economyRoulette.ts`. Gedreht wird nur auf dem Server, mit einem Zufall, den niemand vorausberechnen kann (`crypto.randomInt`).

- `roulette_spin`: `targetId` = `red`, `black` oder `green`, `count` 1–10. Jede Drehung kostet 50 VIP-Punkte, höchstens 50 Drehungen je Tag (Weltzeit). Antwort: `rouletteSpins` (Feld, Herrscherpunkte und Fragmente je Drehung). Codes: `vip_level`, `invalid_count`, `invalid_offer`, `daily_limit`, `vip_points`, `roulette_off`.
- Rad: 7 rote, 7 schwarze, 1 grünes Feld. Richtige Farbe: 10 Herrscherpunkte, bei Grün 70. Auf Grün gibt es immer 1 Obsidian-Fragment, ab 200 Fragmenten stattdessen 50 Herrscherpunkte.
- Die Punkte für VIP 10 (300.000) sind nicht einsetzbar.
- Geschenke der Spielleitung und Geschenkcodes können auch `rulerPoints`, `obsidianFragment` und `rulerMarchSkin` enthalten (`ROULETTE_GIFTS`). Der Server bucht sie in den Roulette-Stand statt in den Rucksack, höchstens 200 Fragmente und ein Skin.
- `ruler_shop_buy`: Waren für Herrscherpunkte (`targetId`, `count`), je Woche begrenzt, neue Mengen jeden Montag 0 Uhr Weltzeit. Codes zusätzlich: `sold_out`, `ruler_points`.
- Stand im Buch und in jeder Antwort: `roulette` (`day`, `spins`, `points`, `fragments`, `week`, `bought`, dazu `off`, wenn abgeschaltet).
- **Schalter:** `ROULETTE=off` schließt das Rad nach einem Neustart. Eingelöst werden kann weiterhin.
- `ruler_skin_buy`: Marschskin des Herrschers für 10.000 Herrscherpunkte, nur einmal. Codes: `owned`, `ruler_points`.
- `skin_select`: `targetId` = `obsidian_volcano`, `settlement_off`, `ruler_march` oder `march_off`. Der Obsidianvulkan gehört einem ab 200 Fragmenten. Codes: `skin_locked`, `invalid_offer`. Beide Befehle gehen auch bei `ROULETTE=off` und unter VIP 10.
- Im Buch stehen dafür `ownsMarch`, `wearsVolcano` und `wearsMarch`. Die Siedlung auf der Karte (`WorldSettlementDTO`) trägt `skin` und `marchSkin`, beides füllt nur der Server.
- **Umkreis des Obsidianvulkans** (`src/shared/skinRules.ts`): Alle Siedlungen in einem Viereck von 10 Feldern nach jeder Seite (von Dorfmitte zu Dorfmitte), auch die eigene und fremde, bekommen 5 % Tempo für Ausbildung, Heilung und Märsche. Der Wert wird zu den anderen Tempo-Boni addiert und zählt nie mehrfach. Es gilt der Stand beim Start; laufende Aufträge ändern sich nicht. Trägt der Feuerfürst seine Lava-Zitadelle, sieht man diese, der Vorteil bleibt.
- Das Aussehen beider Skins ist vorläufig: die umgefärbte Lava-Zitadelle (`src/obsidianAura.ts`) und der Boss-T-Rex.

### Beitrittsanfragen und Mindestvoraussetzungen

Zahlen in `src/shared/joinRules.ts`, Logik in `src/server/joinRequests.ts`. Die Anfragen liegen in der Weltdatei neben den Allianzen (`joinRequests`), weil die Allianzdaten an alle Mitglieder gehen.

- **Voraussetzungen:** `minBonfire` (2–25) und `minPower`, je 0 = keine. Einstellbar mit `alliances/create` und `alliances/settings` (R4/R5), stehen in jeder Allianz-Übersicht. Stufe und Kampfkraft nimmt der Server aus seinem Buch. `alliances/join` und `requests/send` antworten sonst mit `403` und Code `requirements`.
- `POST /api/v1/alliances/requests/send` (Token) `{ allianceId }`: nur an geschlossene Allianzen. Codes bei `409`: `open_join`, `rejected` (24 Stunden nach einer Ablehnung), `too_many` (3 je Spieler), `alliance_full_requests` (30 je Allianz). Eine Anfrage verfällt nach 7 Tagen.
- `POST /api/v1/alliances/requests/withdraw` (Token) `{ allianceId }`: eigene Anfrage zurückziehen.
- `POST /api/v1/alliances/requests/decide` (Token, R4/R5) `{ uid, accept }`: Annehmen macht den Spieler sofort zum Mitglied (R1) und löscht seine übrigen Anfragen. Ist die Allianz voll, bleibt die Anfrage stehen (`409`). Der Spieler bekommt in beiden Fällen einen Brief. Die Voraussetzungen prüft der Server hier nicht noch einmal, die Leitung darf Ausnahmen machen.
- Alle drei Antworten, `GET alliances/mine` und die Live-Nachricht `alliance:requests` enthalten die Sicht des Spielers: `{ mine, blocked, incoming }`. `incoming` ist nur für R4/R5 gefüllt.
- Höchstens 30 Anfragen pro Minute je Spieler.

### Spenden und Handelsforum

Alle Allianz-Abzüge bucht der Server (`src/server/allianceEconomy.ts`). Die Antwort enthält `charged`; der Browser zieht genau diesen Betrag ab.

- `alliances/skill/contribute`, `alliances/warehouse/donate`: nur bei ausreichendem Vorrat (sonst 409).
- `alliances/trade-forum/post`: die angebotene Ware wird hinterlegt (höchstens 5 offene Anfragen je Spieler, 40 je Allianz).
- `alliances/trade-forum/accept`: Annehmender zahlt, beide erhalten ihre Ware mit dem nächsten Abgleich (`tradeCredits`), auch wenn der Ersteller offline ist. Die eigene Anfrage kann man nicht annehmen, die des eigenen anderen Charakters auch nicht (`own_character`).
- `alliances/trade-forum/cancel`, Austritt, Entfernen und Auflösen: die Hinterlegung geht an den Ersteller zurück.
- Befehl `support_bonfire`: kostet 20 Holz, +8 Glut, +3 Moral.

### Handelsposten (offener Marktstand für alle Spieler)

Im Marktplatz, Reiter „Handelsposten“. Offen ab Signalfeuer 6 (wie die Allianzen), **ohne Gebühr**. Regeln und Grenzen in `src/shared/marketRules.ts`, Logik in `src/server/marketPosts.ts`, Liste in der Weltdatei (`marketPosts`). Alle Wege nur mit Anmeldung, höchstens 60 Anfragen pro Minute; Mengen und Kosten bestimmt der Server.

- `GET /api/v1/market/posts`: alle offenen Angebote, dazu die eigenen und die selbst angenommenen der letzten 24 Stunden.
- `POST /api/v1/market/post` `{ offerResource, offerAmount, requestResource, requestAmount }`: die angebotene Ware wird hinterlegt (Antwort `charged`). 10 bis 25.000 je Menge, Verhältnis höchstens 1:2 bis 2:1, höchstens 3 offene Angebote je Spieler und 100 insgesamt.
- `POST /api/v1/market/accept` `{ postId }`: Annehmender zahlt die gewünschte Ware (`charged`) und bekommt die angebotene; der Ersteller bekommt seine Ware mit dem nächsten Abgleich gutgeschrieben, auch wenn er offline ist. Das eigene Angebot kann man nicht annehmen.
- `POST /api/v1/market/cancel` `{ postId }`: nur der Ersteller; die Hinterlegung geht zurück.
- Angebote verfallen nach 3 Tagen, die Ware geht zurück (Prüfung alle 5 Minuten und bei jeder Anfrage). Abgeschlossene bleiben 24 Stunden in der Liste (höchstens 50).

## Ranglisten

`GET /api/v1/rankings?serverId=…` (nur mit Anmeldung, höchstens 30 Anfragen pro Minute)

Liefert neun Listen (`power`, `alliance`, `hero`, `heroTotal`, `companion` = stärkster Begleiter mit `companionId`, `companionTotal` = alle Begleiter zusammen, `exploration`, `bonfire`, `pvp`), jeweils die besten 50 (`top`), den eigenen Eintrag (`own`, sonst `null`) und die Anzahl der Platzierten (`total`). Alle Werte rechnet der Server aus seinen Wirtschaftsbüchern, aus der Anfrage zählt nur die Server-Kennung (für die Allianzen). Die Kampfkraft entspricht der „KK“-Anzeige im Spiel (`src/shared/powerRules.ts`); der Anteil der Begleiter steht in `COMPANION_POWER` (`src/shared/companionRules.ts`). Einträge mit Wert 0 werden nicht geführt. Bei Spielern, die nicht online sind, gilt der Stand ihres letzten Abgleichs.

Die Antwort enthält unter `avatars` die Profilbilder der angezeigten Spieler. Das eigene Bild meldet der Browser mit `POST /api/v1/player/avatar` (`{ avatar: {type:'hero', heroId} | {type:'upload', src} | null }`); eigene Bilder werden auf 96 Pixel verkleinert, höchstens 20.000 Zeichen, nur JPEG/PNG/WebP, keine Internetadressen.

### Spielerprofil

`GET /api/v1/profile?uid=…` (nur mit Anmeldung, 30 Anfragen pro Minute, ohne `uid` das eigene): Name, Kampfkraft, Signalfeuer, Allianz, Profilbild, Welt, gewählter Profilheld und gewählter Begleiter (`src/server/playerProfile.ts`). Vom Begleiter stehen nur Art und Fell darin; Stufe, Sterne und Ausrüstung gibt es nur durch Spähen oder im Kampfbericht. Die Spieler-ID anderer wird nicht ausgegeben. `404 unknown_player`, wenn es den Spieler in dieser Welt nicht gibt.

Allianzen haben ein Wappen aus Symbol (`emblemSymbol`, Liste in `ALLIANCE_EMBLEM_SYMBOLS`) und Farbe (`emblemColor`). Beides wird beim Gründen und in den Einstellungen (nur R4/R5) gesetzt; unbekannte Werte werden zum Standard. In der Allianz-Rangliste steht es unter `emblem`.

## Postfach

`POST /api/v1/mailbox/sync` (nur mit Anmeldung, höchstens 60 Anfragen pro Minute): `{ upsert: Brief[], remove: id[], rev }` → `{ rev, entries? }`. `entries` fehlt, wenn sich seit `rev` nichts geändert hat. Höchstens 100 Briefe je Spieler, ein Brief höchstens 32.000 Zeichen. Je Spieler eine Datei unter `data/mail` (nicht in den Welt-Backups). Gelöschte Kennungen merkt sich der Server, „eingesammelt“ bleibt eingesammelt. Bei Vulkan-Angriffen legt der Server dem Verteidiger selbst einen Bericht hinein (`src/server/serverReports.ts`). Berichte werden auf Deutsch gespeichert und beim Anzeigen in die Spielsprache übersetzt (`src/shared/mailI18n.ts`; neue Berichtstexte dort eintragen). Ablauf im Browser: `src/services/mailboxSync.ts`.

## Rallys: Helden und Vulkan (Etappe 2)

- `POST /api/v1/rallies/start` und `/join`: Teilnehmer schicken zusätzlich `heroIds` (höchstens 3, der erste ist der Startheld) und `heroNames`. Der Server prüft Besitz und Verfügbarkeit; die Marschgröße richtet sich nach diesen Helden. Fähigkeiten: alle vom Starter, je eine von den 4 Mitstreitern mit den stärksten Startheldern (PvE gegen Bosse, PvP am Vulkan).
- Ziel `volcano` (nur während der Schlacht, nur mit Allianz; Beitritt nur aus derselben Allianz): Bei Ankunft füllt die Rally die eigene Besatzung nach oder greift an. Bei einem Sieg ist der Starter der Eroberer, jeder Mitkämpfer behält seine Truppen in der Besatzung und bekommt die Vulkan-Beute. Verluste bucht der Server.

## Dinonester (Vulkan Etappe 3)

- 4 feste Nester rund um den Vulkan (`src/shared/nestSpots.ts`), neutral mit Wächtern. Stand unter `nests` in `/world/state`, Änderungen live als `world:nests`.
- `POST /api/v1/world/nest/attack` (nur mit Anmeldung): `{ nestId, heroIds, heroNames, troops }`. Nur während der Vulkanschlacht. Prüfung, Kampf und Verluste wie am Vulkan, keine Beute. Eigene Seite drin: die Besatzung wird aufgefüllt.
- Allianz-Rally: `/rallies/start` mit Ziel `nest_1` bis `nest_4`.
- Beginn und Ende einer Schlacht setzen alle Nester zurück; die Truppen sind wieder daheim.
- Dinoschwärme (Etappe 4, `src/server/swarms.ts`): Während der Schlacht verwundet jedes Nest einer anderen Seite alle 30 Sekunden 0,25 % der vollen Vulkan-Besatzung, anteilig auf alle Teilnehmer. Neutrale Wächter greifen nie an und werden nie getroffen. Die Verluste bucht der Server (Krankenzelt, bei vollem Zelt Friedhof), auf der Karte fliegt ein Marsch `kind: 'swarm'`.

## Angriffe auf Siedlungen (PvP)

- `POST /api/v1/world/pvp/attack` (nur mit Anmeldung, 30 Anfragen pro Minute): `{ targetUid, heroIds, troops }`. Antwort: `{ ok, attack: { attackId, arrivesAt, returnsAt, defenderName } }` oder `409` mit `code` und `error`. Marschzeit, Kampf, Verluste, Beute und Berichte bestimmt allein der Server. Regeln und Ablauf in `docs/pvp.md`.
- `GET /api/v1/world/pvp` (nur mit Anmeldung): `{ ok, own, incoming, serverTimeMs }`. `own` sind die eigenen laufenden Angriffe (Ziel, Helden, Truppen, Ankunft, Rückkehr), `incoming` die anrückenden Angriffe auf die eigene Siedlung (nur Name des Angreifers und Ankunft, keine Truppenzahlen). Der Browser fragt alle 10 Sekunden.
- `POST /api/v1/world/pvp/structure-attack` (nur mit Anmeldung): `{ allianceId, target: 'hq'|'hq2'|'totem', totemId?, heroIds, troops, acceptShieldLoss? }`. Angriff auf ein Allianz-Bauwerk (Regeln in `docs/pvp.md`). Antwort wie beim Siedlungs-Angriff, sonst `409` mit `code` (`no_alliance`, `attacker_protected`, `own_alliance`, `not_adjacent`, `target_unknown`, `invalid_troops`, `shield_warning` …) und `error`; `400 bad_target` bei unbekanntem Ziel.
- `POST /api/v1/world/pvp/scout` (nur mit Anmeldung): `{ targetUid }`. Antwort wie beim Angriff, sonst `409` mit `code` und `error`. Der Server nimmt 20 Fleisch und schreibt bei der Ankunft den Spähbericht ins Postfach. In `GET /api/v1/world/pvp` tragen Spähtrupps `scout: true`.
- `GET /api/v1/world/zones`: `{ phase, openZones, nextPhaseAt, test }`. Phase 2 beginnt 14 Tage nach Serverstart, Phase 3 am Tag des ersten Vulkankampfes (00:00 UTC). Testschalter `WORLD_PHASE=1|2|3` (nicht im Livebetrieb).
- Gesperrte Gebiete (seit K3): Neue Dörfer entstehen nur im Startgebiet, der Befehl `teleport` antwortet für Ziele im Nebel mit `422` und Code `locked`, und beim Serverstart ziehen Dörfer in gesperrten Gebieten ins Startgebiet um.
- Ziele im Nebel (seit K4): `hunt_start` und `gather_start` antworten mit `422` und Code `locked`, eine Boss-Rallye mit `409`. Dinos, Sammelstellen und Bosse erscheinen nur in offenen Gebieten neu. Dabei zählt auch die gespeicherte Lage (Prozent mit zwei Stellen, `isOpenSpot` in `src/shared/worldDinos.ts`): Feld 350 liegt gespeichert bei 350,04 und damit schon hinter der Grenze. Der Vulkan und die Nester bleiben an das Schlachtfenster gebunden.

## Allianz-Bauwerke: Baustelle, Trupps und Besatzung

Hauptstützpunkt (`hq`), zweites HQ (`hq2`) und Totempfahl entstehen als Baustelle. `hq/build` und `totem/build` buchen die Kosten ab und legen `alliance.construction` an. Es gibt höchstens eine Baustelle je Allianz. Die Haltbarkeit (HP) steht bei 1 und wächst mit der Arbeit bis zum Höchstwert (Totem 10.800, HQ 36.000, zweites HQ 108.000). Die Berechnung steht in `src/shared/allianceConstruction.ts`.

- `POST /api/v1/alliances/construction/send` (jedes Mitglied): `{ heroIds: string[] (0–3), troops: { slinger, clubman, dinorider } }`. Der Trupp marschiert von der eigenen Siedlung zum Bauwerk. Prüfungen: Helden freigeschaltet und nicht unterwegs, Soldaten im Dorf verfügbar, Trupp nicht größer als die Marschkapazität (`marchSize.ts`, Helden vergrößern sie), nicht mehr als 6 Märsche, höchstens ein Trupp je Mitglied und Bauwerk. Die Gesamt-Höchstzahl legt der erste Trupp fest (seine Rallye-Größe). Helden bauen nicht mit, nur die Soldaten bestimmen das Bautempo.
- `POST /api/v1/alliances/construction/recall` (jedes Mitglied): `{ target }` mit `"site"` (Baustelle), `"hq"`, `"hq2"` oder der Totempfahl-Kennung. Der eigene Trupp läuft heim, der Fortschritt bleibt.
- `POST /api/v1/alliances/construction/dismiss` (R4/R5): `{ target, uid? }`. Alle Trupps (oder nur der des Mitglieds `uid`) verlassen das Bauwerk.
- `POST /api/v1/alliances/construction/cancel` (R4/R5): bricht die Baustelle ab, 50 % der Kosten zurück, alle Trupps laufen heim.
- Ist ein Bauwerk fertig, bleiben alle Trupps als Besatzung (`garrison`, `garrisonCapacity` am Gebäude), bis sie zurückgerufen oder ausgewiesen werden. Wird das Gebäude abgebaut oder verlässt ein Mitglied die Allianz, laufen die betroffenen Trupps heim.
- Heimkehrende Trupps stehen in `alliance.constructionReturns` (`freeAt`, dazu `tileX`/`tileY` des Bauwerks und `sentAt`, die Abmarschzeit). Auch jeder Trupp am Bauwerk trägt `sentAt`. Damit zeichnet die Karte die Märsche aller Mitglieder. Die Allianz-Kurzfassung enthält die laufenden Heimwege. Soldaten und Helden bleiben bis dahin gebunden (`builderReservation`), jeder Trupp zählt als ein Marsch.
- `construction/send` nimmt zusätzlich `target` (`"site"` = Baustelle, Standard, oder `"hq"`, `"hq2"`, Totempfahl-Kennung). Damit kann jedes Mitglied auch einen Trupp zu einem **fertigen** Gebäude schicken. Es gelten dieselben Prüfungen (Helden, Soldaten, Marschkapazität, ein Trupp je Mitglied). Die Plätze zählen auch noch marschierende Trupps und sind durch `garrisonCapacity` begrenzt.
- Noch nicht gebaut: Verteidigungsbonus der Besatzung (kommt mit dem PvP gegen Bauwerke).

### Allianzforschung mit Forschungszeit (seit 18.12.2026)
Regeln: `src/shared/allianceResearch.ts` (reine Funktionen), Kosten: `ALLIANCE_XP_COST_FACTOR = 50` in `allianceConfig.ts` (ganzer Baum rund 2 Mio. XP statt 40.000). Ablauf: XP spenden (`alliances/skill/contribute`, `skill/fund-warehouse`) bis die Leiste voll ist, dann startet ein Anführer/Vize `POST /api/v1/alliances/skill/upgrade` die Forschung. Der Server zieht die XP ab und setzt `alliance.activeResearch` (`skillId`, `targetLevel`, `startedAt`, `endsAt`). Die Stufe steigt erst nach Ablauf; der Server schließt sie beim nächsten Lesen der Allianz ab (`normalizeAlliance`), auch wenn niemand online war. Dauer je Stufe: Tier 1 = 1 h, Tier 2 = 4 h, Tier 3 = 10 h, Tier 4 = 20 h, mit jeder Stufe +80 % (alle Felder nacheinander ca. 40 Tage). Nur eine Forschung gleichzeitig (409 `busy`); in das gerade erforschte Feld kann nicht gespendet werden. Antwort von `skill/upgrade`: `researchStarted`, `endsAt`, `targetLevel`. Fehlercodes: `unknown`, `busy`, `prerequisite`, `max_level`, `not_enough_xp`. Kein Beschleuniger.
`alliances/skill/contribute` nimmt zusätzlich `packs` (1–100, Standard 1): so viele Spenden-Pakete auf einmal. Der Server begrenzt auf das, was bis zur vollen XP-Leiste nötig ist (`donationPackCount`), und bucht Kosten und XP entsprechend. Die Oberfläche bietet ×1, ×10 und ×50.

## Charaktere (zwei je Welt, unabhängig)

Ein Konto darf in jeder Welt zwei voneinander unabhängige Charaktere haben (eigene Siedlung, Wirtschaftsbuch, Allianz, Name). Regeln in `src/shared/characterRules.ts`, Verzeichnis in `src/server/characters.ts`, gespeichert im Weltstand (`characters`).

- Der Browser nennt den gewählten Platz im Kopf `X-Character-Slot` (`1` oder `2`, ohne Kopf = `1`). Ungültig → 400 `bad_slot`. Der Kopf ist in der Zugriffsbeschränkung (CORS) erlaubt.
- Der Server macht daraus an einer Stelle die Spieler-Kennung: Platz 1 = Konto-Kennung (bestehende Spielstände bleiben), Platz 2 = `<Konto>_c2`. Alle Schnittstellen arbeiten danach wie bisher mit `identity.uid`.
- Platz 2 gilt nur, wenn er angelegt wurde. Sonst antwortet jede Schnittstelle mit 401.
- Die WebSocket-Anmeldung (`{type:'auth', token, slot}`) nimmt denselben Platz.
- `GET /api/v1/characters` (Anmeldung nötig, Konto-Ebene): `{characters:[{slot, exists, tribeName?, bonfireLevel?, power?}]}`.
- `POST /api/v1/characters` `{slot:2}`: legt Charakter 2 an. 409 `exists`, wenn es ihn schon gibt (Platz 1 gibt es immer).
- Wird ein Gast-Konto mit Google verknüpft, zieht Charakter 2 mit um (Siedlung, Buch, Allianz, Postfach).

### Charaktere im Browser (Etappe 2)

- `src/services/characterSlot.ts` wird als Allererstes geladen (`main.tsx`). Der gewählte Platz steht in `localStorage` (`ashvale.characterSlot`), Wechseln = Platz setzen und Seite neu laden (`bridge.switchCharacter(slot)` sichert vorher den Stand).
- Bei Platz 2 bekommt jede Anfrage an `/api/v1/` den Kopf `X-Character-Slot: 2`, und die Speicherstellen aus `PER_CHARACTER_KEYS` (Spielstand, Postfach, Profilbild, PlayerID ...) werden mit `@c2` getrennt abgelegt. Neue Speicherstellen, die zu EINEM Charakter gehören, müssen in diese Liste (der Test `characterSlot.test.ts` prüft, dass jeder Eintrag im Code vorkommt).
- `getSession().uid` liefert die Charakter-Kennung (`<Konto>_c2` bei Platz 2).
- Oberfläche: Lager-Einstellungen → "Charaktere in dieser Welt" (Spielen / Charakter anlegen). Es gibt noch keinen eigenen Auswahlbildschirm beim Start; der zuletzt gewählte Charakter wird wieder geladen.

## Allianz-Level (Etappe 2: EP auf dem Server)

Regeln stehen in `src/shared/allianceLevel.ts` (Level 1 bis 10, EP-Tabelle, Quellen, Boni). Der Server führt je Allianz die Gesamt-EP (`AllianceDTO.ep`, nur der Server verändert sie) und liefert `allianceLevel` (1 bis 10) in jeder Allianz-Zusammenfassung. EP gibt es für: Spenden ins Lager (so viele EP wie Beitrags-XP, `server.ts` Spenden-Schnittstelle), fertige Allianz-Forschung (200 je Zielstufe, `normalizeAlliance`), fertige Bauwerke (1.500, `finishConstruction`), gewonnene Boss-Rallyes (300) und Vulkan-/Nest-Rallyes (1.000), gebucht zentral in `worldStore.saveRally` (Markierung `epBooked`, doppelte Speicherung zählt nicht doppelt). Bestehende Allianzen ohne EP-Wert starten einmalig mit Start-EP aus Spenden, Forschungsstufen und Mitgliedern (höchstens knapp unter Level 6). Die Level-Boni wirken: Mitglieder-Plätze, Lager, Totems, Prozent-Boni und (seit 28.12.2026) +1 % Verteidigung der Allianz-Bauwerke je Level ab 2. Der frühere Bonus „Felder Gebiet“ ist entfallen, weil die Felder von Hauptstützpunkt (35×35) und Totem (25×25) feste Größen haben. Tests: `tests/allianceLevel.test.ts`, `tests/allianceEp.test.ts`.

## Allianz-Level Etappe 5: Prozent-Boni der Allianz wirken

`src/shared/allianceEconomy.ts`: Die Allianz-Boni aus Forschung (Steinbrüche, Jagd, Kaserne, Krankenstation) und Level (+1 % je Level ab 2) wirken auf Holz/Stein-Produktion, Fleisch/Fell-Produktion, Ausbildungstempo (Truppen ausbilden und aufwerten) und Heiltempo. **Jeder der vier Werte ist hart auf 25 % begrenzt** (`ALLIANCE_ECONOMY_BONUS_CAP_PCT`). Ohne Allianz gibt es keinen Bonus.

Seit 28.12.2026 halten auch die übrigen Forschungen, was ihr Text verspricht (Werte in `AllianceEconomyBonus`, Obergrenze = voll ausgebaute Forschung):

| Forschung | Wirkung je Stufe | Wo gerechnet |
|---|---|---|
| Allianz-Signalfeuer | −10 % Feuerholz-Verbrauch, bei Ruhe und im Sturm (`firewoodPct`, höchstens 30) | `economySim.ts` |
| Allianz-Feldlazarett | +10 % Heiltempo und +10 % Betten (`bedsPct`, höchstens 50) | `healRules.ts` |
| Gemeinsamer Drillplatz | +6 % Ausbildungstempo und +4 % Kampfkraft in jedem Kampf, auch in der angezeigten Gesamt-KK (`powerPct`, höchstens 20) | `troopBonusPct` in `powerRules.ts` |
| Caldera-Kriegsrat | +10 % Kampfkraft an der Zitadelle und an den vier Dinonestern, nicht in den Dino-Höhlen (`volcanoPct`, höchstens 30) | `volcanoBonusPct` in `powerRules.ts` |
| Basalt-Zitadelle | +15 % Verteidigung der Besatzungen in Hauptstützpunkt, zweitem HQ, Totems und Dodonest | `defensePct` in `structureAttacks.ts` |

Die Werte stehen als `inputs.alliance` im Buch des Spielers und gelten auch, wenn er offline ist (Stand vom letzten Abgleich). Ältere Bücher ohne die neuen Werte rechnen ohne Bonus weiter. Tests: `tests/allianceResearchEffects.test.ts`.
 Der Server bestimmt den Wert aus der Allianz des Spielers (`allianceEconomyBonusFor`), nie aus der Meldung des Browsers: beim Abgleich (`/economy/sync`, Feld `inputs.alliance` im Buch) und bei den Befehlen `troop_train`, `troop_upgrade` und `heal_*` (`CommandContext.allianceBonus`). Der Browser rechnet mit derselben Funktion (`getAllianceEconomyBonus` in `gameRuntime.js`) und meldet den Wert nur für die Schattenrechnung. Fleischverbrauch und der Sammelstellen-Ertrag der Allianz bleiben unverändert. Tests: `tests/allianceEconomy.test.ts`, `tests/allianceEconomyEffects.test.ts`.

## Dodonest (Allianz-Gebäude für die Dodo-Jagd, Etappe 1a)

Entwurf: `docs/superpowers/specs/2026-12-20-dodonest-design.md`. Das Nest steht im Allianzgebiet (kein eigenes Gebietsfeld), je Allianz höchstens eines, im Feld `alliance.nest` (`AllianceNestDTO`, `level` 1 bis 5).

- `POST /api/v1/alliances/nest/build` (Token, R4/R5) Body `{ tileX, tileY }`: legt eine Baustelle `kind: 'nest'` an, Kosten `DODO_NEST_BUILD_COST` aus dem Allianz-Lager. Fehler 409 mit `code`: `already_built`, `construction_busy`, `no_hq`, `outside_territory`, `too_close`, `no_resources`.
- `POST /api/v1/alliances/nest/upgrade` (Token, R4/R5): eine Stufe höher, Kosten `dodoNestUpgradeCost(level)`. Fehler 409: `no_nest`, `max_level`, `no_resources`.
- Regeln: `src/shared/dodoNest.ts`, Tests `tests/dodoNest.test.ts`. Das Nest ist angreifbar und kann besetzt werden (Ziel `nest` bei Besatzung und beim Bauwerk-Angriff, HP wie Bauaufwand/1000).

### Dodo-Jagd (Etappe 2: Ablauf auf dem Server)

Regeln und alle Zahlen: `src/shared/dodoEvent.ts` (`DODO_CONFIG`), Zustand je Allianz im Feld `alliance.dodo` (Stufe, Startzeit, Ende, Schaden je Spieler, gestartete Rallye je Spieler).

- `POST /api/v1/alliances/dodo/start` (Token, R4/R5): startet das Fenster (30 Minuten). Fehler: 403 `no_rank`; 409 `no_nest`, `already_active`, `cooldown` (47 Stunden ab Ende des letzten Fensters).
- Rallye gegen den Dodo: `POST /api/v1/rallies/start` mit `target.targetId = 'dodo_<allianceId>'` (nur Mitglieder dieser Allianz, nur im Fenster). Jeder Spieler darf beliebig viele Rallyes starten, aber immer nur eine gleichzeitig: Solange sein eigener Trupp noch sammelt, kämpft oder heimläuft, kommt 409 `rally_running` (`ownDodoRally`). Beitreten (`rallies/join`) nur mit freier Marschschlange (409 `no_queue`, Obergrenze nach Signalfeuer, belegt durch Jagd, Sammeln und nicht abgeholte Rallyes). Außerhalb des Fensters 409 `not_active`.
- Auswertung (`resolveDodoRally`): Der Schaden jedes pünktlichen Teilnehmers ist seine vom Server berechnete Marschstärke und wird auf `alliance.dodo.damage` addiert (nur wenn die Rallye zum laufenden Event gehört). Gegen den Dodo sterben keine Soldaten: alle Verluste sind Verwundete (Heilung), keine Beute. Abholen wie bei anderen Rallyes (`rallies/claim`). `battleResult.ranking` (`DamageRank[]`, `src/shared/rallyRanking.ts`) nennt je Teilnehmer Rang, Schaden, Verletzte und die mitgeschickten Helden mit Stufe und Sternen; der Brief zur Heimkehr trägt dieselbe Liste als `ranking` (höchstens 30 Plätze und der Empfänger). Belohnung siehe unten.
- `POST /api/v1/alliances/dodo/plan` (Token, R4/R5) Body `{ startAt, repeat }`: merkt den Start vor (`alliance.dodoPlan`, volle Minute in ms, frühestens nach Jagd und Wartezeit, höchstens 7 Tage danach). `startAt: null` löscht den Termin. Fehler: 400 `bad_time`; 403 `no_rank`; 409 `no_nest`, `too_early`, `too_late`. `runDodoPlans` startet fällige Jagden alle 5 Sekunden, auch wenn niemand online ist. War der Server länger als 30 Minuten über den Termin aus, fällt die Jagd aus. Mit `repeat` rückt der Termin um 48 Stunden weiter. Andere Allianzen sehen den Termin nicht.
- `POST /api/v1/alliances/nest/dismantle` (Token, nur R5): baut das Nest ab, halbe Baukosten ins Allianz-Lager, Besatzung läuft heim, Termin gelöscht. `alliance.dodo` (Wartezeit, Dodo-Stufe) bleibt. Fehler: 403 `no_rank`; 409 `no_nest`, `hunt_running`.
- Regeln dazu in `src/shared/dodoPlan.ts`, Tests `tests/dodoPlan.test.ts`. Fenster: `src/components/DodoNestModal.tsx`.
- Tests: `tests/dodoEvent.test.ts`.

### Dodo-Jagd (Etappe 3: Belohnung)

Zahlen: `DODO_REWARD` in `src/shared/dodoEvent.ts`. Abrechnung `settleDodoEvents` im Server (alle 5 Sekunden geprüft), sobald das Fenster zu ist und alle Rallyes des Events ausgewertet sind; `alliance.dodo.settled` verhindert doppelte Zahlung.

- **Persönlich:** Stufe = Schaden / 5000 (abgerundet, nach oben unbegrenzt). Je Stufe Ressourcen, Goldene Knochen und Helden-XP, je Dodo-Stufe über 1 +25 %. Kommt als Geschenk (`pendingGifts`, Code `DODO-<Start>-<Allianz>`) ins Wirtschaftsbuch und wird beim nächsten Abgleich einmalig gutgeschrieben. Auch Spieler, die inzwischen die Allianz verlassen haben, bekommen es. Ressourcen je Geschenk höchstens 1.000.000.
- **Allianz:** Ab 25.000 Gesamtschaden Ressourcen ins Allianz-Lager (je Dodo-Stufe, begrenzt durch die Lagerkapazität), 500 Allianz-EP (Quelle `dodo`) und die Dodo-Stufe steigt um 1 (höchstens Nest-Stufe x 2). Darunter nichts davon.
- Die Schadensliste bleibt bis zum nächsten Start im Zustand stehen.

### Dodo-Jagd (Etappe 4: Oberfläche)

- Browser: `src/components/alliance/DodoEventCard.tsx` (oben im Reiter Rallies, nutzt das vorhandene Truppenfenster `RallyTroopModal`), Befehl `startAllianceDodo` über `gameApiClient`, `multiplayerBridge` und `useMultiplayer`. Anzeige-Regeln (Phase, Rangliste, nächste Stufe) stehen in `src/shared/dodoEvent.ts` (`dodoPhase`, `dodoRanking`, `dodoNextTier`).
- Karte: `WorldMapAllianceStructureItem.dodoActive` zeigt einen Dodo am Nest, solange das Fenster läuft (`buildDodoBirdModel` in `worldmap3d.ts`). Das Bauwerk-Fenster des Nests hat den Startknopf (R4/R5) und nennt Restzeit oder Wartezeit (`src/game/dodoNestView.ts`, Tests `tests/dodoNestView.test.ts`).
- Der Rallye-Dienst kennt den Zieltyp `dodo`; die Ziel-Kennung heißt `dodo_<allianceId>`.

### Wochenziele (Teil 1: Zähler und Anzeige)

- `GET /api/v1/weekly` (Anmeldung nötig, Spieler nur aus dem Token): liefert `weekly` mit `week`, `endsAt`, `goals[]` (`id`, `text`, `target`, `progress`, `done`) und `points` (erledigte Ziele).
- Die Zähler stehen im Wirtschaftsbuch (`ledger.weekly = { week, counts }`) und werden nur vom Server erhöht: `build_start` (Gebäude-Verbesserungen), `hunt_collect` mit Sieg, `gather_collect`, `expedition_collect`, `troop_train` (Anzahl der beauftragten Soldaten) und beim Starten oder Beitreten einer Rallye (`/rallies/start`, `/rallies/join`). Der Browser meldet nichts.
- Eine Woche läuft von Montag 00:00 bis Sonntag 24:00 Weltzeit (UTC). Danach beginnen die Zähler bei null (`src/shared/weeklyRules.ts`, dort stehen auch alle Zielwerte in `WEEKLY_GOALS`).
- Der Abgleich (`economy/sync`) baut das Buch aus einer festen Feldliste neu auf: ein neues Buchfeld muss dort in `reconcileEconomy` ergänzt werden (Test `tests/weeklyCommands.test.ts`).
- Belohnungen (Teil 2): Befehl `weekly_claim` mit `tier` (0 bis 2) über `POST /api/v1/economy/command`. Stufen in `WEEKLY_TIERS`: 2 Punkte = 30 Min. der eigenen Stundenproduktion je Rohstoff (mindestens 1.500); 4 Punkte = 60 Min. (mindestens 3.000) + 20 Saphire; 6 Punkte = 120 Min. (mindestens 5.000) + 40 Saphire + 2 Goldene Knochen. Obergrenze 200.000 je Rohstoff. Jede Stufe einmal pro Woche; die Prüfung (Punkte, schon abgeholt, Stufe gültig) liegt nur auf dem Server. Die Antwort enthält `weeklyClaimed` mit der gutgeschriebenen Belohnung, der Browser übernimmt genau diese Menge. `GET /api/v1/weekly` liefert zusätzlich `tiers[]` (Punkte, freigeschaltet, abgeholt, Belohnung nach aktueller Produktion). Die Stundenproduktion ist die Bruttoproduktion bei ruhigem Wetter (`hourlyProduction` in `economyShadow.ts`).
- Neue Befehle müssen in `server.ts` in der Liste `COMMAND_TYPES` stehen, und ihre Felder müssen dort übernommen werden (Test `tests/weeklyCommands.test.ts`).

## Welt wächst mit den Spielern (Weltdichte)

Der Server hält mindestens 40 Dinos und 48 Sammelstellen. Pro aktivem Spieler (Spielstand in den letzten 7 Tagen gespeichert) kommen 2 Dinos und 2 Stellen dazu, höchstens 400 je Sorte (`src/shared/worldDensity.ts`). Alle 3 Sekunden legt der Server bis zu 10 neue von jeder Sorte nach (`growWorld` im `worldStore.ts`), nur im Startgebiet, mit Abstand zu Dörfern, Bossen und anderen Dingen. Neue Kennungen: `dino_41` …, `node_49` …. Es wird nie etwas entfernt. Die neuen Einträge kommen wie alle anderen als `world:spawn_update` und in den `dynamicSpawns` der Weltdaten; der Browser meldet sie beim ersten Auftauchen an (`registerServerDino`/`registerServerNode`). Notausstieg: Umgebungsvariable `WORLD_GROWTH=false`.

## Glutregen

Täglich um 11:00 und 18:00 Uhr Weltzeit fallen eine Stunde lang Glutbrocken auf die Weltkarte. Entwurf: `docs/superpowers/specs/2026-12-24-glutregen-design.md`. Alle Zahlen stehen in `FIRE_RAIN` (`src/shared/fireRain.ts`), der Ablauf in `src/server/fireRain.ts`.

- **Weltstand:** `GET /api/v1/world/state` und `world:init` enthalten `fireRain` mit `active`, `startsAt`, `endsAt`, `nextStartsAt` und `chunks[]` (`id`, `xPct`, `yPct`, `takenUntil`). `takenUntil` fehlt, solange der Brocken frei ist. Das Verschwinden meldet der Server nicht: Freie Brocken gelten bis `endsAt`, vergebene bis `takenUntil`.
- **Losschicken:** `gather_start` wie bei einer Sammelstelle, `targetId` ist die Kennung des Brockens (`fire_…`). Wer zuerst losschickt, hat ihn sicher. Beute und alle Zeiten stehen sofort im Auftrag (`resolved: true`), die Bergung dauert für jeden 2 Minuten, der Feuerring bleibt bestehen. Fehlercodes: `no_chunk`, `chunk_taken`, `chunk_limit` (3 je Regen), sonst wie beim Sammeln.
- **Abholen:** `gather_collect`, auch nach dem Ende des Regens. Zählt für das Wochenziel „Sammeln“. Tempo-Items wirken auf Hin- und Rückweg.
- **Zähler** im Wirtschaftsbuch: `world.fireRain` mit `rainAt`, `chunks` (Brocken in diesem Regen), `ashDay` und `ash` (Vulkanasche an diesem Tag, höchstens 3, getrennt von den Expeditionen).
- **Schalter:** `FIRE_RAIN=off` schaltet ihn ab: Die Brocken verschwinden und `fireRain` fehlt im Weltstand, laufende Trupps bringen ihre Beute trotzdem. `FIRE_RAIN=now` lässt es zum Testen ab dem Serverstart ohne Pause regnen, im Livebetrieb ohne Wirkung. Auf den Live-Welten läuft er seit dem 25.12.2026 (vom Auftraggeber freigegeben). Zum Abschalten `FIRE_RAIN=off` in die Umgebungsdatei der Welt schreiben und den Dienst neu starten.
- **Startmeldung:** Zum Beginn schreibt der Server einmal in „Server Ereignisse“ (`fireRainStartMessage`), nach einem Neustart mitten im Regen nicht noch einmal.
- **Im Browser:** Regeln für Leiste, Fenster und Beute-Liste in `src/game/fireRainView.ts`, Fenster und Truppwahl in `src/game/fireRainMarkup.ts`, der Fels und sein Fall in `src/fireChunk3d.ts`, der Termin in `src/shared/eventCalendar.ts`. Angezeigt wird die Beute nach derselben Formel, die der Server bucht. Bindend ist immer der Auftrag vom Server.

## Dino-Höhlen (Freitagskampf und Kammern)

Jeden Freitag von 19:00 bis 19:30 Uhr Weltzeit (20:00 Uhr deutscher Winterzeit) kämpfen die Allianzen um die vier Höhlen im 2. Gebiet. Wer eine Höhle am längsten besetzt, dem gehört sie bis zum nächsten Kampf. Entwurf: `docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md`. Alle Zahlen stehen in `CAVE_BATTLE` (`src/shared/caveBattle.ts`), der Stand der Höhlen in `src/server/caves.ts`, Losschicken und Ankunft in `src/server/caveAttacks.ts`.

**Stand:** Kampf und Kammern sind auf dem Server und im Spiel fertig (Etappen 1 bis 4) und seit dem 25.12.2026 auf beiden Live-Welten an (vom Auftraggeber freigegeben). Der erste Kampf ist am ersten Freitag, an dem das 2. Gebiet offen ist: auf Welt 1 am 01.01.2027, auf Welt 2 am 08.01.2027, jeweils um 20:00 Uhr deutscher Zeit. Zum Abschalten auf einer Welt `DINO_CAVES=off` in ihre Umgebungsdatei schreiben und den Dienst neu starten.

- **Weltstand:** `GET /api/v1/world/state` und `world:init` enthalten `caves`, Änderungen kommen live als `world:caves`. Felder: `asOf`, `fight` (`startsAt`, `endsAt`; sonst `null`), `nextStartsAt`, `previousOwners` und `caves[]` mit `id` (`cave_north`, `cave_south`, `cave_west`, `cave_east`), `name`, `x`, `y`, `holder` (`null` = Wächter), `power`, `soldiers`, `capacity`, `standings` (Besetzungszeiten zum Zeitpunkt `asOf`) und `owner` (Besitzer bis zum nächsten Kampf). `week` ist der Beginn des laufenden oder letzten Kampfs, dazu gehört der Kammerstand. `easy: true` steht nur im Testmodus `CAVE_EASY` dabei. Spielerkennungen, Truppen einzelner Spieler und Mitgliederlisten stehen nicht darin. Die eigenen Trupps in den Höhlen liefert `GET /api/v1/world/pvp` als `garrisons` (`caveId`, `heroIds`, `troops`).
- **Angreifen oder verstärken:** `POST /api/v1/world/caves/attack` (nur mit Anmeldung, 30 Anfragen pro Minute): `{ caveId, heroIds, troops, acceptShieldLoss? }`. Sitzt die eigene Allianz drin, verstärkt der Trupp die Besatzung, sonst kämpft er. Antwort: `{ ok, attack: { attackId, arrivesAt, returnsAt, defenderName }, serverTimeMs }` oder `409` mit `code` und `error`: `no_cave`, `cave_closed` (kein Kampf), `locked` (Nebel), `no_ledger`, `no_alliance`, `bonfire` (unter Signalfeuer 6), `cave_limit`, `garrison_full`, `too_late` (käme erst nach dem Kampfende an), `shield_warning` (der Feuerring erlischt, mit `acceptShieldLoss: true` wiederholen), für den Trupp `invalid_troops`, `no_squad`, `invalid_heroes`, `march_size`, `busy`. Verstärken kostet den Feuerring nicht. Unterwegs steht der Trupp wie ein Angriff in `own` bei `GET /api/v1/world/pvp`, dazu `cave: { caveId, back }` (`back` = er kehrt um).
- **Allianz-Rallye:** `/rallies/start` mit einer Höhle als `target.targetId`. Beim Start und beim Beitritt gelten dieselben Voraussetzungen (`409` mit `code`). `too_late` prüft der Server beim Start, mit Sammelzeit und Marsch. Eine Rallye ohne Mitstreiter kämpft allein, wie am Vulkan. Kampfkraft und Verluste stehen in `battleResult`, Beute und Allianz-EP gibt es nicht. Kam es nicht zum Kampf, steht dort `missed: true`, und alle Mitstreiter finden den Grund im Postfach. Den Bericht schreibt nur der Server, für jeden Mitstreiter mit seinen eigenen Verlusten. In `participantOutcomes` steht dafür `reported: true`, damit der Browser keinen zweiten anlegt.
- **Ankunft:** Der Server wickelt Trupps und Rallyes alle 3 Sekunden in der Reihenfolge ihrer Ankunft ab und prüft die Voraussetzungen noch einmal. Wer nicht mehr hineindarf, kehrt ohne Kampf um. Wer gewinnt, bleibt bis zum Kampfende gebunden drin. Platz ist für die Rallye-Größe des Eroberers, höchstens 3 Helden je Spieler. Verlässt jemand die Allianz, geht sein Trupp nach Hause. Ist niemand mehr drin, stehen wieder die Wächter da, und die Zeit der Allianz bleibt gutgeschrieben.
- **Verluste** bucht der Server sofort: Bei einem Sieg der Angreifer kommen die Verluste beider Seiten ins Krankenzelt, bei voller Belegung auf den Friedhof (`capacity`). Bei einer Niederlage fallen 5 % der Verluste der Angreifer (`split`), die Verteidiger verlieren niemanden für immer (`infirmary`).
- **Grenze:** Eine Allianz darf eine Höhle besetzen und gewinnen, mit einer Höhle aus der Vorwoche zwei (`caveLimit`).
- **Auswertung:** Alle Zeiten absteigend, jede Höhle geht an die erste Allianz unter ihrer Grenze (`awardCaves`). Bei Gleichstand gewinnt, wer am Ende drin sitzt. Mit dem Besitzer merkt sich der Server die Mitglieder zu diesem Zeitpunkt, für den Zugang zu den Kammern. War er beim Kampfende aus, wertet er beim Start aus, gezählt wird nur bis 19:30 Uhr. Fällt ein Freitag ganz aus, behalten die Besitzer ihre Höhlen bis zum nächsten Kampf.
- **Meldungen** in „Server Ereignisse“: 10 Minuten vorher, zum Beginn und je gewonnener Höhle (`caveEventTexts`). Berichte im Postfach schreibt `src/server/caveReports.ts`, die Übersetzungen stehen in `src/shared/uiTextCaves.ts`.
- **Schalter:** `DINO_CAVES=off` schaltet die Höhlen ab, ebenso `ECONOMY_AUTHORITY=false`: `caves` fehlt dann im Weltstand, ein laufender Kampf endet ohne Sieger, die Besatzungen sind wieder daheim, und Trupps unterwegs kehren um. Nur zum Testen und im Livebetrieb ohne Wirkung: `CAVE_BATTLE=now` beginnt bei jedem Serverstart einen Kampf von 10 Minuten, der als neue Woche zählt, `CAVE_EASY=true` senkt Wächter und Kammern auf ein Hundertstel. Zum Mitkämpfen muss das 2. Gebiet offen sein (`WORLD_PHASE=2`).
- **Im Browser:** Was Schild und Fenster sagen, steht als reine Funktionen in `src/game/caveView.ts`, das HTML dazu in `src/game/caveMarkup.ts`. Die Besetzungszeit zählt der Browser ab `asOf` mit `gameNow()` weiter, höchstens bis `fight.endsAt`. Eigene Trupps in den Höhlen (`garrisons`) liegen in `state.caveGarrisons` und zählen als unterwegs. Der Termin steht im Eventkalender (`src/shared/eventCalendar.ts`). Fehlt `caves` im Weltstand oder liegt die Höhle im Nebel, gibt es weder Schild noch Fenster.

### Kammern

Bewohner, Beute und Rechnung stehen in `src/shared/dinoCaves.ts` (`DELVE`, `CHAMBERS`, `LOOT`, `BONES`), Zugang, Losschicken und Heimholen in `src/server/economyCaves.ts`.

- **Zugang:** Hinein darf, wer beim Kampfende Mitglied der Besitzer-Allianz war und es noch ist, vom Kampfende bis zum Beginn des nächsten Kampfs. `GET /api/v1/world/pvp` nennt dem Spieler seine offenen Höhlen als `openCaves` (Liste der Höhlen-Kennungen).
- **Losschicken:** `POST /api/v1/economy/command` mit `delve_start`: `targetId` = Höhle, `depth` = Kammer 1 bis 10, bis zu der der Trupp gehen soll, `expeditionId` = Marsch-Kennung, `itemIds` = Helden (höchstens 3, jede Rolle einmal), `huntTroops` = Soldaten (mindestens 1). Der Trupp beginnt hinter der letzten geräumten Kammer. Er kostet 25 Ausdauer und einen der 6 Marschplätze, der Feuerring bleibt. Zugang, Marschzeit (wie bei einem Angriff auf die Höhle) und Kampfkraft bestimmt der Server. Fehlercodes: `no_cave`, `locked` (Nebel), `cave_closed` (abgeschaltet, Kampf läuft oder kein Besitzer), `not_owner`, `joined_late`, `cave_busy` (eigener Trupp in dieser Höhle), `all_cleared`, `invalid_depth`, `duplicate`, `busy`, sonst wie bei der Jagd.
- **Auftrag:** Das Ergebnis steht beim Losschicken fest und liegt in `world.delves[]`: `caveId`, `fight` (zu dieser Woche zählt er), `from`, `to`, `reached` (letzte betretene Kammer), `victory`, `heroIds`, `troops`, `wounded`, `startedAt`, `arriveAt`, `leavesAt`, `returnAt`. In den Kammern vergeht 1 Minute je betretener Kammer. Bis zum Heimholen gelten Helden und Soldaten überall als unterwegs. Tempo-Items wirken auf Hin- und Rückweg.
- **Kampf:** Kammer für Kammer (`planDelve`, damit rechnet auch die Vorschau im Browser). Gleich stark ist sicher, halb so stark aussichtslos, dazwischen steigt die Chance gleichmäßig. Verwundete fehlen in der nächsten Kammer. Wer scheitert, bringt jeden vierten Soldaten verwundet heim. „Schildwall“ senkt die Verwundeten, die passende Heldenrolle bringt 4 % Stärke, beides wie bei der Jagd.
- **Heimholen:** `delve_collect` mit `expeditionId`, ab `returnAt` und genau einmal (`no_delve`, `not_ready`). Die Antwort enthält `delveCollected` mit dem Auftrag und `items`. Nach einem Sieg kommt die Beute in den Rucksack, und `world.chambers[Höhle]` steht auf `{ fight, cleared }`. Nach einem Fehlschlag gibt es nichts, früher Geräumtes bleibt. Heimholen geht auch, wenn die Höhle inzwischen zu ist.
- **Verwundete** kommen über den nächsten Abgleich ins Krankenzelt (`infirmary`, Kennung `delve:…`), auch bei vollen Betten. Niemand fällt.
- **Woche:** Ein Kammerstand gilt nur, solange `fight` zu `caves.week` passt (`clearedChambers`). Mit dem nächsten Kampf beginnen alle wieder in Kammer 1. Wochenziele zählen Höhlenzüge nicht.
- **Im Browser:** Alle Sätze und Zahlen (Leiste der Kammern, vorgeschlagene Tiefe, Aussicht, Beute, Verwundete, Rückkehr-Meldung) stehen als reine Funktionen in `src/game/chamberView.ts`, das HTML dazu in `src/game/chamberMarkup.ts`. Helden und Soldaten wählt man wie bei der Jagd (`huntPickerHtml`). `src/game/delveMarches.ts` macht aus `world.delves[]` Marschkarten und Linien, deshalb sind Trupps auch nach dem Neuladen und auf einem anderen Gerät zu sehen. Solange ein Trupp drin ist, zählt seine Uhr bis zum geplanten Ende: Ob er scheitert, zeigt erst die Umkehr. Heimgeholt wird von selbst, sobald `returnAt` erreicht ist, danach kommt die Meldung. `openCaves` fragt der Browser alle 10 Sekunden und gleich nach jedem Kampf ab. Bindend ist immer der Auftrag vom Server.

## Weltboss

Jedes Wochenende (Samstag 12:00 bis Sonntag 20:00 Weltzeit) kämpfen alle Spieler einer Welt gegen denselben T-Rex.
Regeln und alle Zahlen: `src/shared/worldBossRules.ts`, Ablauf: `src/server/worldBoss.ts`. Braucht das Server-Wirtschaftsbuch.

| Schnittstelle | Inhalt |
|---|---|
| `GET /api/v1/world/boss` | Fenster, Lebenspunkte, Schadensliste, eigene Trupps und übrige Angriffe |
| `POST /api/v1/world/boss/attack` | `{ heroIds, troops }`; Server prüft Signalfeuer, Angriffszahl, freie Helden und Soldaten |

Beide nur mit Anmeldung, höchstens 30 Anfragen je Minute. Die Lebenspunkte legt der Server bei Fensterbeginn aus den
Truppstärken der in den letzten 7 Tagen aktiven Spieler fest. Verwundete gehen ins Krankenzelt (höchstens 10 % der Betten
je Angriff, niemand fällt). Die Belohnung kommt nach Fensterende als Post über `pendingGifts`.

Umgebungsschalter: `WORLD_BOSS=off` schaltet ab. Nur außerhalb des Produktivbetriebs: `WORLD_BOSS=now` (oder `now:5` für
5 Minuten) holt den Boss sofort, mit 10 Sekunden Marschzeit.

## Der Stall und seine Begleiter

Gebäude ab Signalfeuer 15 (Stufen 1 bis 5 bei Signalfeuer 15/17/19/21/23). Regeln und alle Zahlen: `src/shared/companionRules.ts`,
Befehle: `src/server/economyCompanions.ts`, Stand: `ledger.companions`. Entwurf: `docs/superpowers/specs/2026-12-29-stall-begleiter-design.md`.

Alles läuft über `POST /api/v1/economy/command`. Der Server würfelt, zahlt aus dem Rucksack und prüft Stall-Stufe und Grenzen.

| Befehl | Inhalt |
|---|---|
| `companion_ration` | Tagesration, einmal je Welttag (UTC) |
| `companion_parcel` | Beute aus gewonnenen Boss-Rallyes abholen (liegt so lange in `companions.parcel`) |
| `companion_exchange` | 10 allgemeine Fragmente gegen 2 Trainingsmaterial |
| `companion_recruit` | 1 oder 10 Rekrutierungsscheine einlösen; Antwort nennt die Ergebnisse |
| `companion_unlock` | mit Fragmenten freischalten |
| `companion_train` | Stufen (Futter, ab Stufe 5 auch Trainingsmaterial), ab Stall-Stufe 2 höher |
| `companion_star` | nächstes Stern-Teil: Wie bei den Helden besteht ein Stern aus fünf Teilen (`starTier` 0 bis 4, Kosten `STAR_PART_FRAGMENTS`), neue Begleiter haben 0 Sterne; Stern 4 und 5 ab Stall-Stufe 5 |
| `companion_skin` | Fell: Aschefell ab 3, Glutfell ab 5 Sternen |
| `profile_hero` | Held im Profil wählen (`heroId`, nur freigeschaltete). Ohne Wahl zeigt das Profil den stärksten |
| `rally_auto` | Autobeitritt zu Rallyes, siehe „Autobeitritt zu Rallyes“ |
| `companion_active` | Begleiter wählen; Wechseln kostet nichts. Der erste freigeschaltete ist von selbst gewählt |
| `companion_skill` | Spezialfähigkeit des gewählten Begleiters einsetzen (seit 0.18.0 ein kleiner Zuschlag auf Zeit, `skill`; die besondere Stärke `trait` wirkt dauerhaft) |
| `companion_gear_craft`, `companion_gear_improve`, `companion_gear_reroll` | Ausrüstung herstellen und aufwerten, verbessern, Zusatzwert neu würfeln |

Der gewählte Begleiter (`companions.active`) wirkt auf alle Märsche des Spielers und auf die Verteidigung seines Dorfs. Der
Server liest ihn aus dem Buch (`activeCompanion`); Angaben des Browsers beim Losschicken gibt es nicht. Er wirkt in mehreren
Trupps zugleich. Bei einem Trupp steht der Bonus seit dem Losschicken fest (`CompanionMarchDTO`), bei der Verteidigung und bei
Besatzungen in Vulkan, Dinonest, Dino-Höhle und Allianz-Bauwerken zählt der Begleiter, der beim Kampf gewählt ist (die
Kampfkraft einer Besatzung an Vulkan, Nest und Höhle: beim Einrücken). Dort zählen 30 % der Letalität als Angriff, wie gegen Dinos.
Das Marschtempo steckt in `serverMarchSec` und im Tempo der Rallyes; der Weg zum Weltboss ist fest. Die Expeditionen aus dem
Späher-Posten sind keine Märsche und bekommen nichts.

Kampfberichte zeigen die Begleiter beider Seiten mit Stufe, Sternen und Ausrüstung (`src/shared/companionReport.ts`). Der Stand
wird beim Losschicken im Trupp gespeichert (`CompanionMarchDTO.look`), passt also immer zur Wirkung im Kampf. Er steht in
`combatDetail.attacker/defender.companion` (Sammelstelle) oder in `companions` am Brief (Siedlung, Bauwerk, Vulkan, Nest,
Dino-Höhle, Rallye), dort höchstens 6 je Seite, der eigene zuerst. Bei der Dinojagd steht er im Kampf-Log. Angezeigt wird er
von `companionReportHtml` und `FightCompanions.tsx`, die Daten werden vorher geprüft (geteilte Berichte).

Die Spezialfähigkeit wirkt nach `companion_skill` eine Stunde und ist 8 Stunden nach dem Einsetzen wieder bereit
(`skillReadyAt`). Boss-Rallyes legen höchstens fünfmal am Tag (UTC) und nur ab 100 eigenen Soldaten etwas ins Paket.

## Meldungen vom Gerät (`POST /api/v1/client/report`)

Nur mit Anmeldung, höchstens 10 je Minute. Körper: `kind` (`crash` = die Seite ist abgestürzt, `lost` = der Server war länger als 30 Sekunden weg, `gpu` = das Gerät hatte einer 3D-Ansicht die Grafik entzogen, `note` sagt welcher und wie sie zurückkam), `trail` (bis zu 40 letzte Schritte: angetippte Knöpfe ohne Beschriftung, Sichtbarkeit, Fehler), `note`, `durationMs`. Der Server kürzt alles und schreibt eine Zeile je Meldung in `data/client-reports.log` (ab 1 MB nach `.1` verschoben).

## Zufallsfunde und Quellen aller Gegenstände (seit 0.22.0)

Jeder Gegenstand aus `GIFT_ITEMS` muss ohne Shop erreichbar sein, `tests/playDrops.test.ts` prüft das. Ein neuer Gegenstand
ohne Quelle lässt den Test scheitern.

- **Jagd, Sammeln, Expeditionen:** Chancen und Tageslimit stehen in `PLAY_DROPS` (`src/shared/playDrops.ts`), gewürfelt wird auf
  dem Server: bei der Jagd beim Losschicken (nur mit Sieg), beim Sammeln bei der Ankunft (anteilig zur geholten Menge), bei
  Expeditionen beim Abholen. Der Zähler `playDrops` im Buch gilt je Tag (UTC) über alle drei Quellen zusammen.
  Er begrenzt auch Goldene Knochen aus diesen Quellen auf 8 am Tag (`PLAY_DROPS.perDay.goldenBones`, seit 0.32.0). Was darüber liegt, verfällt.
- **Erkundung:** feste Beute beim ersten Sieg jeder 5., 10. und 50. Stufe (`getExplorationStage`), nicht rückwirkend.
- **Wochenziele:** `items` und `weeklySpeedup` in `WEEKLY_TIERS`. **Weltboss:** `worldBossItems`, Zahlen in `WORLD_BOSS`.
- **Namens-Token:** einmalig ab Signalfeuer 5 (`NAME_TOKEN_GIFT`), beim Abgleich als Geschenk mit Brief. Der gemerkte Code in
  `giftCodes` verhindert ein zweites Mal.
