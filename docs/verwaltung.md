# Verwaltungs-Webseite (Stand 29.12.2026)

Eigene Webseite für den Betreiber, getrennt vom Spiel (Masterplan, Abschnitt 17). **Fertig sind: anmelden, ansehen, Spieler verwalten und Geschenke an einzelne Spieler schicken.**
Geschenke an alle, Geschenkcodes, Ankündigungen, Events steuern und Zurücksetzen gibt es noch nicht. Live ist sie noch nicht eingerichtet.

## Lokal starten (Windows)

1. Spiel starten: `npm run dev` (Fenster offen lassen).
2. In einem zweiten Fenster: `npm run panel`. Dort steht beim ersten Mal ein **Einrichtungscode**.
3. `http://localhost:3010` öffnen, Einrichtungscode eingeben, den Schlüssel in eine Code-App am Handy eintragen (zum Beispiel Google Authenticator), Name und Passwort festlegen.

**Nur zum Testen ohne Handy-Code:** `npm run panel:test` statt `npm run panel`. Einrichtungscode, Name und Passwort braucht es weiterhin. Das Testkonto liegt getrennt in `data/panel-test`, im Livebetrieb startet dieser Modus nicht.

**Passwort oder Handy verloren:** Verwaltung beenden, `data/panel/konten.json` löschen, neu starten. Dann gibt es einen neuen Einrichtungscode.

## Seiten

| Seite | Inhalt |
|---|---|
| Übersicht | je Welt: läuft sie, verbundene Geräte, aktive Spieler, Sicherung, Abstürze, nächste Events |
| Spieler | nach Name oder Spieler-ID suchen, stummschalten, rauswerfen, sperren und beides wieder aufheben |
| Geschenke | Spieler-ID eintragen, Rohstoffe, Saphire und Gegenstände auswählen, ins Postfach schicken |
| Meldungen | Abstürze und lange Verbindungsabbrüche der Geräte (`client-reports.log`), höchstens 50 je Welt |
| Protokoll | die letzten 100 Anmeldungen und Aktionen |

„Verbundene Geräte“ zählt offene Verbindungen. Wer zwei Fenster offen hat, zählt zweimal.

## Spieler sperren und stummschalten

- **Sperren** gilt auf der gewählten Welt für das ganze Konto, also für beide Charaktere. Der Spieler fliegt sofort raus und sieht Ende und Grund. Das Dorf bleibt auf der Karte und bleibt angreifbar.
- **Rauswerfen** ist eine Sperre von 5 Minuten.
- **Stummschalten** gilt für Welt- und Allianzchat. Der Spieler sieht beim Schreiben einen Hinweis, den Grund nicht.
- **Grenze:** Wer als Gast gesperrt ist, kann ein neues Gast-Konto anfangen. Er beginnt dann mit einem neuen Dorf.
- Gespeichert je Welt in `moderation.json` im Datenordner. Ist die Datei beschädigt, startet die Welt nicht, damit Sperren nicht unbemerkt verschwinden. Gesperrte bekommen auf jede Anfrage `403` mit `code: 'banned'`.

## Geschenke

- Der Server schreibt den Inhalt beim nächsten Abgleich gut: Wer gerade spielt, hat ihn nach wenigen Sekunden, sonst beim nächsten Spielen. Im Postfach (Reiter „System“) liegt dazu eine Nachricht, abholen muss der Spieler nichts.
- Nicht abgeholte Geschenke verfallen nach 30 Tagen. Höchstens 10 können für einen Spieler warten.
- Höchstens 20 verschiedene Gegenstände auf einmal. Grenzen je Geschenk: 1.000.000 je Rohstoff, 100.000 Saphire, 100.000 je Gegenstand.
- Titel und Gegenstände erscheinen in der Sprache des Spielers, eine eigene Nachricht so, wie sie geschrieben wurde.
- Die Liste steht in `src/shared/giftItems.ts`. Kommt ein neuer Gegenstand ins Spiel und fehlt dort, schlägt `tests/panelPlayers.test.ts` an.

## Aufbau

- `panel/`: eigener Prozess mit Anmeldung (`auth.ts`), Webserver (`server.ts`) und Oberfläche (`public/`). Lauscht nur auf `127.0.0.1`.
- `src/server/panelApi.ts`: Zugang zu jeder Welt (Übersicht, Spieler, Geschenke, Logik in `panelPlayers.ts` und `moderation.ts`), eigener Port, nur `127.0.0.1`, nur mit Schlüssel. Der Bot-Schlüssel `ADMIN_API_TOKEN` gilt dort nicht.
- Daten in `data/panel/` (nicht in Git): `konten.json` (Passwort nur als Prüfwert, aber der Schlüssel der Code-App im Klartext, deshalb nie weitergeben) und `protokoll.log`.

## Schutz

- Passwort (mindestens 12 Zeichen) und Handy-Code, jeder Code gilt nur einmal.
- Nach 5 Fehlversuchen 15 Minuten Pause für diese Adresse, dazu höchstens 20 Versuche je Minute insgesamt.
- Abmeldung nach 30 Minuten ohne Bedienung, spätestens nach 12 Stunden und bei jedem Neustart der Verwaltung.

## Einstellungen

| Name | Wofür | Standard |
|---|---|---|
| `PANEL_API_TOKEN` | Schlüssel zwischen Welten und Verwaltung, mindestens 32 Zeichen. Live Pflicht, überall gleich. Fehlt er live, bleibt der Zugang aus | lokal automatisch in `data/.panel-key` |
| `PANEL_API_PORT` | Port des Zugangs einer Welt (Welt 2 braucht einen anderen, zum Beispiel 3012) | 3011 |
| `PANEL_WORLDS` | Welten der Verwaltung, zum Beispiel `Caldera 1=http://127.0.0.1:3011,Caldera 2=http://127.0.0.1:3012` | lokale Welt |
| `PANEL_PORT` | Port der Webseite | 3010 |
| `PANEL_DATA_DIR` | Ordner für Konto und Protokoll | `data/panel` |
| `TRUST_PROXY` | 1, wenn Caddy davor steht | 0 |
| `NODE_ENV` | `production` im Livebetrieb (Anmeldung nur über https) | leer |
