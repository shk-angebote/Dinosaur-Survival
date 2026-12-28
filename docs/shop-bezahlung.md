# Shop: Was vor echten Zahlungen zu tun ist

Stand: 28.12.2026. Dies ist eine Merkliste, kein Arbeitsauftrag. Nichts davon ohne Freigabe umsetzen, denn ein Zahlungsanbieter kostet Gebühren.

## Was heute gilt (Fakten)

- Alle 14 Angebote sind gratis, auch auf den beiden Live-Welten (Entscheidung vom 17.12.2026). Im Spiel steht deshalb „Gratis“ statt des Preises.
- Zehn Angebote haben eine Kaufgrenze, sie zählt auf dem Server. Vier haben keine: „Großes Caldera-Lager“ und die drei Splitterpakete von Kaya. Davon kann sich jeder Spieler beliebig viel holen.
- Deshalb sagen Ressourcen, Saphire und Kampfkraft auf den Live-Welten zurzeit nichts über die spätere Balance aus.
- Inhalt und Kaufgrenze kennt nur der Server. Der Browser kann nichts dazuerfinden.

## Der Schalter

`SHOP_FREE` in `src/shared/offersCatalog.ts`. Steht er auf `false`, passiert ohne weitere Arbeit Folgendes:

- Das Spiel zeigt wieder die Preise.
- Auf den Live-Welten ist der Kaufknopf aus („Noch nicht verfügbar“), und der Server lehnt jeden Kauf ab. Niemand bekommt mehr etwas geschenkt.
- Auf dem eigenen Testserver kann man weiter ohne Bezahlung testen.

Ein Test (`tests/shop.test.ts`) hält diese Regel fest. Solange alles gratis ist, schreibt der Live-Server beim Start einen Hinweis in sein Protokoll.

## Vor der ersten echten Zahlung

**Entscheiden (Auftraggeber):**

1. Zahlungsanbieter wählen und Gebühren vergleichen.
2. Rechtliches klären lassen: Gewerbe, Impressum, AGB, Widerruf, Datenschutz, Jugendschutz. Das ist keine Programmierfrage und gehört zu einer Fachperson.
3. App-Versionen: Google und Apple verlangen für digitale Inhalte in der Regel ihr eigenes Bezahlsystem mit Provision. Vor Alpha 0.2 prüfen.
4. Preise, Inhalte und Kaufgrenzen festlegen, besonders bei den vier Angeboten ohne Grenze.
5. Was mit den gratis geholten Paketen geschieht. Wer ein einmaliges Paket schon hat, kann es später nicht kaufen. Möglich sind neue Welten oder das Zurücksetzen der Kaufzähler (`shopPurchases`).

**Bauen (erst nach Freigabe):**

1. Der Server legt eine Bestellung an und schickt den Spieler zum Zahlungsanbieter.
2. Der Anbieter bestätigt die Zahlung direkt beim Server, mit geprüfter Unterschrift. Der Browser darf eine Zahlung nie selbst melden.
3. Der Server bucht jede Zahlung genau einmal ins Wirtschaftsbuch, auch wenn die Bestätigung doppelt ankommt.
4. Rückerstattungen und fehlgeschlagene Zahlungen werden erkannt und protokolliert.
5. Zugangsdaten des Anbieters stehen nur in den Umgebungsvariablen des Servers, nie in Git.
6. Erst zum Schluss `SHOP_FREE` auf `false` stellen und die Bezahlung freischalten.
