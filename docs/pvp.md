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

## Etappen

| Nr. | Inhalt | Stand |
|---|---|---|
| 1 | Kampfregeln als reine Server-Rechnung (`src/shared/pvpRules.ts`, `src/server/pvpCombat.ts`, `tests/pvp.test.ts`) | fertig, noch nicht im Spiel angeschlossen |
| 2 | Angriff auf dem Server: Marsch, Ankunft, Verluste, Beute, Berichte | offen |
| 3 | Oberfläche: Angriffsfenster, sichtbarer Marsch, Warnung beim Verteidiger | offen |
| 4 | Spähen auf den Server | offen |
| 5 | Spieltest mit zwei Browsern, Feinabstimmung | offen |

Später: Allianz-Angriffe auf Siedlungen, Verstärkung schicken, PvP-Rangliste.

## Zu beachten für Etappe 2

- Verluste werden über `queueCasualties` vorgemerkt und erst beim nächsten Abgleich abgezogen. `awayTroops` zählt sie schon mit.
- Die Beute wird beim Verteidiger im Server-Buch abgezogen und beim Angreifer über `pendingCredits` gutgeschrieben.
- Angriff und Verstärkung bleiben bis Etappe 3 gesperrt (`src/shared/settlementActions.ts`).
