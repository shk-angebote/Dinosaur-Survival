# Spieler-Wiki (`/wiki`)

Nachschlagewerk für Spieler, ohne Anmeldung und ohne Spielerdaten. Der Spielserver baut die Seiten beim ersten Aufruf aus den
Spielregeln und behält sie im Speicher. Nach einem Update stimmen die Zahlen deshalb von selbst.

| Datei | Inhalt |
|---|---|
| `wiki/wiki.ts` | Seiten, Suche und Einbau in den Server (`mountWiki`) |
| `wiki/buildings.ts` | Erklärung und Werte je Stufe für jedes Gebäude (`buildingFacts`) |
| `wiki/sources.ts` | Fundorte aller Gegenstände (`itemSources`), abgelesen aus den Regeln |
| `wiki/heroes.ts` | Helden und Ausrüstung |
| `wiki/army.ts` | Forschung und Truppen |
| `wiki/companions.ts` | Stall und Begleiter |
| `wiki/power.ts` | VIP und Kampfkraft |
| `wiki/start.ts` | Einstieg und Gebiete der Weltkarte |
| `wiki/events.ts` | Alle Events mit Zeiten, Stärken und Belohnungen |
| `wiki/alliance.ts` | Allianz, Allianz-Forschung, Bauwerke und Angriffe |
| `wiki/kit.ts` | Bausteine für die Seiten (Tabelle, Liste, Verweise) |
| `wiki/i18n.ts` | Übersetzung: `T` für Sätze, `tr` für Namen aus dem Spiel |
| `wiki/texts/<Sprache>.json` | Übersetzte Sätze, der deutsche Satz ist der Schlüssel |
| `wiki/public/helden/` | Verkleinerte Heldenbilder |
| `wiki/public/` | Aussehen (`wiki.css`) und Suchvorschläge (`wiki.js`) |

- **Adressen:** `/wiki`, `/wiki/gebaeude/…`, `/wiki/items/…`, `/wiki/dinos/…`, `/wiki/helden/…`, `/wiki/forschung/…`, `/wiki/truppen/…`,
  `/wiki/begleiter/…`, `/wiki/ausruestung`, `/wiki/vip`, `/wiki/kampfkraft`, `/wiki/start`, `/wiki/events/…`,
  `/wiki/allianz/…`, `/wiki/angriffe`, `/wiki/suche?q=…`. Welt 2 zeigt dasselbe unter `/w/2/wiki`.
- **Neues Gebäude:** Eintrag in `buildingFacts`, sonst scheitert `tests/wiki.test.ts`. Neue Items und Dinos erscheinen von selbst.
- **Neuer Held:** Bonus in `HERO_BONUS` (`wiki/heroes.ts`) und ein Bild `wiki/public/helden/<Kennung>.webp` (360 Pixel breit). Der Test prüft beides.
- **Neues 3D-Modell für einen Begleiter:** aus `PLACEHOLDER_COMPANIONS` nehmen, dann verschwindet „noch vorläufig“.
- **Neues Event:** eigene Seite in `wiki/events.ts` und der Name in `order` am Ende der Datei. Uhrzeiten stehen in deutscher Winterzeit.
- **Neue Allianz-Forschung:** Wirkung in `SKILL_EFFECTS` (`wiki/alliance.ts`) eintragen. Kosten und Dauer kommen von selbst.
- **Geänderte Regeln im Ablauf** (nicht nur Zahlen): die Sätze in diesen Dateien von Hand anpassen, das merkt kein Test.
- **Neue Quelle für ein Item:** in `itemSources` ergänzen. Der Test merkt nur, wenn ein Item gar keine Quelle hat.
- **Sprachen:** Deutsch unter `/wiki`, die anderen unter `/wiki/en`, `tr`, `fr`, `pl`, `nl`, `ko`, `zh`. Der Rest der Adresse ist überall
  gleich. Der Knopf im Profil öffnet die Sprache des Spiels. Die Texte liegen außerhalb von `src/`, damit der Übersetzungs-Test des
  Spiels sie nicht bemängelt.
- **Neuer oder geänderter Satz:** im Code als ``T`Ab Stufe ${n}` `` schreiben und in alle sieben Dateien in `wiki/texts/` eintragen,
  Schlüssel „Ab Stufe {0}“. Alte Schlüssel löschen. `tests/wikiLanguages.test.ts` nennt jeden fehlenden, überflüssigen oder falschen Eintrag.
- **Prozent und Zeiten:** in den Tabellen immer „5 %“ mit Leerzeichen schreiben, `unitStyle` setzt die Form der Sprache.
- **Güte der Übersetzung:** von Claude übersetzt, Spielbegriffe aus dem Spiel übernommen. Muttersprachler haben sie noch nicht geprüft.
- **Schutzregel (CSP):** keine Skripte direkt in der Seite, nur `wiki.js`.

**Stand:** Etappe 1 (Gebäude, Items, Dinos), Etappe 2 (Helden, Ausrüstung, Forschung, Truppen, Begleiter, VIP, Kampfkraft),
Etappe 3 (Einstieg, Events, Allianz, Angriffe) und Etappe 4 (alle acht Sprachen) sind fertig.
