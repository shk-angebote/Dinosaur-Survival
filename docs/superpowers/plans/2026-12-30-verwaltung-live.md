# Plan: Verwaltung live einrichten

Stand 30.12.2026. Etappe 1 und 2 sind erledigt (0.19.0 live auf beiden Welten), die Verwaltung ist eingeschaltet, aber noch ohne Konto. Bedienung: `docs/verwaltung.md`, Server: `docs/hosting.md`.

**Ziel:** Die Verwaltung läuft unter `https://admin.dinosurvival.dpdns.org`, am PC und am Handy, für beide Welten. Zusätzliche Kosten: keine.

## Ausgangslage (geprüft)

- Der Server läuft auf `6b7a7f1` (0.18.0). Lokal warten 8 Commits, alle zur Verwaltung, keine neuen Pakete. Das Spiel selbst braucht sie auch: Sperren, Geschenke und Zurücksetzen stecken zum Teil im Spielserver und im Browser.
- 2,9 GB Speicher und 40 GB Platte sind frei, die Ports 3010 bis 3012 auch. Die Firewall lässt nur SSH, 80 und 443 durch. Das bleibt so.
- `PANEL_API_TOKEN` fehlt noch in beiden Einstellungen. Ohne ihn bleibt der neue Zugang der Welten aus.
- Die Adresse `admin.` gibt es noch nicht.
- `sicherung.mjs` auf dem Server ist noch die alte Fassung ohne `moderation.json` und `reset-sicherungen`.
- Lokal geprobt: Die Verwaltung startet im Livebetrieb-Modus, verweigert den Start ohne Schlüssel und weist Anfragen fremder Seiten ab.

## Entscheidungen

| Frage | Vorschlag | Warum |
|---|---|---|
| Von wo erreichbar? | öffentlich mit Passwort und Handy-Code | geht auch am Handy. Die Alternative (nur über einen SSH-Tunnel vom PC) ist noch strenger, aber ohne Handy und umständlich |
| Unter welchem Benutzer? | eigener Benutzer `ashvale-panel` | Spielserver und Bots kommen so nicht an Passwort-Prüfwert und Handy-Schlüssel, die Verwaltung nicht direkt an die Weltdateien |
| Wo liegt das Konto? | `/var/lib/ashvale-panel` | getrennt von Spiel und Updates |
| Konto in die tägliche Sicherung? | nein | der Handy-Schlüssel steht im Klartext darin. Geht es verloren, richtet man die Verwaltung neu ein. Spielstände sind nicht betroffen |

## Etappe 1: Vorbereiten (nur lokal, erledigt am 30.12.2026)

- [x] `deploy/ashvale-panel.service`: Benutzer `ashvale-panel` (ohne Gruppe `ashvale`), `EnvironmentFile=/etc/ashvale-panel.env`, `ExecStart=/usr/bin/node --import tsx panel/start.ts`, `Restart=always`, Härtung wie bei den Welten, zusätzlich `ProtectSystem=strict`, `StateDirectory=ashvale-panel` (Rechte 700), vom Spielordner nur das Programm sichtbar, ohne Welten und Sicherungen, Netz nur zum eigenen Rechner (`IPAddressDeny=any`, `IPAddressAllow=localhost`).
- [x] `deploy/ashvale-panel.env.example`: `NODE_ENV=production`, `TRUST_PROXY=1`, `PANEL_DATA_DIR=/var/lib/ashvale-panel`, `PANEL_WORLDS=Caldera 1=http://127.0.0.1:3011,Caldera 2=http://127.0.0.1:3012`, `PANEL_API_TOKEN` leer. Die Werte mit Leerzeichen in Anführungszeichen.
- [x] Caddy-Vorlage: eigener Block für die Adresse, nur `encode` und `reverse_proxy 127.0.0.1:3010`. Die Schutz-Kopfzeilen setzt die Verwaltung selbst.
- [x] `docs/hosting.md`: Einrichtung, Update mit drei Diensten statt zwei, Passwort oder Handy verloren (live: `/var/lib/ashvale-panel/konten.json`).
- [x] Patchnotiz 0.19.0 für das, was Spieler sehen: Geschenke und Briefe im Postfach, Ankündigungen.
- [x] Probe mit einer Kopie der echten Welten aus der täglichen Sicherung: Beide Welten starten mit dem neuen Stand, Zahl der Spieler und Allianzen bleibt gleich, alles in der Verwaltung sichtbar.
- [x] `npm run lint`, `npm test`, `npm run build`, Commit.

## Etappe 2: Spielstand einspielen (erledigt am 30.12.2026)

Beide Welten sind dabei kurz weg. Die Verwaltung bleibt noch aus.

- [x] Hochladen (`alpha-0.1`), beide Welten anhalten, Daten sichern und vergleichen, neuen Stand holen, bauen, starten. Ablauf wie bei den letzten Updates.
- [x] Neue `sicherung.mjs` einspielen, einmal packen und das Paket prüfen.
- [x] Prüfen: beide Welten antworten, Spielerzahl wie vorher, keine Fehler im Protokoll, keine ungewollten Neustarts.

**Zurück:** alten Stand `6b7a7f1` holen, bauen, starten. Die Datensicherung kommt nur zurück, wenn die Daten selbst beschädigt sind.

## Etappe 3: Verwaltung einschalten (eingeschaltet am 30.12.2026, Konto fehlt noch)

- [x] **Auftraggeber:** bei DigitalPlat einen A-Eintrag `admin` auf `45.145.224.145` anlegen, wie damals `play`.
- [x] Schlüssel direkt auf dem Server erzeugen, nie anzeigen: gleich in `/etc/ashvale.env`, `/etc/ashvale-w2.env` und `/etc/ashvale-panel.env` (alle nur für root lesbar). Dazu `PANEL_API_PORT=3012` für Welt 2.
- [x] Beide Welten neu starten, Benutzer und Dienst anlegen, Dienst starten. Prüfen: 3010, 3011 und 3012 lauschen nur auf `127.0.0.1`.
- [x] Caddyfile sichern, Block ergänzen, mit `caddy validate` prüfen, neu laden. Das Spiel läuft dabei weiter.
- [x] Von außen prüfen: https gültig, ohne Anmeldung kommt nichts heraus, Ports 3010 bis 3012 zu.
- [ ] **Auftraggeber:** Einrichtungscode mit einem Befehl selbst vom Server lesen, Handy-Code einrichten, Name und Passwort festlegen. Bis dahin kann niemand ohne diesen Code ein Konto anlegen.

**Zurück:** Caddy-Block entfernen, Dienst `ashvale-panel` ausschalten. Das Spiel merkt davon nichts.

## Etappe 4: Gemeinsam prüfen

- [ ] Übersicht zeigt beide Welten, auch am Handy.
- [ ] Ein kleines Geschenk an das eigene Dorf, eine Ankündigung auf Welt 2.
- [ ] Protokoll zeigt die Aktionen mit der richtigen Adresse.
- [ ] Neustart nach dem Zurücksetzen: an einer Wegwerf-Welt auf dem Server (eigener Dienst, eigener Ordner, von außen nicht erreichbar), danach wieder entfernen. **Nicht an den echten Welten.**
- [ ] Anleitung, Masterplan-Abgleich und Notizen auf „live“ stellen.

## Zeitpunkt (deutsche Zeit)

Nicht einspielen: täglich 12:00–13:00 und 19:00–20:00 (Glutregen), 30.12. um 17:25 (2. Gebiet in Welt 1), 01.01. 20:00–20:30 (erster Höhlenkampf), 02.01. ab 13:00 (erster Weltboss). Gut ist der Vormittag.

## Was offen bleibt

- Wer die Anmeldung mit Fehlversuchen flutet, kann sie für alle bremsen (höchstens 20 Versuche je Minute). Er kommt nicht hinein, aber du unter Umständen auch nicht. Wer schon angemeldet ist, arbeitet weiter, nur Welt zurücksetzen und zurückholen warten dann mit.
- Die Ausfallmeldung überwacht nur die Welten. Fällt die Verwaltung aus, startet sie von selbst neu, eine Mail kommt nicht.
- Die Dateien in `reset-sicherungen` löscht niemand automatisch. Sie stecken auch in jedem täglichen Paket.
- Vor echten Bezahlungen muss geklärt sein, was beim Zurücksetzen mit gekauften Saphiren passiert.
