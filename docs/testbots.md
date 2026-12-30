# Test-Bots

Test-Bots spielen wie normale Spieler über die Server-Schnittstellen (kein Browser). Sie heißen immer `[Bot] ...` und sind damit als Testspieler erkennbar. Der Server prüft jeden Befehl selbst, Bots können also nichts, was Spieler nicht auch könnten.

**Stand (Etappe 2, nur lokal):** Gast-Konto, Dorf gründen, Arbeiter verteilen, Bauen (mit Gratis-Abschluss kurz vor Schluss), Truppen ausbilden, Allianz gründen/beitreten (ab Signalfeuer 6, nur Bot-Bünde `Bot-Bund BT?`) und ins Allianz-Lager spenden. Seit Etappe 2b auch Sammeln, seit Etappe 3 Helden (Gratis-Knochen, Beschwörung) und PvP zwischen Bots. Seit 30.12.2026 können sie auch einer echten Allianz beitreten (Abschnitt „Mitglied einer echten Allianz“). **Noch nicht:** Jagd (Helden werden noch nicht in Jagdtrupps eingesetzt), Expeditionen.

## Starten (Windows, Ordner des Spiels, Server muss laufen)

```powershell
npx tsx tools/bots/run.ts --count 4
```

Schalter: `--count` (1 bis 20), `--tick` (Sekunden zwischen den Zügen, Standard 10), `--server` (Standard `http://localhost:3000`). Fremde Server nur mit `--allow-remote` (bewusst nicht für die Live-Welt freigegeben).

## Notaus

Datei `data/bots/STOP` anlegen (oder Strg+C): alle Bots hören sofort auf, ein Neustart verweigert, solange die Datei existiert. Konten der Bots: `data/bots/accounts-*.json` (nicht in Git).

## Persönlichkeiten

Friedlich, Sammler, Angreifer (reihum). Sie unterscheiden sich in Bau-Vorlieben, Arbeiterverteilung, Anteil der Rohstoffe für Truppen und Spenden. Alle drei bauen jedes Gebäude, auch Werkstatt und Stall. Kein Gebäude bleibt mehr als 3 Stufen hinter dem Signalfeuer zurück (`MAX_BEHIND`). **Kommt ein neues Gebäude ins Spiel, muss es in `buildWeights` aller drei Arten stehen:** Bis 30.12.2026 fehlte die Werkstatt, deshalb blieben alle Bots bei Signalfeuer 4 stehen. Ein Test prüft das. Die Entscheidungslogik steht in `tools/bots/brain.ts` (Tests: `tests/botBrain.test.ts`), das Programm in `tools/bots/run.ts`.

## Wichtig zu wissen

- Der Server übernimmt Bewohner, Glut und Moral aus dem Bericht des Clients. Die Bots rechnen diese mit denselben gemeinsamen Regeln wie der Browser (`projectEconomy`) mit.
- Nach einem Neustart spielen die Bots mit ihrem gespeicherten Stand weiter (sonst würde der Unterschied zum Server als Ausgabe gelten).
- Ohne Jagd und Sammeln wachsen die Bots langsam (wie ein Spieler, der nur baut). Für PvP-Tests braucht es Etappe 2b.

## Etappe 2b: Sammeln und Jagen

- Die Bots schicken freie Soldaten zum **Sammeln** (nächste Sammelstelle, bevorzugt der Rohstoff, der ihnen am meisten fehlt) und holen den Ertrag nach der Rückkehr ab. Das läuft über dieselben Befehle wie im Spiel (`gather_start`, `gather_collect`). Ziele im Nebel merken sie sich und versuchen es nach 10 Minuten wieder.
- Die Bots **jagen** nur, wenn ihr Trupp einen Dino sicher besiegt. Weil Dinos sehr stark sind und die Bots noch keine Helden einsetzen, passiert das praktisch nicht. Echte Jagd braucht Helden (Etappe 3).
- Testhilfe nur lokal: `--dev-start` lässt neue Bots mit fertigem Ausbau und 120 Soldaten starten (eigene Konten-Datei `accounts-…-dev.json`), `--first 20` verschiebt Namen und Persönlichkeiten, damit neue Bots neben den alten laufen.

```powershell
npx tsx tools/bots/run.ts --count 3 --first 20 --dev-start
```

## Etappe 3: Helden und PvP

- **Helden:** Mit Heldenhöhle holen die Bots den Gratis-Knochen (alle 5 Minuten versucht, der Server hat seinen eigenen Wartezeit-Takt) und beschwören. Ein freier Held begleitet den Sammeltrupp.
- **PvP nur Bot gegen Bot:** Nur Angreifer-Bots greifen an, ab Signalfeuer 6 und mit mindestens 30 Soldaten, höchstens alle 8 Minuten, dasselbe Ziel frühestens nach 30 Minuten. Ziele sind nur Dörfer mit dem Namen „[Bot] …“ (im Gehirn und im Test abgesichert), nie echte Spieler. Das Schwächste (niedrigstes Signalfeuer) wird bevorzugt. Der Server wendet alle echten Regeln an (Anfängerschutz, Feuerwall, Allianz-Tabu).
- Angreifer-Bots treten keiner Allianz bei (sonst wären die Bot-Bünde für sie tabu) und behalten 60 % ihrer Soldaten für Angriffe zu Hause.
- Die Bots melden ihr Signalfeuer an den Server wie der Browser; ohne das würden sie als Anfänger gelten.
- **Rallyes** machen die Bots nur im Allianz-Modus mit (nächster Abschnitt).

## Mitglied einer echten Allianz (`--alliance <Kürzel>`)

Mit `--alliance ZOO` treten alle Bots genau der Allianz mit diesem Kürzel bei (Entscheidungen in `tools/bots/ally.ts`, Tests `tests/botAlly.test.ts`). In diesem Modus gibt es nur friedliche Bots und Sammler, keine Angreifer.

- **Beitritt:** ab Signalfeuer 6. Offene Allianz: sofort. Geschlossene: Die Bots stellen eine Anfrage (höchstens eine pro Stunde), der Anführer entscheidet. Wer entfernt wird, versucht es frühestens nach 30 Minuten wieder.
- **Dorf in der Nähe:** Neue Bots bekommen einen freien Platz 20 bis 90 Felder vom Dorf des Anführers (`nearAlliance` bei `POST /api/v1/world/settlement`, nur mit Bot-Schlüssel). Sonst wären sie zu weit weg, um eine Rallye rechtzeitig zu erreichen.
- **Rallye:** 60 % der freien Soldaten gegen Boss-Dinos und bei der Dodo-Jagd, wenn sie vor dem Ende der Sammelzeit ankommen. **Nicht** bei Vulkan und Höhlen, dort würden sie echten Spielern den Sieg nehmen.
- **Baustelle:** eine Minute nach dem Start (der erste Trupp legt die Höchstzahl fest, das soll ein Spieler sein). Nach dem Bau bleiben sie als Besatzung.
- **Besatzung:** höchstens ein Bauwerk je Bot, reihum verteilt.
- **Spenden:** etwa alle 15 Minuten, abwechselnd in die Forschung (zuerst die vom Anführer gewünschte) und ins Lager.
- **Heilen:** alle 5 Minuten bis zu 20 Verwundete je Truppenart.

## Schutz für den Live-Betrieb

Der Spielserver schützt sich vor Missbrauch und vor Verwechslung (`src/server/botGuard.ts`, Tests `tests/botGuard.test.ts`):

- **Reservierter Name:** Der Namensanfang „[Bot]“ (auch mit Leerzeichen, Großschreibung, Vollbreite-Zeichen) ist nur mit dem geheimen Bot-Schlüssel erlaubt (Kopfzeile `X-Bot-Key`). Echte Spieler bekommen die Meldung „Dieser Name ist reserviert.“
- **Schalter:** Ohne `BOT_API_KEY` (mindestens 16 Zeichen) in der Server-Umgebung oder mit `BOTS_ENABLED=false` sind Bots ganz aus.
- **Obergrenze:** `BOTS_MAX` (Standard 6, höchstens 20) begrenzt die Bot-Dörfer. Weitere werden mit „Die Obergrenze für Test-Bots ist erreicht.“ abgelehnt.
- **Bots greifen nur Konten an, die in ihrer eigenen Kontendatei stehen,** und treten nur Bündnissen bei, deren Anführer ein Bot ist. Der Name allein genügt nicht.
- Das Bot-Programm braucht dieselbe Umgebungsvariable `BOT_API_KEY` wie der Server, sonst bricht es sofort ab.

Lokal testen: Server mit `$env:BOT_API_KEY = 'mindestens-16-zeichen-lang'; npm run dev` starten, die Bots im selben Fenstertyp mit demselben Wert.

## Einsatz in Welt 2 (nur nach Freigabe, Schritte)

1. Datensicherung beider Welten (wie beim Update, Abschnitt in `docs/hosting.md`).
2. Neuen zufälligen Schlüssel erzeugen (`openssl rand -hex 24`), in `/etc/ashvale-w2.env` als `BOT_API_KEY=...` und `BOTS_MAX=6` eintragen. Welt 1 bekommt einen eigenen Schlüssel (siehe unten), nie denselben.
3. `/etc/ashvale-bots.env` mit nur `BOT_API_KEY=...` (gleicher Wert) anlegen, Rechte 600, Besitzer ashvale.
4. Code aktualisieren (`git pull`, `npm run build`), beide Welten neu starten.
5. `deploy/ashvale-bots.service` nach `/etc/systemd/system/` kopieren, `systemctl daemon-reload`, `systemctl start ashvale-bots`. Zuerst mit `--count 2` für ca. 30 Minuten, Logs (`journalctl -u ashvale-bots`) und `data-w2/economy-shadow.log` prüfen, dann auf 6.
6. **Notaus:** `systemctl stop ashvale-bots` (oder Datei `data/bots/STOP` anlegen, dann beenden sie sich selbst). Komplett aus: `BOTS_ENABLED=false` in der Welt-2-Umgebung und Welt 2 neu starten.
7. **Rückbau der Bot-Dörfer:** Bots anhalten, dann auf dem Server `BOT_API_KEY=… npx tsx tools/bots/run.ts --server http://127.0.0.1:3002 --remove-all`. Der Server entfernt nur Dörfer mit Bot-Namen (Dorf, Wirtschaftsbuch, Märsche, Sammelstellen, Allianz-Mitgliedschaft; reine Bot-Allianzen werden aufgelöst, echte Mitglieder bleiben). Nicht entfernt wird die kleine Postfach-Datei der Bots in `data/mail`. Lokal getestet (Schnittstelle `POST /api/v1/bots/remove`, nur mit Bot-Schlüssel).

## Einsatz in Welt 1 für eine Allianz (nur nach Freigabe)

1. Datensicherung und Update beider Welten wie oben.
2. Eigenen Schlüssel erzeugen und in `/etc/ashvale.env` als `BOT_API_KEY=...` und `BOTS_MAX=10` eintragen. Denselben Schlüssel als einzige Zeile in `/etc/ashvale-bots-w1.env` (Rechte 600, Besitzer ashvale).
3. `deploy/ashvale-bots-w1.service` nach `/etc/systemd/system/` kopieren, `systemctl daemon-reload`, Welt 1 neu starten, `systemctl enable --now ashvale-bots-w1`.
4. **Anhalten:** `systemctl disable --now ashvale-bots-w1`. Die Datei `data/bots/STOP` hält die Bots **beider** Welten an.
5. **Dörfer entfernen:** erst anhalten, dann wie in Welt 2 mit `--server http://127.0.0.1:3000 --remove-all` und dem Schlüssel von Welt 1. Allianz, Spenden und Forschung bleiben.
6. Bei jedem Update auch `ashvale-bots-w1` anhalten und wieder starten.

## Last

Gemessen lokal mit 6 aktiven Bots (80 Sekunden, mit viel Aktivität): rund 0,2 Sekunden CPU-Zeit des Servers und etwa 3 MB mehr Arbeitsspeicher. Pro Bot grob 0,05 % eines Prozessorkerns und ca. 0,5 MB, etwa eine Anfrage alle 3 bis 6 Sekunden. Für den Server (Welt 2) ist das vernachlässigbar.
