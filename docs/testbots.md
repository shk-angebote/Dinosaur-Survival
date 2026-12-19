# Test-Bots

Test-Bots spielen wie normale Spieler über die Server-Schnittstellen (kein Browser). Sie heißen immer `[Bot] ...` und sind damit als Testspieler erkennbar. Der Server prüft jeden Befehl selbst, Bots können also nichts, was Spieler nicht auch könnten.

**Stand (Etappe 2, nur lokal):** Gast-Konto, Dorf gründen, Arbeiter verteilen, Bauen (mit Gratis-Abschluss kurz vor Schluss), Truppen ausbilden, Allianz gründen/beitreten (ab Signalfeuer 6, nur Bot-Bünde `Bot-Bund BT?`) und ins Allianz-Lager spenden. **Noch nicht:** Jagd, Sammeln, Expeditionen, PvP, Rallyes.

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
