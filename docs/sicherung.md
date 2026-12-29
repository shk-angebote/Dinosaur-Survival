# Datensicherung außerhalb des Servers

Eingerichtet am 29.12.2026. Beide Welten liegen damit jeden Tag auch auf dem PC des Auftraggebers.

## So läuft es

1. **Server, jede Nacht um 04:30 Uhr:** `ashvale-paket.timer` packt beide Welten, die Postfächer und die Geschenkcodes in ein Paket (`/var/backups/ashvale`, die letzten 7 bleiben). Die Welten laufen dabei weiter.
2. **PC, jeden Tag um 12:00 Uhr:** Die Windows-Aufgabe „Ashvale Sicherung“ holt das neueste Paket nach `G:\Ashvale-Sicherung`. War der PC aus, holt sie es nach, sobald er wieder läuft und du angemeldet bist.
3. **Prüfung vor dem Ablegen:** Prüfsumme jeder Datei, beide Datenbanken, Zahl der Spieler und Allianzen. Ein kaputtes Paket wird nicht abgelegt und verdrängt kein altes.
4. **Aufbewahrung:** die letzten 30 Stände (einer je Tag) und der erste Stand jedes Monats für ein Jahr.

Im schlimmsten Fall fehlt rund ein Tag, bei länger ausgeschaltetem PC entsprechend mehr.

## Nachsehen, ob alles läuft

`G:\Ashvale-Sicherung\protokoll.txt` öffnen. Die letzte Zeile muss mit „OK“ beginnen und von heute oder gestern sein. „FEHLER“ oder „ACHTUNG“ bitte melden. Eine automatische Nachricht kommt über den Wächter „Sicherung“, siehe „Ausfallmeldung“.

Sofort eine Sicherung abholen (PowerShell):

```powershell
Start-ScheduledTask -TaskName 'Ashvale Sicherung'
```

## Was nicht im Paket ist

- **Geheime Einstellungen** (`ashvale.env`, `ashvale-w2.env`, Welten-Liste, Caddyfile). Sie liegen einmalig in `G:\Ashvale-Sicherung\geheim`. Ohne `GAME_SESSION_SECRET` werden alle Gast-Konten ungültig. Nach jeder Änderung auf dem Server dort erneuern. Nie in Git, nie verschicken.
- **Der Discord-Bot** (`/opt/translatorbot`), sein Programm und seine Daten.
- **Das Spiel selbst:** liegt auf GitHub.

## Welt wiederherstellen

**Nur ansehen (PC, ungefährlich):** Paket in einen leeren Ordner entpacken, zum Beispiel `C:\probe`, dann im Projektordner:

```powershell
$env:DATA_DIR='C:\probe\welt1'; $env:PORT='3121'; npm run dev
```

Danach das PowerShell-Fenster schließen, sonst gilt der Ordner weiter. So wurde das Paket am 29.12.2026 geprüft: 21 und 8 Dörfer, alle mit gleichem Namen und Ort wie live.

**Auf dem Server (nur mit Freigabe, ersetzt den heutigen Stand):**

```bash
systemctl stop ashvale-bots ashvale ashvale-w2
cd /opt/ashvale && D=$(date -u +%F-%H%M)
mv app/data data-ersetzt-$D && mv data-w2 data-w2-ersetzt-$D     # alten Stand aufheben, nie löschen
mkdir /root/zurueck && tar -xzf /root/ashvale-JJJJMMTT-HHMM.tar.gz -C /root/zurueck
node --no-warnings /usr/local/lib/ashvale-sicherung/sicherung.mjs pruefen /root/ashvale-JJJJMMTT-HHMM.tar.gz
cp -a /root/zurueck/welt1 app/data && cp -a /root/zurueck/welt2 data-w2
chown -R ashvale:ashvale app/data data-w2
systemctl start ashvale ashvale-w2 && sleep 14 && systemctl start ashvale-bots
```

Soll nur eine Welt zurück, nur deren Zeilen ausführen. Auf einem **neuen Server** zuerst `docs/hosting.md` abarbeiten und die Dateien aus `geheim` nach `/etc` legen.

## Ausfallmeldung

Zwei Wächter bei Healthchecks.io (kostenloses Konto des Auftraggebers) schicken eine E-Mail, wenn eine erwartete Meldung ausbleibt:

| Wächter | Meldet sich, wenn | Einstellung dort |
|---|---|---|
| Ashvale Server | eine der beiden Welten oder der ganze Server etwa 6 Minuten nicht antwortet | Period 1 Minute, Grace 5 Minuten |
| Ashvale Sicherung | 3 Tage lang keine gute Sicherung auf dem PC ankam | Period 1 Tag, Grace 2 Tage |

- **Server:** `ashvale-wache.timer` prüft jede Minute beide Welten über die öffentliche Adresse und meldet nur dann „alles gut“, wenn beide richtig antworten. Vorlagen in `deploy/wache/`, Meldeadresse in `/etc/ashvale-wache.env`.
- **PC:** Nach jeder guten Sicherung meldet das Abholprogramm an die Adresse in `G:\Ashvale-Sicherung\meldeadresse.txt`. Ohne diese Datei wird nichts gemeldet.
- **Welche Welt ist es?** Auf dem Server: `journalctl -u ashvale-wache -n 20`.
- **Längere geplante Pause:** vorher `systemctl stop ashvale-wache.timer` und den Wächter auf der Webseite mit „Pause“ anhalten, danach `systemctl start ashvale-wache.timer`.
- Die Meldeadressen nie in Git: Wer sie kennt, kann „alles gut“ vortäuschen.

## Technik

- Programm und Vorlagen: `deploy/sicherung/`, Tests: `tests/sicherung.test.ts`. Auf dem Server liegt das Programm in `/usr/local/lib/ashvale-sicherung`, auf dem PC in `G:\Ashvale-Sicherung\programm`. Ein Spiel-Update ändert beide nicht, nach Änderungen dort neu ablegen.
- Zugang: eigener Benutzer `ashvale-sicherung` mit eigenem Schlüssel (`~/.ssh/ashvale_sicherung`). Eingetragen ist er mit `restrict` und einem festen Befehl, der nur das neueste Paket ausgibt.
- Der Schlüssel hat kein Passwort, weil die Aufgabe ohne Eingabe laufen muss. Geht der PC verloren, auf dem Server `/var/lib/ashvale-sicherung/.ssh/authorized_keys` leeren.
