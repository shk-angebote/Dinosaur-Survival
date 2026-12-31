# Verwaltungs-Webseite (Stand 29.12.2026)

Eigene Webseite für den Betreiber, getrennt vom Spiel (Masterplan, Abschnitt 17). **Fertig sind: anmelden, ansehen, Spieler verwalten, Geschenke und Briefe verschicken, Geschenkcodes, Ankündigungen, Events steuern und ein einzelnes Dorf oder eine ganze Welt zurücksetzen.**
Live seit 30.12.2026 unter https://admin.dinosurvival.dpdns.org, Einrichtung und Betrieb in `docs/hosting.md`.

## Lokal starten (Windows)

1. Spiel starten: `npm run dev` (Fenster offen lassen).
2. In einem zweiten Fenster: `npm run panel`. Dort steht beim ersten Mal ein **Einrichtungscode**.
3. `http://localhost:3010` öffnen, Einrichtungscode eingeben, den Schlüssel in eine Code-App am Handy eintragen (zum Beispiel Google Authenticator), Name und Passwort festlegen.

**Nur zum Testen ohne Handy-Code:** `npm run panel:test` statt `npm run panel`. Einrichtungscode, Name und Passwort braucht es weiterhin. Das Testkonto liegt getrennt in `data/panel-test`, im Livebetrieb startet dieser Modus nicht.

**Passwort oder Handy verloren:** Verwaltung beenden, `data/panel/konten.json` löschen, neu starten. Dann gibt es einen neuen Einrichtungscode. Auf dem Server liegt die Datei woanders, siehe `docs/hosting.md`, Abschnitt „Verwaltung“.

## Seiten

| Seite | Inhalt |
|---|---|
| Übersicht | je Welt: läuft sie, verbundene Geräte, aktive Spieler, Sicherung, Abstürze, nächste Events |
| Spieler | nach Name oder Spieler-ID suchen, stummschalten, rauswerfen, sperren und beides wieder aufheben, Dorf zurücksetzen |
| Geschenke | an einen Spieler (Spieler-ID eintragen), an alle oder als Geschenkcode: Rohstoffe, Saphire und Gegenstände auswählen |
| Events | Glutregen, Höhlenkampf, Vulkankampf und Weltboss je Welt starten, beenden, verschieben, absagen oder zusätzlich ansetzen |
| Ankündigung | kurze Nachricht an alle, die gerade spielen |
| Meldungen | Abstürze, lange Verbindungsabbrüche und schwarze 3D-Bilder der Geräte (`client-reports.log`), höchstens 50 je Welt |
| Protokoll | die letzten 100 Anmeldungen und Aktionen |
| Zurücksetzen | eine ganze Welt neu beginnen lassen oder eine Sicherung zurückholen |

„Verbundene Geräte“ zählt offene Verbindungen. Wer zwei Fenster offen hat, zählt zweimal. Die Test-Bots in Welt 2 zählen als Dörfer, stehen aber nicht in der Spielerliste.

## Spieler sperren und stummschalten

- **Sperren** gilt auf der gewählten Welt für das ganze Konto, also für beide Charaktere. Der Spieler fliegt sofort raus und sieht Ende und Grund. Das Dorf bleibt auf der Karte und bleibt angreifbar.
- **Rauswerfen** ist eine Sperre von 5 Minuten.
- **Stummschalten** gilt für Welt- und Allianzchat. Der Spieler sieht beim Schreiben einen Hinweis, den Grund nicht.
- **Grenze:** Wer als Gast gesperrt ist, kann ein neues Gast-Konto anfangen. Er beginnt dann mit einem neuen Dorf.
- Gespeichert je Welt in `moderation.json` im Datenordner. Ist die Datei beschädigt, startet die Welt nicht, damit Sperren nicht unbemerkt verschwinden. Gesperrte bekommen auf jede Anfrage `403` mit `code: 'banned'`.

## Dorf zurücksetzen

- Knopf „Zurücksetzen“ auf der Seite „Spieler“. Zur Sicherheit muss die Spieler-ID abgetippt werden (hat das Dorf keine, der Name). Ein Grund ist freiwillig und steht nur im Protokoll.
- **Weg sind:** Gebäude, Rohstoffe, Saphire, Truppen, Helden, Gegenstände, wartende Geschenke, Märsche und offene Tauschangebote. Der Spieler verlässt seine Allianz. War er Anführer, rückt das Mitglied mit dem höchsten Rang nach, war er allein, wird sie aufgelöst.
- **Es bleiben:** Anmeldung, Name, Briefe, Sperren, der andere Charakter und die anderen Welten. Die Spieler-ID bleibt auf den Geräten, auf denen der Spieler schon war.
- Geschenkcodes und begrenzte Angebote kann der Spieler danach wieder nutzen, weil auch das im Dorf gespeichert war.
- Der Spieler sieht „Dein Dorf wurde zurückgesetzt“ und beginnt mit einem Knopf neu, an einem neuen Platz. Alte Spielstände auf anderen Geräten nimmt der Server nicht mehr an.
- **Sicherung:** Vorher schreibt der Server die ganze Welt in `reset-sicherungen` im Datenordner. Klappt das nicht, wird nichts zurückgesetzt. Diese Dateien löscht niemand automatisch.

## Welt zurücksetzen

- Seite „Zurücksetzen“. Verlangt werden der Name der Welt, dein Passwort und ein neuer Handy-Code (beim Teststart nur der Name). Es geht immer nur eine Welt auf einmal.
- **Weg sind:** alle Dörfer, Allianzen, Briefe, Chats, Tauschangebote, Ranglisten, Rallyes und die geänderten Event-Termine. Auch gekaufte oder verschenkte Saphire sind weg.
- **Es bleiben:** Anmeldungen, Sperren, Geschenkcodes, Meldungen der Geräte, das Protokoll und der Platz für Charakter 2. Geschenkcodes kann danach jeder noch einmal einlösen.
- Der **Weltstart** zählt neu: Das 2. Gebiet ist wieder 14 Tage zu, Bosse und Vulkankampf beginnen von vorn.
- Danach beendet sich die Welt. Live startet sie von selbst wieder, lokal mit `npm run dev`. Offene Spiele laden neu, jeder Spieler sieht „Dein Dorf wurde zurückgesetzt“ und beginnt mit einem Knopf neu. Alte Spielstände auf den Geräten nimmt der Server nicht mehr an.
- **Sicherung:** wie beim Dorf in `reset-sicherungen`, die Datei endet auf `-welt.json`. Die Briefe liegen daneben im Ordner mit der Endung `-welt-mail`. Klappt das Sichern nicht, wird nichts zurückgesetzt.

## Zurückholen

Seite „Zurücksetzen“, bei der Welt „Sicherungen“ aufklappen und „Zurückholen“ drücken. Verlangt werden dieselben Bestätigungen wie beim Zurücksetzen.

- Es betrifft **immer die ganze Welt**, auch wenn die Sicherung vom Zurücksetzen eines einzelnen Dorfs stammt: Alle Spieler landen wieder auf dem Stand von damals. Was seitdem passiert ist, ist weg.
- Der Stand von heute wird vorher gesichert („vor einem Zurückholen“). Ein Irrtum lässt sich also auch zurücknehmen.
- Briefe kommen mit zurück, wenn die ganze Welt zurückgesetzt war. Beim Zurücksetzen eines Dorfs waren sie nie weg, dann bleiben die von heute.
- Sperren, Geschenkcodes und das Protokoll bleiben, wie sie heute sind.
- Danach startet die Welt neu, lokal mit `npm run dev`. Wer das Spiel offen hat, sieht den Startbildschirm oder „Dein Dorf ist gerade woanders offen“. Mit „Lager fortsetzen“ oder „Hier weiterspielen“ kommt das alte Dorf.
- Wer erst nach der Sicherung angefangen hat, beginnt noch einmal neu.

**Nicht von Hand Dateien austauschen:** Dabei behalten die Geräte ihren neuen Stand. Ein offenes Spiel hat das zurückgeholte Dorf in der Probe nach Sekunden auf die Rohstoffe des neuen Dorfs gesetzt. Nur der Knopf vergibt neue Kennungen, die das verhindern.

## Geschenke

- Der Server schreibt den Inhalt beim nächsten Abgleich gut: Wer gerade spielt, hat ihn nach wenigen Sekunden, sonst beim nächsten Spielen. Im Postfach (Reiter „System“) liegt dazu eine Nachricht, abholen muss der Spieler nichts.
- Nicht abgeholte Geschenke verfallen nach 30 Tagen. Höchstens 10 können für einen Spieler warten.
- Höchstens 20 verschiedene Gegenstände auf einmal. Grenzen je Geschenk: 1.000.000 je Rohstoff, 100.000 Saphire, 100.000 je Gegenstand.
- Nur eine Nachricht ohne Auswahl geht als Brief ins Postfach. Er verfällt nicht und erreicht auch Dörfer ohne Abgleich.
- **An alle** geht an jedes Dorf, das es gerade gibt, auch an den zweiten Charakter und an Gesperrte. Ausgelassen werden Geschenke für Dörfer, die noch nie abgeglichen wurden oder bei denen schon 10 Geschenke warten. Die Anzahl steht danach auf der Seite. Zurückholen geht nicht.
- Hat eine Welt nicht geantwortet, bleibt die Auswahl stehen. Noch einmal schicken erreicht dann nur die Dörfer, die noch fehlen. Das gilt, solange nichts geändert und die Seite nicht neu geladen wird.
- Titel und Gegenstände erscheinen in der Sprache des Spielers, eine eigene Nachricht so, wie sie geschrieben wurde.
- Die Liste steht in `src/shared/giftItems.ts`. Kommt ein neuer Gegenstand ins Spiel und fehlt dort, schlägt `tests/panelPlayers.test.ts` an.

## Geschenkcodes

- Jedes Dorf kann einen Code einmal einlösen (Profil, Einstellungen, Geschenkcodes). Laufzeit 1, 7, 30 oder 90 Tage oder ohne Ende.
- Jede Welt hat ihre eigenen Codes (`gift-codes.json` im Datenordner). „Alle Welten“ legt ihn auf jeder Welt an, beendet wird er je Welt einzeln.
- Ein beendeter Code bleibt in der Liste und sein Name bleibt vergeben, damit ihn niemand zweimal einlöst.
- Die Codes des Discord-Bots stehen in derselben Liste. Beendete und abgelaufene kann auch der Bot nicht mehr vergeben.
- Fest eingebaute Codes wie `BASALT2026` stehen nicht in der Liste und lassen sich hier nicht beenden.

## Ankündigungen

- Höchstens 240 Zeichen, nicht übersetzt. Wer spielt, sieht sie 15 Sekunden als Karte im Dorf oder auf der Weltkarte. Ist gerade ein Fenster offen, erscheint sie danach.
- Außerdem steht sie im Chat unter „Server Ereignisse“, bis neuere Einträge sie verdrängen. Wer sie sicher lesen soll, bekommt besser einen Brief.

## Events

- Gesteuert werden **Glutregen, Höhlenkampf, Vulkankampf und Weltboss**, immer für eine Welt. Zu sehen sind die nächsten vier Termine und die ausgefallenen dazwischen. Beim Vulkan reicht die Liste 100 Tage voraus.
- **Starten** beginnt sofort mit wählbarer Dauer. **Beenden** hört sofort auf und wertet normal aus (Sieger, Belohnungen, Heimkehr der Trupps). Beides sehen die Spieler ohne Neuladen.
- **Verschieben** und **Absagen** gelten nur für diesen einen Termin, danach gilt wieder der normale Zeitplan. Ein ausgefallener Termin lässt sich wieder ansetzen, solange er in der Zukunft liegt. Wurde er verschoben, bleibt der neue Termin dabei bestehen und muss einzeln abgesagt werden.
- Zwischen zwei Terminen desselben Events müssen 5 Minuten liegen. Höchstens 60 Tage voraus, höchstens 10 geplante Änderungen je Event.
- Höhlenkampf und Vulkankampf gehen erst, wenn ihr Gebiet offen ist (2. Gebiet und Kartenmitte). Die Verwaltung öffnet keine Gebiete.
- **Vorsicht:** Mit einem neuen Höhlenkampf verlieren die Besitzer ihre Höhlen, mit einer neuen Vulkanschlacht der Feuerfürst sein Amt. Ein zusätzlicher Weltboss gibt auch zusätzliche Belohnungen.
- Zum Verschieben und Absagen bekommen die Spieler keine Nachricht, dafür gibt es die Ankündigung. Der Kalender im Spiel zeigt die neuen Zeiten. Ausnahme: Zusätzliche Glutregen stehen dort erst, wenn sie die nächsten sind.
- Schalter auf dem Server gehen vor: Bei `FIRE_RAIN=off`, `DINO_CAVES=off`, `WORLD_BOSS=off` und bei den Testschaltern lässt sich das Event hier nicht ändern.
- Die Änderungen liegen im Weltstand (`eventPlan`), Rechenregeln in `src/server/eventPlan.ts`. Sie überstehen einen Neustart.

## Aufbau

- `panel/`: eigener Prozess mit Anmeldung (`auth.ts`), Webserver (`server.ts`) und Oberfläche (`public/`). Lauscht nur auf `127.0.0.1`.
- `src/server/panelApi.ts`: Zugang zu jeder Welt (Übersicht, Spieler, Geschenke, Codes, Ankündigungen, Events, Logik in `panelPlayers.ts` und `moderation.ts`), eigener Port, nur `127.0.0.1`, nur mit Schlüssel. Der Bot-Schlüssel `ADMIN_API_TOKEN` gilt dort nicht.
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
