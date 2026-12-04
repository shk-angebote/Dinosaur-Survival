# Abhängigkeiten: Bestandsaufnahme (Aufgabe 8, Stand 4.12.2026)

Gesucht wurde in `src/`, `server.ts`, `vite.config.ts` und `index.html`, welche Pakete aus `package.json` tatsächlich verwendet werden.

## Im Code nicht gefunden (Kandidaten zum Entfernen, **noch nichts entfernt**)

| Paket | Befund |
|---|---|
| `@google/genai` | Keine Verwendung. Gut, denn so kann kein API-Schlüssel im Browser landen. |
| `dotenv` | Keine Verwendung. |
| `lucide-react` | Keine Verwendung. |
| `motion` | Keine Verwendung (Treffer nur als Wort in Übersetzungstexten). |
| `autoprefixer` | Keine Verwendung in der Vite-Konfiguration. |

Entfernen spart Installationszeit und verkleinert die Angriffsfläche. Es geschieht nur nach ausdrücklicher Zustimmung.

## Werkzeuge, die nicht im Code importiert werden, aber gebraucht werden

`typescript` (Typprüfung `npm run lint`), `tsx` (Starten des Servers und der Tests), `esbuild`, `tailwindcss` (über `@import "tailwindcss"` in der CSS-Datei), `eslint` sowie alle `@types/*`-Pakete.

## Tests

`npm test` startet den in Node eingebauten Testläufer über das vorhandene `tsx`. Es wurde bewusst **kein neues Testpaket** (z. B. vitest) hinzugefügt. Die Tests liegen in `tests/`.
