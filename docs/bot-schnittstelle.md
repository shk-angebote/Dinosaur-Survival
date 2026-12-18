# Interne Bot-Schnittstelle (Geschenkcodes)

Der Discord-Bot legt Geschenkcodes an und vergibt sie an registrierte Spieler. Dafür gibt es eine kleine,
**nur intern erreichbare** Schnittstelle (`src/server/adminApi.ts`).

## Sicherheit
- Sie ist **aus**, solange `ADMIN_API_TOKEN` (mindestens 32 Zeichen) nicht gesetzt ist.
- Sie lauscht nur auf `127.0.0.1:3001` (`ADMIN_API_PORT`). Caddy leitet nichts dorthin. Aus dem Internet ist sie nicht erreichbar.
- Jede Anfrage braucht `Authorization: Bearer <ADMIN_API_TOKEN>`. Der Vergleich ist zeitkonstant.
- Es gibt nur die festen Funktionen unten, keine freien Befehle.
- Die Entwickler-Codes `ADMINTEST2026` und `TEMPO2026` kann der Bot nie vergeben.
- Die interne Konto-Kennung (uid) gibt die Schnittstelle nie heraus.

## Funktionen
| Methode und Pfad | Zweck |
|---|---|
| `GET /admin/v1/health` | Lebenszeichen |
| `GET /admin/v1/gift-codes` | Alle zur Laufzeit angelegten Codes |
| `POST /admin/v1/gift-codes` | Neuen Code anlegen: `code`, `title`, `summary`, `body`, `sender?`, `sapphires?`, `resources?`, `items?` |
| `POST /admin/v1/players/lookup` | `{ playerId }` prüfen: `found`, `tribeName`, `ready` |
| `POST /admin/v1/gift-codes/grant` | `{ code, playerId }` für das Konto **reservieren** (einmal pro Konto, Saldo bleibt zunächst unberührt) |

Fehlerantworten: `{ ok: false, code, error }`. Codes: `unauthorized`, `invalid`, `exists`, `unknown_code`,
`unknown_player`, `ambiguous_player`, `invalid_player_id`, `not_synced`, `already_redeemed`.

## So kommt ein Geschenk beim Spieler an
1. Der Bot ruft `grant` auf. Der Server legt das Geschenk in `pendingGifts` des Wirtschaftskontos (höchstens 10, höchstens 30 Tage). Der Saldo ändert sich noch nicht.
2. Beim **nächsten Abgleich** (`/api/v1/economy/sync`, online sofort, offline beim nächsten Login) rechnet der Server das Geschenk **nach dem Vergleich** dazu, trägt den Code in `giftCodes` ein und meldet es **einmalig** als `giftsDelivered`. Derselbe Weg wie bei Handels-Gutschriften (`tradeCredits`).
3. Der Browser bucht die Meldung lokal nach (`applyDeliveredGifts` in `gameRuntime.js`) und legt den Beleg ins Postfach (Tab System).
4. Löst der Spieler denselben Code vorher selbst im Spiel ein, wird die Reservierung verbraucht. Es kommt nichts doppelt an.

Warum nicht sofort gutschreiben? Der Browser meldet beim Abgleich seinen eigenen Saphir- und Rucksackstand, der Server begrenzt ihn auf den eigenen Wert und übernimmt nur Differenzen. Eine sofortige Gutschrift würde beim nächsten Abgleich mit altem Browser-Stand wieder weggerechnet.

Bekannte Grenze: Geht genau die Abgleich-Antwort mit `giftsDelivered` auf dem Weg verloren, fehlt dem Browser die Nachbuchung (wie bei jedem anderen Server-Befehl).

## Speicherung
- Eigene Codes: `data/gift-codes.json` (nicht in Git, bei Sicherungen von `data/` mitnehmen).
- Reservierte und eingelöste Codes: im Wirtschaftskonto des Spielers (`pendingGifts`, `giftCodes`).
