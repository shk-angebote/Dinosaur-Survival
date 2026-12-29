# MASTERPLAN_ABGLEICH.md – Stand gegen den Masterplan

Stand: 28.12.2026, Branch `alpha-0.1`. Verglichen wurden die Abschnitte 2 bis 20 von `docs/MASTERPLAN.md` mit Code, Tests und Dokumenten. Der letzte Abgleich war vom 18.12.2026. Auf den Live-Welten läuft Version 0.12.5, alles aus Version 0.13.0 ist erst nach dem nächsten Einspielen live.

Ehrlich getrennt: **Fertig** · **Teilweise** · **Nicht vorhanden** · *nicht geprüft* = nur vermutet.

## 1. Gut oder weitgehend umgesetzt

| Masterplan | Stand | Anmerkung |
|---|---|---|
| Server als maßgebliche Instanz (4.2) | Fertig | Ressourcen, Bauen, Forschung, Truppen, Heilung, Jagd, Sammeln, Expeditionen, Höhlen, Helden, Ausrüstung, Handel, Shop-Käufe, Rallyes, Vulkan, PvP und Postfach rechnet oder speichert der Server. Auch Verwundete und Gefallene bucht er selbst. |
| Datenhaltung (4.3) | Weitgehend fertig | Welt in SQLite mit Backups (`sqlitePersistence.ts`), Postfach als Datei je Spieler. Firebase nur noch für die Anmeldung, Firestore gesperrt. Offen: eine gemeinsame Datenbank für mehrere Server. |
| Multiplayer (4.4) | Fertig | Eine gemeinsame Welt für alle, Live-Meldungen über WebSocket mit Wiederverbindung, Anfragelimits, Herkunftsprüfung. |
| Hosting (4.5) | Läuft | `play.dinosurvival.dpdns.org`, zwei Welten auf einem Server, Datensicherung bei jedem Update. Offen: automatische Überwachung, Ausfallplan, Kosten pro Spieler. |
| Charaktere und Server (6) | Weitgehend fertig | Gast und Google, Gast-Konto übertragbar, zwei Charaktere je Welt, Welten-Liste mit Zahl der eigenen Charaktere, Ansehen-Modus. Offen: Auswahl gleich beim Start, Google-Anmeldung vom iPhone-Startbildschirm (braucht ein eigenes Firebase-Projekt, siehe `docs/hosting.md`). |
| Siedlung, Wirtschaft, Wetter (7) | Fertig | Alle Gebäude mit echter Wirkung, serverseitig abgesichert. |
| Truppen und Krankenzelt (8, 8.1) | Fertig | Drei Truppentypen mit Stufen, Verwundete, Betten, Heilung. |
| PvP (8.2) | Weitgehend fertig | Angriffe auf Siedlungen und Allianz-Bauwerke, Spähen, Berichte, Warnung am Bildschirmrand. Offen: Verstärkung und Rallye gegen Siedlungen (gesperrt), Rückruf eines Angriffs, PvP-Rangliste. Siehe `docs/pvp.md`. |
| Rallyes (8.3) | Fertig, mit Einschränkung | Boss-Dinos, Dodo, Vulkan, Dinonester und Dino-Höhlen. Gegen Siedlungen gesperrt. |
| Dinos und Boss-Dinos (9, 9.2) | Fertig | Gemeinsame Dino-Welt mit acht Arten, Boss-Dinos nur per Rallye. Es fehlt der Weltboss mit Schadensrangliste (9.1). |
| Stall und Begleiter (9.3) | Fertig, vier Modelle vorläufig | Seit Patch 0.17.0: sechs Begleiter, Training, Sterne, Ausrüstung; ein gewählter Begleiter wirkt auf alle Märsche und die Verteidigung. Wolf, Bär, Mammut und Wildschwein haben einfache Platzhalter-Modelle. Begleiter laufen auf der Weltkarte nicht sichtbar mit. Es fehlen Event-Begleiter. |
| Allianzen (10) | Weit über den Plan | Ränge, Chat, Forschung mit Timer, Lager, Bauwerke, Dodonest, Handelsforum, Wappen. Beitrittsanfragen an geschlossene Allianzen und Mindestvoraussetzungen (Signalfeuer, Kampfkraft) seit Patch 0.14.0. Offen: Einladungen durch die Allianz. |
| Dodo-Jagd (11.1) | Fertig | Alle 47 Stunden, Schaden und Belohnung vom Server. |
| Kampf um den Vulkan (11.2) | Umgesetzt | Zeitplan, Besatzung, Rangliste der Besetzungszeit, Dinonester. Erster Kampf auf beiden Live-Welten am 13.02.2027, also dort noch nicht erlebt. |
| Eventkalender (11.5) | Fertig | Reiter „Kalender“ im Events-Fenster (`eventCalendar.ts`). |
| Weltkarte (12) | Fertig | Vier Gebiete mit Nebel und Phasen, Dinos, Bosse, Sammelstellen, Allianzgebiete, Märsche, Glutregen, vier Dino-Höhlen. Die Weltdichte wächst mit den Spielern. |
| Feuerring (12.2) | Fertig | |
| Sprachen (13) | Fertig | Oberfläche, Berichte und Server-Meldungen in 8 Sprachen, mit Prüftests. |
| Aufgaben und Einstieg (18) | Weitgehend fertig | „Nächstes Ziel“ mit 18 Schritten, drei Karten beim ersten Start, Tagesaufgaben, Wochenziele mit Belohnung, Freischaltung nach Signalfeuer-Stufe. |

## 2. Teilweise oder nur Ansätze

- **3D-Gebäude (5.2):** 11 von 16 Gebäuden haben ein eigenes Modell. Barrikade, Werkstatt und die drei Kasernen (Schleuderer, Keulenkrieger, Dinoreiter) bestehen noch aus einfachen Formen im Code. Heldenhöhle, Marktplatz, Lager und Spähposten haben ein Modell für alle Ausbaustufen.
- **Ranglisten (14):** sechs Listen auf dem Server (Kampfkraft, Allianz, Held, Held gesamt, Erkundung, Signalfeuer), dazu Schadensliste der Dodo-Jagd und Besetzungszeit am Vulkan. Es fehlen PvP, PvE und Weltboss.
- **Shop (15):** Saphir-Shop und Angebote laufen über den Server, aber ohne echte Bezahlung: Alles ist kostenlos (`SHOP_FREE`, für den Test gewollt). Einen Shop für Eventpunkte gibt es nicht.
- **Chat (13):** Weltchat und Allianzchat vorhanden, Chat-Übersetzung und private Nachrichten fehlen.
- **Leistung (19):** auf einem iPhone 13 gemessen, 57 Bilder pro Sekunde im Dorf (`docs/handy-leistung.md`). Ältere und günstige Handys sind *nicht geprüft*, eine sparsame Grafikstufe fehlt.
- **Siedlungsskins (7.1):** zwei gemalte Skins vorhanden (einer für den Feuerfürsten), Kauf und Bonus sind nicht festgelegt.
- **Schutz im Browser (19, Sicherheit):** Die Regel gegen eingeschleusten Code (Content-Security-Policy) blockiert seit dem 29.12.2026 auf dem Live-Server fremden Code (vorher Testmodus).
- **Ton (4.1):** kurze, im Browser erzeugte Töne für Tippen, Bauen, Treffer, Sieg, Niederlage, Horn und Ähnliches (abschaltbar). Musik und Umgebungsgeräusche fehlen.

## 3. Nicht vorhanden

- Weltboss-Event mit Schadensrangliste (9.1, 11.3) und PvP-Event (11.4).
- Chat-Übersetzung und private Nachrichten (13).
- Admin-Webseite (17): gebaut sind Anmeldung, Übersicht, Meldungen, Protokoll, Spieler sperren und stummschalten, Geschenke und Briefe an einen oder alle Spieler, Geschenkcodes, Ankündigungen, Events steuern, einzelne Dörfer und ganze Welten zurücksetzen (noch nicht live, siehe `docs/verwaltung.md`). Einen gesicherten Stand zurückholen geht nur von Hand.
- Introsequenz (16).
- Android, iOS, Steam (3): nur Browser.
- Echte Bezahlung (15).
- Mehr als ein Server-Rechner: Beide Welten laufen auf derselben Maschine (4.4, 4.5).

## 4. Empfohlene Reihenfolge (Empfehlung, nicht beschlossen)

1. Version 0.13.0 einspielen, danach die ersten echten Termine beobachten: 2. Gebiet und Boss-Dinos (Welt 1 am 30.12.2026, Welt 2 am 02.01.2027), Höhlenkampf (01.01. und 08.01.2027).
2. Allianz-Einladungen (Beitrittsanfragen gibt es seit Patch 0.14.0).
3. Weltboss samt Rangliste, dazu eine PvP-Rangliste.
4. Eigenes Firebase-Projekt für die Anmeldung vom iPhone-Startbildschirm und später für die Apps.
5. Sparsame Grafikstufe und Messung auf einem günstigen Android-Handy, danach Android.
6. Admin-Webseite.
7. Fünf fehlende Gebäudemodelle, Musik und Geräusche, Introsequenz.

## 5. Abweichungen vom Plan

- Vulkan-Besatzung, Dinonester, Dino-Höhlen, Glutregen, Boss-Dinos per Rallye und Allianz-Bauwerke gehen weiter als der Masterplan.
- Der Plan setzt die Plattformen (Android, iOS, Steam) und den Weltboss früher an als die bisherige Arbeit.
- Neue Spieler starten ohne Introsequenz, dafür mit Einsteiger-Karten und Ziel-Leiste.
