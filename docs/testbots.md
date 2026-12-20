# Test-Bots

Test-Bots spielen wie normale Spieler über die Server-Schnittstellen (kein Browser). Sie heißen immer `[Bot] ...` und sind damit als Testspieler erkennbar. Der Server prüft jeden Befehl selbst, Bots können also nichts, was Spieler nicht auch könnten.

**Stand (Etappe 2, nur lokal):** Gast-Konto, Dorf gründen, Arbeiter verteilen, Bauen (mit Gratis-Abschluss kurz vor Schluss), Truppen ausbilden, Allianz gründen/beitreten (ab Signalfeuer 6, nur Bot-Bünde `Bot-Bund BT?`) und ins Allianz-Lager spenden. Seit Etappe 2b auch Sammeln, seit Etappe 3 Helden (Gratis-Knochen, Beschwörung) und PvP zwischen Bots. **Noch nicht:** Jagd (Helden werden noch nicht in Jagdtrupps eingesetzt), Expeditionen, Rallyes.

## Starten (Windows, Ordner des Spiels, Server muss laufen)

```powershell
npx tsx tools/bots/run.ts --count 4
```

Schalter: `--count` (1 bis 20), `--tick` (Sekunden zwischen den Zügen, Standard 10), `--server` (Standard `http://localhost:3000`). Fremde Server nur mit `--allow-remote` (bewusst nicht für die Live-Welt freigegeben).

## Notaus

Datei `data/bots/STOP` anlegen (oder Strg+C): alle Bots hören sofort auf, ein Neustart verweigert, solange die Datei existiert. Konten der Bots: `data/bots/accounts-*.json` (nicht in Git).

## Persönlichkeiten

Friedlich, Sammler, Angreifer (reihum). Sie unterscheiden sich in Bau-Vorlieben, Arbeiterverteilung, Anteil der Rohstoffe für Truppen und Spenden. Die Entscheidungslogik steht in `tools/bots/brain.ts` (Tests: `tests/botBrain.test.ts`), das Programm in `tools/bots/run.ts`.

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
- **Rallyes** (Boss-Dinos mit Allianz) sind noch nicht umgesetzt.
