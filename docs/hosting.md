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
- **Sicherung:** `/opt/ashvale/app/data` ist die gesamte Spielwelt. Das Backup des Anbieters ersetzt keine eigene Kopie auf deinem PC.
- **Geheimnis:** `GAME_SESSION_SECRET` nicht ändern, sonst werden alle Gast-Konten ungültig.
- **Vor fremden Spielern:** Die Welt liegt in einer Datei (höchstens 500 Spielstände), eine Datenbank ist noch offen
  (Aufgabe 5b). Gruppenangriffs-Truppen, Verluste und Marschzeiten prüft der Server noch nicht.
- **Firestore-Regeln:** `firestore.rules` erst veröffentlichen, wenn die alte Live-Seite abgelöst ist.
