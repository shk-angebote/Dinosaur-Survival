# Hosting (Anleitung vom 12.12.2026, vServer inzwischen gebucht und eingerichtet)

**Stand 16.12.2026:** Das Spiel ist erreichbar unter https://play.dinosurvival.dpdns.org. Beim Prüfen lieferte der Server die neuen 3D-Dateien (z. B. `/assets/models/village/bonfire_A.glb`) noch nicht aus, sondern die Startseite: Die Seite dort ist also älter als der Stand auf `alpha-0.1`. Zum Aktualisieren der Abschnitt "Update einspielen" weiter unten.

## So ist der Server eingerichtet (17.12.2026)

- vServer (Prepaid, Standort Offenbach), Ubuntu 24.04, 4 Kerne, 4 GB RAM, 50 GB. Laufzeit im Auge behalten.
- Node 24, Caddy 2.6.2, Firewall `ufw` (nur SSH, 80, 443). Spiel unter `/opt/ashvale/app` (Branch `alpha-0.1`),
  Dienst `ashvale`, Geheimnis in `/etc/ashvale.env`.
- Adresse `play.dinosurvival.dpdns.org` (DNS bei DigitalPlat, A-Eintrag `play`), Ersatz ist der Hostname des Anbieters.
  Beide stehen in `/etc/caddy/Caddyfile`. `dinosurvival.dpdns.org` (alte Live-Seite) ist unverändert.
- Firebase (Projekt `nice-symbol-kflln`): Die Adresse ist unter Authorized domains eingetragen, Google ist aktiviert.
  Anmeldung geht am PC und in Safari.
- **Offen:** Vom iPhone-Home-Bildschirm gestartet, schlägt die Google-Anmeldung fehl ("The requested action is invalid"). In Safari und am PC funktioniert sie.
  - **Ursache (Stand 18.12.2026):** In der Home-Bildschirm-App blockiert Safari die Anmelde-Seite unter `nice-symbol-kflln.firebaseapp.com`. Der übliche Weg wäre: `authDomain` auf die eigene Domain setzen, `/__/auth/*` in Caddy an Firebase durchreichen, im OAuth-Web-Client die Weiterleitungs-URI `https://play.dinosurvival.dpdns.org/__/auth/handler` eintragen und `signInWithRedirect` nutzen.
  - **Blockiert:** Das Projekt `nice-symbol-kflln` wird von AI Studio verwaltet. Das Konto des Auftraggebers hat dort nur Einzelrollen (kein Inhaber/Bearbeiter) und darf die OAuth-Einstellungen nicht öffnen (`oauthconfig.testusers.get` fehlt). Der Eintrag der Weiterleitungs-URI ist daher nicht möglich.
  - **Umweg ohne Programmierung:** Das Symbol so anlegen, dass es Safari öffnet: In Safari „Teilen“, „Zum Home-Bildschirm“ und dort „Als Web-App öffnen“ ausschalten (seit iOS 26 ist es von allein an). Dann klappt die Google-Anmeldung.
  - Im Spiel steht beim Antippen von „Mit Google anmelden“ jetzt ein Hinweis statt der englischen Fehlerseite (`src/shared/signInProblem.ts`).
  - **Ablauf mit eigenem Projekt:** 1. Firebase-Projekt anlegen, Google-Anmeldung einschalten, Adressen eintragen. 2. Werte in `firebase-applet-config.json` tauschen (Browser und Server lesen dieselbe Datei), `authDomain` auf die eigene Domain. 3. Weiterleitungs-URI im OAuth-Client eintragen, `/__/auth/*` in Caddy durchreichen, Schutzregel (`frame-src`) anpassen. 4. Spielstände zuordnen: Dasselbe Google-Konto hat im neuen Projekt eine **neue Kennung**. Ohne Zuordnung wären alle Google-Dörfer weg.
  - **Lösung später:** Eigenes Firebase-/Google-Cloud-Projekt des Auftraggebers anlegen (größerer Umbau: neue Anmeldedaten, Spielstände dem neuen Konto zuordnen; nur nach Freigabe). Bis dahin: Safari oder Gast-Anmeldung.

## Empfehlung

Alles auf **einem** vServer bei ZAP-Hosting: Der Server liefert Spielseite, API und WebSocket unter einer Adresse. Davor sitzt
Caddy für HTTPS. Die Live-Seite auf GitHub Pages bleibt vorerst unverändert.

Die Alternative (Seite bleibt auf GitHub Pages, nur der Server auf dem vServer) braucht zusätzlich `VITE_API_BASE_URL`,
`ALLOWED_ORIGINS` und einen Umbau des GitHub-Ablaufs. Mehr Teile, kein Vorteil für die Testphase.

## Angebot (von zap-hosting.com/de/vps-hosting gelesen, vor dem Buchen neu prüfen)

| Laufzeit (4 Kerne, 8 GB, 80 GB) | Preis |
|---|---|
| 3 Tage | 1,62 € (verlängert sich alle 3 Tage) |
| 30 Tage | 8,99 € |
| 90 Tage | 24,27 € |
| 365 Tage | 82,03 € |
| Lifetime | 98,89 € |

- Es gibt auch 4 GB / 2 Kerne / 60 GB, dessen Preis die Seite ohne Auswahl nicht zeigt. Für den Test reicht das.
- Laut Seite: jederzeit kündbar, tägliches Backup und eine IPv4-Adresse inklusive, Standort Frankfurt / Eygelshoven.
- Nicht auf der Seite gefunden: ob der Preis Mehrwertsteuer enthält, Datenvolumen, Verlängerung bei 30 Tagen und länger.
- **Empfehlung:** 30 Tage. Lifetime erst, wenn der Betrieb ein paar Wochen gut lief.
- Andere Anbieter habe ich nicht verglichen.

## Was du selbst tun musst (nächste Woche)

1. vServer buchen: Ubuntu 24.04, Standort Deutschland. Zugangsdaten nur bei dir behalten.
2. Adresse festlegen (z. B. eine Unteradresse deiner Domain) und per DNS-Eintrag (A-Eintrag) auf die IP des Servers zeigen.
3. Den Branch `alpha-0.1` auf GitHub hochladen. Das ändert die Live-Seite nicht, sie wird nur bei `main` neu gebaut:
   `git push origin alpha-0.1`
4. In der Firebase-Konsole unter Authentication → Settings → Authorized domains die neue Adresse eintragen
   (sonst geht die Google-Anmeldung nicht).

## Einrichtung auf dem Server (als root, Ubuntu)

```bash
# Grundausstattung, Node 24 und Caddy
apt update && apt upgrade -y
apt install -y git curl ufw caddy
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt install -y nodejs

# Firewall: nur SSH und Web. Port 3000 bleibt von außen zu.
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable

# Spiel holen und bauen (bei privatem Repository fragt git nach einem Zugriffstoken)
useradd --system --create-home --home-dir /opt/ashvale ashvale
sudo -u ashvale git clone -b alpha-0.1 https://github.com/shk-angebote/Dinosaur-Survival.git /opt/ashvale/app
cd /opt/ashvale/app
sudo -u ashvale npm install --legacy-peer-deps
sudo -u ashvale npm run build

# Einstellungen und Geheimnis
cp deploy/ashvale.env.example /etc/ashvale.env
sed -i "s/^GAME_SESSION_SECRET=.*/GAME_SESSION_SECRET=$(openssl rand -hex 32)/" /etc/ashvale.env
chmod 600 /etc/ashvale.env

# Dienst und HTTPS
cp deploy/ashvale.service /etc/systemd/system/
sed -i "s#^WorkingDirectory=.*#WorkingDirectory=/opt/ashvale/app#" /etc/systemd/system/ashvale.service
cp deploy/Caddyfile /etc/caddy/Caddyfile
nano /etc/caddy/Caddyfile      # eigene Adresse eintragen
systemctl daemon-reload
systemctl enable --now ashvale
systemctl reload caddy
```

Prüfen: `systemctl status ashvale`, Protokoll mit `journalctl -u ashvale -n 50`, im Browser `https://deine-adresse`.

## Update einspielen

```bash
cd /opt/ashvale/app
cp -a data ../data-sicherung-$(date +%F)
sudo -u ashvale git pull
sudo -u ashvale npm install --legacy-peer-deps
sudo -u ashvale npm run build
systemctl restart ashvale
```

## Gut zu wissen

- **Neue Welt:** Der Server beginnt leer, und im Produktivbetrieb wird nur ein frischer Startstand übernommen. Dein lokaler
  Testfortschritt bleibt auf deinem PC.
- **Sicherung:** `/opt/ashvale/app/data` (Welt 1) und `/opt/ashvale/data-w2` (Welt 2) sind die gesamte Spielwelt. Eine Kopie kommt täglich auf den PC, Ablauf und Wiederherstellung in `docs/sicherung.md`.
- **Geheimnis:** `GAME_SESSION_SECRET` nicht ändern, sonst werden alle Gast-Konten ungültig.
- **Vor fremden Spielern:** Die Welt liegt in einer Datei (höchstens 500 Spielstände), eine Datenbank ist noch offen
  (Aufgabe 5b). Gruppenangriffs-Truppen, Verluste und Marschzeiten prüft der Server noch nicht.
- **Firestore-Regeln:** `firestore.rules` erst veröffentlichen, wenn die alte Live-Seite abgelöst ist.

## Mehrere Welten (Stand 19.12.2026)

**Live seit 19.12.2026:** Welt 1 (Port 3000, `ashvale.service`, `/etc/ashvale.env`) und Welt 2 "Caldera 2" (Port **3002**, `ashvale-w2.service`, `/etc/ashvale-w2.env`, Daten `/opt/ashvale/data-w2`, Pfad `/w/2`). Port 3001 gehört der Admin-Schnittstelle von Welt 1 und darf nicht für eine Welt benutzt werden. Die Welten-Liste liegt in `/etc/ashvale-worlds.json` (`WORLDS_FILE` steht in beiden `.env`-Dateien). Caddy: `handle_path /w/2/* → 127.0.0.1:3002`, sonst `127.0.0.1:3000` (Sicherung der alten Datei: `/etc/caddy/Caddyfile.vor-welt2`).

Jede Welt ist ein eigener Server-Prozess mit eigenem Datenordner. Welt 1 liegt unter `/`, weitere unter einem Pfad wie `/w/2`. So bleiben Google-Anmeldung und Gast-Kennung für alle Welten gemeinsam (gleicher Ursprung im Browser).

Einstellungen je Welt (Umgebungsvariablen):

| Variable | Bedeutung | Standard |
|---|---|---|
| `DATA_DIR` | Datenordner der Welt (Datenbank, Backups, Postfächer, Geschenkcodes) | `data/` im Programmordner |
| `WORLD_ID` | Kennung (a-z, 0-9, `_`, `-`) | `caldera_s1` |
| `WORLD_NAME` | Anzeigename (bis 32 Zeichen) | `Caldera 1` |
| `WORLD_BASE_PATH` | Pfad im Netz, z. B. `/w/2` (Welt 1: leer) | leer |
| `WORLDS_FILE` | JSON-Datei mit der Liste aller Welten (`deploy/worlds.json.example`) | keine (nur diese Welt) |
| `PORT` | Port des Prozesses (Welt 2: 3002, nicht 3001) | 3000 |

Gemeinsam sein muss nur `GAME_SESSION_SECRET` (gleicher Wert in allen Welten). **Wichtig:** Hat eine Welt ein anderes Geheimnis, lehnt sie den Gast-Schlüssel ab und vergibt eine neue Gast-Kennung. Beim Test ist genau das passiert: Der Gast hatte danach in der anderen Welt ein neues Konto. `ADMIN_API_TOKEN` (Discord-Bot) gehört nur zu Welt 1.

Öffentliche Schnittstellen: `GET /api/v1/world/info` (Name, Spielerzahl, Phase, Alter) und `GET /api/v1/worlds` (Liste). Die Startseite bekommt Kennung und Pfad der Welt eingetragen (`window.__WORLD_ID__`, `window.__GAME_API_BASE__`). Das gilt im Produktivbetrieb; im Entwicklungsbetrieb (`npm run dev`) wird nichts eingetragen.

Vorlagen: `deploy/ashvale-world2.service`, `deploy/ashvale-world2.env.example`, `deploy/worlds.json.example`, `deploy/Caddyfile.mehrere-welten`.

Eine zweite Welt einrichten (auf dem Server, nur mit Freigabe und nach einer Datensicherung):
1. `mkdir /opt/ashvale/data-w2 && chown ashvale: /opt/ashvale/data-w2`
2. Vorlagen nach `/etc/systemd/system/ashvale-w2.service`, `/etc/ashvale-w2.env` (Secret aus Welt 1 übernehmen) und `/etc/ashvale-worlds.json` kopieren, in beiden `.env`-Dateien `WORLDS_FILE=/etc/ashvale-worlds.json` und in Welt 1 zusätzlich `WORLD_NAME` setzen.
3. Caddyfile um den `handle_path /w/2/*`-Block erweitern, `systemctl reload caddy`.
4. `systemctl daemon-reload && systemctl enable --now ashvale-w2`, Welt 1 neu starten.
5. Prüfen: `https://<Adresse>/w/2/api/v1/world/info`.

Update (nur mit Freigabe): `cd /opt/ashvale/app`, `systemctl stop ashvale ashvale-w2`, `cp -a data ../data-sicherung-$(date +%F-%H%M)` und `cp -a ../data-w2 ../data-w2-sicherung-$(date +%F-%H%M)`, `sudo -u ashvale git -c safe.directory=/opt/ashvale/app pull`, `sudo -u ashvale npm run build`, `systemctl start ashvale ashvale-w2`. Danach `/api/v1/world/info` und `/w/2/api/v1/world/info` prüfen. Alle Welten müssen gemeinsam neu gestartet werden. Jede Welt hat eigene Geschenkcodes (`DATA_DIR/gift-codes.json`). **Läuft die Verwaltung schon,** `ashvale-panel` mit anhalten und mit starten: Sie benutzt denselben Programmordner.

Im Browser: Lager-Einstellungen → Abschnitt "Welten" (erscheint ab zwei Welten) mit Spielerzahl, Phase und der Zahl deiner Charaktere; "Betreten" öffnet die andere Welt. Spielstand, Postfach usw. liegen je Welt und Charakter getrennt im Browser (`@<Welt>`-Zusatz, siehe `src/services/characterSlot.ts`). Die Assets (`/assets/...`) liefert Welt 1 aus: Beim Update beide Welten gleichzeitig neu starten, sonst passt der Dateiname im Seitenkopf der laufenden Welt nicht mehr zum neuen Build.


### Ansehen-Modus (andere Welt nur anschauen)

Einstellungen → Welten → "Ansehen", der 🌍-Knopf auf der Weltkarte oder weiter Herauszoomen öffnen die Weltenliste. Die Karte zeigt dann den öffentlichen Zustand der anderen Welt (`GET <Pfad>/api/v1/world/state` und `/world/zones`): Siedlungen, Allianz-Bauwerke, Vulkan, Gebiete, Dinos, Sammelstellen, Bosse, Märsche, alle 15 s neu. Alles ist nur lesbar. Ein Dorf antippen zeigt Profilbild (`GET /api/v1/avatars/player?uid=…`, mit Anmeldung), Kampfkraft und Allianz. Umwandlung: `src/shared/worldPreview.ts`, Oberfläche: `gameRuntime.js` (`enterWorldPreview`, `showPreviewPlayerCard`). Die Weltkarte (und damit die Ansicht) ist erst ab Signalfeuer Stufe 4 freigeschaltet.

## Verwaltung (live seit 30.12.2026 unter admin.dinosurvival.dpdns.org)

Eigener Dienst `ashvale-panel` (Port 3010, nur intern) unter eigener Adresse, Bedienung in `docs/verwaltung.md`. Vorlagen: `deploy/ashvale-panel.service`, `deploy/ashvale-panel.env.example`, `deploy/Caddyfile.verwaltung`.

Der Dienst läuft als Benutzer `ashvale-panel`. Er sieht vom Spielordner nur das Programm, nicht die Weltdaten, und spricht nur mit dem eigenen Rechner. Konto und Protokoll liegen in `/var/lib/ashvale-panel` und sind nicht in der täglichen Sicherung.

Einrichten (als root, nur mit Freigabe, nach einer Datensicherung und mit dem aktuellen Stand im Programmordner):

1. DNS: A-Eintrag `admin` auf die Adresse des Servers.
2. Einstellungen anlegen. Der Schlüssel wird dabei nicht angezeigt:

```bash
cd /opt/ashvale/app
install -m 600 deploy/ashvale-panel.env.example /etc/ashvale-panel.env
K=$(openssl rand -hex 32)
sed -i "s/^PANEL_API_TOKEN=.*/PANEL_API_TOKEN=$K/" /etc/ashvale-panel.env
printf '\nPANEL_API_TOKEN=%s\n' "$K" >> /etc/ashvale.env
printf '\nPANEL_API_TOKEN=%s\nPANEL_API_PORT=3012\n' "$K" >> /etc/ashvale-w2.env
unset K
systemctl restart ashvale ashvale-w2
```

3. Dienst anlegen und starten:

```bash
useradd --system --no-create-home --shell /usr/sbin/nologin ashvale-panel
cp deploy/ashvale-panel.service /etc/systemd/system/
systemd-analyze verify /etc/systemd/system/ashvale-panel.service
systemctl daemon-reload && systemctl enable --now ashvale-panel
ss -ltn | grep -E ':(3010|3011|3012) '   # alle drei nur auf 127.0.0.1
```

4. Caddy: `cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.vor-verwaltung`, den Block aus `deploy/Caddyfile.verwaltung` mit der eigenen Adresse anhängen, `caddy validate --config /etc/caddy/Caddyfile`, `systemctl reload caddy`.
5. Einrichtungscode lesen: `journalctl -u ashvale-panel -n 20 --no-pager`. Er gilt, bis das Konto angelegt ist, und wechselt bei jedem Neustart.

**Passwort oder Handy verloren:** `systemctl stop ashvale-panel`, `rm /var/lib/ashvale-panel/konten.json`, `systemctl start ashvale-panel`, dann Schritt 5.

**Ausschalten:** `systemctl disable --now ashvale-panel` und den Caddy-Block entfernen. Das Spiel läuft weiter. Ohne `PANEL_API_TOKEN` in den Einstellungen der Welten ist nach deren Neustart auch der Zugang zu den Welten aus.
