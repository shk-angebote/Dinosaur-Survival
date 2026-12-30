# Spieler-Wiki (`/wiki`)

Nachschlagewerk für Spieler, ohne Anmeldung und ohne Spielerdaten. Der Spielserver baut die Seiten beim ersten Aufruf aus den
Spielregeln und behält sie im Speicher. Nach einem Update stimmen die Zahlen deshalb von selbst.

| Datei | Inhalt |
|---|---|
| `wiki/wiki.ts` | Seiten, Suche und Einbau in den Server (`mountWiki`) |
| `wiki/buildings.ts` | Erklärung und Werte je Stufe für jedes Gebäude (`BUILDING_FACTS`) |
| `wiki/sources.ts` | Fundorte aller Gegenstände (`itemSources`), abgelesen aus den Regeln |
| `wiki/public/` | Aussehen (`wiki.css`) und Suchvorschläge (`wiki.js`) |

- **Adressen:** `/wiki`, `/wiki/gebaeude/…`, `/wiki/items/…`, `/wiki/dinos/…`, `/wiki/suche?q=…`. Welt 2 zeigt dasselbe unter `/w/2/wiki`.
- **Neues Gebäude:** Eintrag in `BUILDING_FACTS`, sonst scheitert `tests/wiki.test.ts`. Neue Items und Dinos erscheinen von selbst.
- **Neue Quelle für ein Item:** in `itemSources` ergänzen. Der Test merkt nur, wenn ein Item gar keine Quelle hat.
- **Sprache:** nur Deutsch. Die Texte liegen außerhalb von `src/`, damit der Übersetzungs-Test des Spiels sie nicht bemängelt.
- **Schutzregel (CSP):** keine Skripte direkt in der Seite, nur `wiki.js`.

**Stand:** Etappe 1 (Gebäude, Items, Dinos) ist fertig. Offen: 2 Helden, Ausrüstung, Forschung, Truppen, Begleiter, VIP, Kampfkraft;
3 Einsteigerhilfe, Events, Allianz, Angriffe; 4 Übersetzung in alle acht Sprachen.
