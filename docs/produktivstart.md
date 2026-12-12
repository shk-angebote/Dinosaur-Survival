# Produktivstart (so läuft später der Server)

1. Bauen: `npm run build` (erzeugt den Ordner `dist` mit der Webseite).
2. Geheimnis setzen: Umgebungsvariable `GAME_SESSION_SECRET`, mindestens 32 Zeichen, zufällig. Nicht in Git speichern. Ohne sie startet der Server nicht.
3. Starten: `npm start`. Der Server liefert Webseite, API und WebSocket auf `PORT` (Standard 3000).

## Einstellungen (Umgebungsvariablen)

| Name | Wirkung |
|---|---|
| `GAME_SESSION_SECRET` | Pflicht. Unterschreibt die Gast-Anmeldungen. Wird er geändert, verfallen sie. |
| `PORT` | Anschluss, Standard 3000 |
| `ALLOWED_ORIGINS` | Weitere Webseiten (kommagetrennt), die die API von außerhalb benutzen dürfen |
| `TRUST_PROXY` | Anzahl vorgeschalteter Weiterleitungen (für die Anfragelimits hinter einem Proxy) |
| `ECONOMY_IMPORT` | `open` übernimmt vorhandene Spielstände, sonst gilt im Produktivstart nur ein frischer Startstand |

Die Spielwelt liegt im Ordner `data` neben dem Server und muss bei Updates erhalten bleiben.
