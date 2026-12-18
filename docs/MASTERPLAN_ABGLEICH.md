# MASTERPLAN_ABGLEICH.md – Stand gegen den Masterplan

Stand: 18.12.2026, Branch `alpha-0.1` (Commit `b53a7a2`). Verglichen wurden die Abschnitte 2 bis 20 von `docs/MASTERPLAN.md` mit Code, Dateien und Commits. Das Spiel wurde dafür nicht neu durchgespielt.

Ehrlich getrennt: **Fertig** · **Teilweise** · **Nicht vorhanden** · *nicht geprüft* = nur vermutet.

## 1. Gut oder weitgehend umgesetzt

| Masterplan | Stand | Anmerkung |
|---|---|---|
| Server als maßgebliche Instanz (4.2) | Fertig, mit Lücken | Ressourcen, Bauen, Forschung, Truppen, Jagd, Sammeln, Expeditionen, Helden, Ausrüstung, Handel, Shop-Käufe, Rallyes, Vulkan und Boss-Dinos rechnet der Server. Offen: Verwundete/Gefallene teils noch im Browser, Postfach nur im Browser. |
| Datenhaltung (4.3) | Teilweise | Welt in SQLite mit Backups (`sqlitePersistence.ts`). Firebase nur noch für die Anmeldung, Firestore gesperrt. Offen: Datenbank für viele Server und Welten. |
| Hosting (4.5) | Läuft | `play.dinosurvival.dpdns.org`, Datensicherung bei jedem Update. Offen: Monitoring, Ausfallplan, Kosten pro Spieler. |
| Weltkarte (12) | Weitgehend fertig | Vier Gebiete mit Nebel und Phasen, Dinos, Boss-Dinos, Sammelstellen, Allianzgebiete, Märsche. |
| Feuerring (12.2) | Fertig | |
| PvP (8.2) | Teilweise | Siedlungs-Angriffe, Spähen, Berichte, Verwundete auf dem Server. Neu: Angriffe auf Allianz-Bauwerke (`docs/pvp.md`). Offen: Zweispieler-Test, Rallye und Verstärkung gegen Siedlungen (gesperrt), PvP-Rangliste. |
| Rallyes (8.3) | Fertig, mit Einschränkung | Server-Ergebnis für Boss-Dinos, Vulkan, Nester. Gegen Siedlungen gesperrt. |
| Dinos und Boss-Dinos (9, 9.2) | Fertig | Gemeinsame Dino-Welt, Boss-Dinos nur per Rallye. Es fehlt der Weltboss mit Schadensrangliste (9.1). |
| Allianzen (10) | Weit über den Plan | Ränge, Chat, Forschung mit Timer, Lager, Bauwerke, Handelsforum, Wappen. |
| Kampf um den Vulkan (11.2) | Umgesetzt | Zeitplan, Besatzung, Rangliste der Besetzungszeit, Nester. |
| Ranglisten (14) | Teilweise | Sechs Listen auf dem Server: Kampfkraft, Allianz, Held, Held gesamt, Erkundung, Signalfeuer. Es fehlen PvP, PvE, Weltboss, Event. |
| Shop (15) | Teilweise | Saphir-Shop und Angebote über den Server, aber ohne echte Bezahlung (`SHOP_FREE`). Eventpunkte-Shop nicht gefunden. |
| Sprachen und Chat (13) | Teilweise | Oberfläche in 8 Sprachen mit Prüftest, Weltchat und Allianzchat. Es fehlen Chat-Übersetzung und private Nachrichten. |
| Siedlung, Wirtschaft, Wetter (7) | Fertig | Serverseitig abgesichert. |

## 2. Teilweise oder nur Ansätze

- **3D-Gebäude (5.2):** etwa 12 Modelle (Signalfeuer, Hütte, Jäger, Holz, Stein, Friedhof, Marktplatz, Lager, Späher, Heldenhöhle) plus Dinos und Nest. Ob jedes Gebäude ein Modell hat, ist *nicht geprüft*. Handy-Leistung nicht gemessen (Aufgabe 14, `docs/GRAPHICS_AUDIT.md`).
- **Siedlungsskins (7.1):** gemalte Skins vorhanden; Balance und Kauf nicht geklärt.
- **Aufgaben (18):** tägliche Aufgaben (`dailyTasks`) vorhanden.

## 3. Nicht vorhanden

- Mehrere Charaktere pro Account, Serverauswahl (Abschnitt 6, Aufgabe 13).
- Tutorial, schrittweise Freischaltung, Missionen (18).
- Dodo-Jagd, Weltboss-Event, PvP-Event, Eventkalender (11.1, 11.3 bis 11.5).
- Chat-Übersetzung, private Nachrichten (13).
- Admin-Webseite (17): nur die interne Bot-Schnittstelle für Geschenkcodes.
- Introsequenz (16).
- Android, iOS, Steam (3): kein Capacitor/Electron/Tauri, nur Browser.
- Skalierung auf mehrere Server und Welten (4.4, 4.5).

## 4. Empfohlene Reihenfolge (Empfehlung, nicht beschlossen)

1. Zweispieler-Test der Bauwerk-Angriffe, Zahlen feinjustieren (Etappe 4 in `docs/pvp.md`).
2. Charakter- und Serverauswahl (Aufgabe 13), Voraussetzung für Crossplay.
3. Weltboss samt Eventsystem und Eventkalender (Phase 5).
4. Tutorial und Onboarding.
5. Admin-Webseite.
6. Mobile Leistung messen (Aufgabe 14), danach Android.

## 5. Abweichungen vom Plan

Vulkan-Besatzung, Nester, Boss-Dinos per Rallye und Allianz-Bauwerke gehen weiter als der Masterplan. Der Plan setzt Charaktere, Events und Plattformen früher an als die bisherige Arbeit.
