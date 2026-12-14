# Angriffe zwischen Spielern (PvP)

Freigegeben am 14.12.2026. Alles entscheidet der Server, der Browser zeigt nur an.

## Regeln

| Thema | Regel |
|---|---|
| Anfängerschutz | Unter Signalfeuer 6 kann man weder angreifen noch angegriffen werden |
| Tabu | Die eigene Allianz und Lager mit Feuerwall |
| Verteidigung | Alle Truppen zu Hause, die 3 besten freien Helden und die Barrikade, auch wenn der Spieler offline ist |
| Verluste Angreifer | Wie am Vulkan: Verwundete ins Krankenzelt, bei voller Belegung Tote |
| Verluste Verteidiger | Nur Verwundete, keine Toten |
| Beute | Bei Sieg ein Viertel von dem, was der Tresor nicht schützt, begrenzt durch die Tragkraft der überlebenden Truppen |
| Nach einer Niederlage | Der Verteidiger erhält 1 Stunde kostenlosen Feuerwall |
| Schild des Angreifers | Erlischt, sobald er angreift |
| Schild während eines Anmarschs | Die Angreifer kehren ohne Kampf um |
| Umzug des Verteidigers während des Anmarschs | Ebenfalls Umkehr ohne Kampf |
| Trupps | Angriffe zählen zu den 6 gleichzeitigen Märschen, die Marschgröße gilt wie überall |

## Etappen

| Nr. | Inhalt | Stand |
|---|---|---|
| 1 | Kampfregeln als reine Server-Rechnung (`src/shared/pvpRules.ts`, `src/server/pvpCombat.ts`, `tests/pvp.test.ts`) | fertig, noch nicht im Spiel angeschlossen |
| 2 | Angriff auf dem Server: Marsch, Ankunft, Verluste, Beute, Berichte (`src/server/pvpAttacks.ts`, `pvpReports.ts`, `tests/pvpAttacks.test.ts`) | fertig, im Spiel noch ohne Knopf |
| 3 | Oberfläche: Angriffsfenster, sichtbarer Marsch, Warnung beim Verteidiger | offen |
| 4 | Spähen auf den Server | offen |
| 5 | Spieltest mit zwei Browsern, Feinabstimmung | offen |

Später: Allianz-Angriffe auf Siedlungen, Verstärkung schicken, PvP-Rangliste.

## Ablauf auf dem Server

1. `POST /api/v1/world/pvp/attack` mit `{ targetUid, heroIds, troops }`: prüft Regeln und Truppen, bindet sie, löscht den eigenen Feuerwall.
2. Ankunft (Taktgeber alle 3 Sekunden): Verteidiger bekommt Verluste (`queueCasualties`), Abzug (`pendingDebits`) und Feuerwall; beide erhalten einen Bericht.
3. Heimkehr: Angreifer bekommt Verluste und Beute (`pendingCredits`), die Truppen sind wieder frei.

Laufende Angriffe stehen in der Weltdatei. War der Server aus, werden sie beim nächsten Takt nachgeholt.

## Offen für Etappe 3

- Angriffsfenster; Angriff und Verstärkung sind noch gesperrt (`src/shared/settlementActions.ts`).
- Der Browser weiß noch nicht, dass Truppen und Helden auf einem Angriff sind.
- Sichtbarer Marsch auf der Weltkarte, Warnung beim Verteidiger, Liste der eigenen Angriffe.
- Meldung bei Verlusten aus PvP: heute stünde dort „Vulkan-Verluste“.
- Tempo-Items wirken noch nicht auf Angriffe.
