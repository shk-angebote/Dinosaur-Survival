# Angriffe zwischen Spielern (PvP)

Freigegeben am 14.12.2026. Alles entscheidet der Server, der Browser zeigt nur an.

## Regeln

| Thema | Regel |
|---|---|
| Anfängerschutz | Unter Signalfeuer 6 kann man weder angreifen noch angegriffen werden |
| Tabu | Die eigene Allianz und Lager mit Feuerwall |
| Verteidigung | Alle Truppen zu Hause, die 3 besten freien Helden und die Barrikade, auch wenn der Spieler offline ist |
| Verluste Angreifer | Als Strafe fällt immer ein Teil: bis gleich stark die Hälfte der Verluste, danach weniger, ab fünffacher Überlegenheit niemand. Der Rest ins Krankenzelt, bei voller Belegung Tote |
| Verluste Verteidiger | Nur Verwundete, keine Toten. Die Barrikade senkt sie um 4 % plus 1 % je Stufe (Stufe 25: 29 %) |
| Beute | Bei Sieg ein Viertel von dem, was der Tresor nicht schützt, begrenzt durch die Tragkraft der überlebenden Truppen. Die Barrikade senkt die Beute um 5 % (Stufe 1) bis 41 % (Stufe 25) |
| Nach einer Niederlage | Der Verteidiger erhält 10 Minuten kostenlosen Feuerwall |
| Schild des Angreifers | Erlischt, sobald er angreift |
| Schild während eines Anmarschs | Die Angreifer kehren ohne Kampf um |
| Umzug des Verteidigers während des Anmarschs | Ebenfalls Umkehr ohne Kampf |
| Trupps | Angriffe zählen zu den 6 gleichzeitigen Märschen, die Marschgröße gilt wie überall |

## Etappen

| Nr. | Inhalt | Stand |
|---|---|---|
| 1 | Kampfregeln als reine Server-Rechnung (`src/shared/pvpRules.ts`, `src/server/pvpCombat.ts`, `tests/pvp.test.ts`) | fertig |
| 2 | Angriff auf dem Server: Marsch, Ankunft, Verluste, Beute, Berichte (`src/server/pvpAttacks.ts`, `pvpReports.ts`, `tests/pvpAttacks.test.ts`) | fertig |
| 3 | Oberfläche: Angriffsfenster, sichtbarer Marsch, Warnung beim Verteidiger | fertig |
| 4 | Spähen auf dem Server: echte Werte statt erfundener (`src/server/pvpScout.ts`, `tests/pvpScout.test.ts`) | fertig |
| 5 | Spieltest mit zwei Browsern, Feinabstimmung | offen |

Später: Allianz-Angriffe auf Siedlungen, Verstärkung schicken, PvP-Rangliste.

## Ablauf auf dem Server

1. `POST /api/v1/world/pvp/attack` mit `{ targetUid, heroIds, troops }`: prüft Regeln und Truppen, bindet sie, löscht den eigenen Feuerwall.
2. Ankunft (Taktgeber alle 3 Sekunden): Verteidiger bekommt Verluste (`queueCasualties`), Abzug (`pendingDebits`) und Feuerwall; beide erhalten einen Bericht.
3. Heimkehr: Angreifer bekommt Verluste und Beute (`pendingCredits`), die Truppen sind wieder frei.

Laufende Angriffe stehen in der Weltdatei. War der Server aus, werden sie beim nächsten Takt nachgeholt.

## Im Spiel

- Fremde Siedlung auf der Weltkarte antippen, „Angreifen“, Helden und Truppen wählen. Die Heldenwahl bestimmt, wie viele Soldaten mitkommen dürfen.
- Der Marsch ist als Karte unten und als Linie auf der Weltkarte zu sehen.
- Der Verteidiger sieht oben eine rote Warnung mit Restzeit.
- Nach dem Kampf bekommen beide einen Bericht im Postfach.

## Zurückrufen

- Solange der Trupp auf dem Hinweg ist, kehrt er auf Wunsch um (Trupp auf der Karte antippen oder „Zurück“ an der Marschkarte). Gilt für Siedlungen, Allianz-Bauwerke und Dino-Höhlen, nicht für Spähtrupps, Vulkan und Rallyes.
- Kostet ein Rückruf-Horn. Nur wer keins hat, zahlt 80 Saphire (`src/shared/marchRecall.ts`).
- Der Heimweg dauert so lange wie der Weg bis zur Umkehr. Ein durch den Angriff erloschener Feuerring kommt nicht zurück.
- Befehl `attack_recall`, Regeln in `recallAttack` (`src/server/pvpAttacks.ts`).

## Beschleunigen

- Marsch-Tempo 25 % und 50 % wirken auf Hin- und Rückweg eines Angriffs (Siedlungen, Allianz-Bauwerke, Dino-Höhlen), auch mehrmals hintereinander. Nicht auf Spähtrupps.
- Der Verteidiger wird dadurch kürzer vorgewarnt. Seine Warnung zeigt sofort die neue Ankunftszeit.
- Auf dem Hinweg wird nur der Hinweg kürzer, der Heimweg dauert wie geplant. Regeln in `boostAttack` (`src/server/marchBoost.ts`).

## Spähen

- Kostet 20 Fleisch und den eigenen Feuerwall. Der Spähtrupp ist schneller als ein Heer und belegt einen Marschplatz.
- Der Bericht zeigt den Stand bei der Ankunft: freie Truppen, die 3 besten freien Helden, Verteidigungskraft (mit Barrikade), Signalfeuer und die höchstens erbeutbaren Rohstoffe.
- Der Ausgespähte wird gewarnt: gelb blinkender Bildschirmrand, gelbe Leiste mit Restzeit und Hinweis. Bei einem echten Angriff blinkt der Rand rot (Angriff hat Vorrang). Der Server meldet den Spähtrupp in `incoming` mit `scout: true`. Anfängerschutz verhindert das Spähen nicht, ein Feuerwall schon.

## Noch nicht enthalten

- Verstärkung und Rallye gegen Siedlungen bleiben gesperrt.

## Allein ausprobieren (Testschalter)

Ein neuer Zweitspieler steht unter Anfängerschutz. Zum Testen den Server so starten (PowerShell):

```powershell
$env:PVP_TEST_NO_PROTECTION="true"; npm run dev
```

Der Schalter wirkt nicht im Produktivbetrieb (`NODE_ENV=production`). Ohne ihn gelten wieder die normalen Regeln (neues PowerShell-Fenster oder `$env:PVP_TEST_NO_PROTECTION=""`).

## Angriffe auf Allianz-Bauwerke (Totem, Hauptstützpunkt, 2. HQ)

Entschieden am 19.12.2026. **Stand: Etappe 1 (Regeln), 2 (Server) und 3 (Oberfläche) fertig; Zweispieler-Test steht aus.**

| Thema | Regel |
|---|---|
| Wer darf angreifen | Jeder Spieler mit Allianz ab Signalfeuer 6, einzeln oder später auch per Rallye. Die eigene Allianz ist tabu. |
| Angrenzen | Mindestens ein eigenes Allianzfeld (HQ, 2. HQ oder Totem) muss das Zielfeld berühren oder überlappen (`isAdjacentToAlliance`). |
| Verteidigung | Die Besatzung des Bauwerks: Summe ihrer Kampfkraft, dazu +15 % je Stufe Basalt-Zitadelle und +1 % je Allianz-Level ab 2. Keine Barrikade, kein Feuerring. Leere Besatzung = Angreifer gewinnt. |
| Kampf | Wie bei Siedlungen (±10 % Glück, Verluste über `lossRates`). Verteidiger-Verluste sind nur verwundet. Der Angreifer verliert wie bei Siedlungen einen Teil seiner Verluste endgültig. |
| Schaden | Bei Sieg `1,5 %` der Kampfkraft der überlebenden Angreifer als HP-Abzug (`SIEGE_DAMAGE_PER_POWER`), höchstens die vorhandene HP. Bei Niederlage kein Schaden. Bei 0 HP ist das Bauwerk zerstört. |
| Reparatur | Besatzungs-Soldaten stellen 1 HP je 1.000 Soldaten-Sekunden wieder her (wie beim Bau). Ein zerstörtes Bauwerk ist weg. |
| Beute | Keine. |
| Höchste HP | Totem 10.800, HQ 36.000, 2. HQ 108.000 (`structureHpMax`). |

Dateien: `src/shared/structureSiege.ts` (Prüfung, Angrenzen, HP, Verlustverteilung auf Trupps), `src/server/structureSiege.ts` (Kampf), `tests/structureSiege.test.ts`.

Etappe 2 (Server), `src/server/structureAttacks.ts`, `structureReports.ts`:
- Der Angriff läuft in derselben Liste wie Siedlungs-Angriffe (`worldStore.pvpAttacks`, Eintrag mit `structure`, `defenderUid = structure:<allianceId>`). Marsch, Bindung der Soldaten, Heimkehr und Verluste des Angreifers sind dieselben wie bei Siedlungen. Der Angreifer verliert wie dort seinen Feuerring.
- Bei der Ankunft wird alles neu geprüft (Bauwerk steht noch, nicht verlegt, Allianz, Signalfeuer, Angrenzen); sonst Abbruch ohne Kampf.
- Verteidigt wird mit den Trupps, die schon im Bauwerk angekommen sind. Ihre Kampfkraft kommt aus dem Wirtschaftsbuch des jeweiligen Spielers. Verluste verteilen sich anteilig, die Trupps werden kleiner, die Verwundeten kommen ins Krankenzelt ihres Besitzers.
- HP stehen als `hp`/`hpAt` am Bauwerk (fehlt = unbeschädigt). Die Reparatur wird bei jedem Angriff bis zur Ankunft nachgerechnet und dann festgeschrieben.
- Zerstört: Es verschwindet nur das getroffene Bauwerk. Das zweite HQ steht eigenständig (auch ohne Hauptstützpunkt) und lässt sich nur im 2. Gebiet (Phase 2) bauen. Totems bleiben immer stehen. Hängt ein Totem nicht mehr über eine Kette berührender Felder am HQ oder zweiten HQ (`activeTotems`), ist es **inaktiv** (`inactive` am Totem, vom Server beim Normalisieren gesetzt): Es besitzt keine Sammelstellen mehr, und neue Totems können nicht daran anschließen. Wird die Verbindung wieder hergestellt (z. B. HQ neu gebaut), ist es sofort wieder aktiv. In der Allianz-Übersicht steht „Inaktiv“, auf der Karte ist das Feld grau. Der Abbau durch den Anführer folgt denselben Regeln (nur das gewählte Gebäude verschwindet, 50 % Rückerstattung nur für dieses Gebäude). Besatzungen des zerstörten Bauwerks laufen heim.
- Berichte: Angreifer, jeder Spieler mit Trupp im Bauwerk, dazu ein Hinweis im Allianz-Chat und in der Aktivitätsliste.

Etappe 3 (Oberfläche, `gameRuntime.js`): Das Bauwerk-Fenster auf der Weltkarte zeigt für alle die echten HP (mit Reparatur), die Soldaten im Bauwerk und „Inaktiv“. Fremde Bauwerke haben den Knopf „Bauwerk angreifen“ (nur mit Allianz, nur wenn das eigene Gebiet angrenzt); er öffnet dieselbe Helden-/Soldatenwahl wie beim Trupp-Entsenden, mit Marschzeit, und fragt vor dem Verlust des Feuerrings nach. Die Verteidiger-Allianz wird über `GET /api/v1/world/pvp` gewarnt: Jedes Mitglied bekommt den Angriff in `incoming` (mit `structure`), die rote Leiste und der Hinweis erscheinen wie bei Siedlungen.

Etappen: 1 Regeln (fertig) · 2 Server (fertig) · 3 Oberfläche (fertig) · 4 Zweispieler-Test und Feinabstimmung der Zahlen.

## Verluste des Verteidigers (Stand 19.12.2026)

Gefunden im Zweispieler-Test: Selbst ein Angriff mit einem einzelnen Soldaten verwundete den Verteidiger (Mindestverlust von 6 %). Jetzt wird die Verlustquote des Verteidigers mit `min(1, Angreifer-Kraft / Verteidiger-Kraft)` multipliziert (`resolvePvp` in `pvpCombat.ts`). Gleich starke oder stärkere Angreifer wirken wie vorher; Vulkan-Kämpfe sind nicht betroffen.

## PvP-Rangliste

Monatsrangliste (Weltzeit) für Kämpfe um Siedlungen. Regeln und Zahlen: `src/shared/pvpRanking.ts`.

- Gewonnener Angriff: 100 Punkte mal Stärkeverhältnis (Gegner / eigene Kampfkraft), höchstens 200.
- Gewonnene Verteidigung: 60 Punkte mal Verhältnis, höchstens 120.
- Gegner unter halber Kampfkraft: 0 Punkte.
- Dasselbe Paar zählt höchstens einmal in 24 Stunden (in beide Richtungen), im Monat mit 100 %, 50 %, 25 %, danach nichts.
- Höchstens 10 gewertete Siege je Spieler und Tag. Der eigene zweite Charakter zählt nie.
- Angriff zählt nur, wenn mindestens 25 % der Soldaten des Verteidigers zu Hause waren; Verteidigung nur gegen
  einen Angriff mit mindestens der halben Verteidigungsstärke.
- Keine Belohnung. Die drei Besten des Vormonats bleiben sichtbar.
