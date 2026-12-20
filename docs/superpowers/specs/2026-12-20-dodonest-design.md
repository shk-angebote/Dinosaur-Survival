# Dodonest und Dodo-Jagd (Allianz-Event nach dem Vorbild der Bärenjagd)

Stand: 20.12.2026. Entwurf mit Ergänzungen des Auftraggebers, noch nicht freigegeben.

## Absicht
Allianzen bekommen ein eigenes Gebäude, das **Dodonest**, und ein wiederkehrendes Event, die **Dodo-Jagd** (Masterplan 11.1). Ziel: ein regelmäßiger Grund für die Allianz, sich abzusprechen und gemeinsam zu spielen, wie die Bärenjagd bei Whiteout Survival.

## Ziele
- Dodonest als Allianz-Bauwerk im Allianzgebiet (Bau, HP, Besatzung, Angreifbarkeit wie Totem/HQ).
- Event: Der Anführer startet es am Nest, 30 Minuten Dauer, danach Wartezeit.
- Mitglieder greifen den Dodo per Rallye an (vorhandenes Rallye-System, neuer Zieltyp).
- Der Server bestimmt Schaden, Rang und Belohnung aus dem Wirtschaftsbuch. Der Browser bestimmt nichts Verbindliches.
- Persönliche Belohnung nach erreichter Schadensstufe, dazu eine Belohnung für die ganze Allianz.

## Nicht-Ziele
- Kein zweites Nest, kein Eventkalender, keine serverweite Event-Rangliste (Masterplan 11.5 kommt später).
- Keine Teilnahme ohne Allianz, kein Event ohne stehendes Dodonest.
- Kein Dodo-Event für einzelne Spieler.

## Ansätze
- **A (gewählt vom Auftraggeber): Gemeinsame Rallyes gegen das Nest.** Nutzt `rallyEngine.ts`, Truppen und Kampfkraft kommen aus dem Buch. Truppen werden nur verletzt (Heilung vorhanden).
- B (verworfen): Einzelangriffe ohne Rallye. Einfacher, aber weniger Zusammenspiel.

## Entwurf
**Gebäude.** Neue Bauart `dodonest` neben `hq`, `hq2`, `totem` in `allianceConstruction.ts`. Gleiche Bauweise (Trupps arbeiten, HP wachsen). Eines je Allianz. **Das Nest muss im Allianzgebiet stehen**, das durch die Totems markiert ist (gleiche Gebietsprüfung wie beim Bau von Totem und Hauptstützpunkt, nur an verbundenen, aktiven Totems/HQ; Mindestabstand zu anderen Bauwerken wie bisher). Zusätzlich muss der Hauptstützpunkt stehen. Verliert das Nest durch Totem-Verlust den Anschluss, ruht es wie ein Totem, und das Event kann nicht starten. Stufen 1 bis 5, Ausbau mit Allianz-Lagerressourcen durch Anführer/Rang mit Baurecht. Die Stufe bestimmt die höchste Dodo-Stufe und die Belohnungsgröße.

**Event.** Zustand je Allianz: `lastStartAt`, `endsAt`, `dodoLevel`, Schadensliste `{uid → Schaden}`, gestartete Rallye je Spieler `{uid → rallyId}`. Start nur durch Rang mit Eventrecht, wenn die Wartezeit (47 Stunden ab Start) vorbei ist und das Nest steht. Während des Fensters (30 Minuten) ist der Dodo ein Rallye-Ziel mit unendlicher HP; der Schaden jeder Rallye wird addiert. **Rallyes:** Jeder Spieler darf je Event **genau 1 Rallye starten**. Sie wird in der Rallye-Liste des Events **extra gelistet** (eigene Zeile je Starter mit Sammelzeit und Teilnehmern). Beitreten darf ein Spieler so oft, wie er **freie Marschschlangen** hat (`getMaxMarchQueuesForBonfire` in `gameEngine.ts`); die eigene gestartete Rallye belegt ebenfalls eine Schlange. In dieselbe Rallye tritt er nur einmal ein. Ein weiteres Angriffslimit gibt es nicht, es begrenzen Schlangen und Zeit. Fällt das Nest (0 HP), endet das Event sofort, die bisherige Wertung wird ausgezahlt.

**Dodo-Stufe.** Beginnt bei 1, steigt nach einem Event um 1, wenn die Allianz eine Mindestschadenssumme erreicht hat, höchstens bis Nest-Stufe x 2. Höhere Stufe: stärkerer Dodo (gegen Schadensabzug) und bessere Belohnung.

**Belohnung.** Persönlich **abhängig vom eigenen Gesamtschaden, in Stufen** (z. B. Stufe 1 ab 1.000, Stufe 2 ab 2.000 usw. bis zur höchsten Stufe). Je höher die erreichte Stufe, desto höher die Belohnung. Es zählt nur die Schwelle, nicht der Rang gegen andere; die Schwellen wachsen mit der Dodo-Stufe. Ausgezahlt über das Postfach. Die Schadensliste bleibt als Anzeige, bringt aber keine eigene Belohnung. Allianz: Ressourcen ins Allianzlager plus Allianz-XP. Neuer Grundcode im Wirtschaftsbuch (`dodo_event`), vom Server gebucht, nicht vom Browser gemeldet.

**Sicherheit.** Neue Schnittstellen bekommen Anfragelimits. Alle Prüfungen (Rang, Wartezeit, eine Rallye je Spieler, freie Marschschlangen, Nest steht) auf dem Server. Tests für reine Regeln (Rang, Schaden, Belohnung, Stufe) und Serverlogik.

## Etappen (jede einzeln freigegeben, mit Commit)
1. **Gebäude:** Bauart `dodonest`, Bauen, HP, Anzeige auf der Karte, Angriff auf das Nest, Ausbau Stufe 1 bis 5.
2. **Event-Ablauf (Server):** Start, Zeitfenster, Wartezeit, Zustand speichern, Dodo als Rallye-Ziel, Schaden und Angriffszähler.
3. **Belohnung:** Rangliste, Auszahlung (Postfach, Allianzlager, Allianz-XP), Dodo-Stufe.
4. **Oberfläche und Texte:** Eventfenster im Allianzmenü, Zeitanzeige, Schadensliste, Übersetzungen in alle Sprachen, Patchnotes, `docs/api.md`.

## Aufgaben des Umsetzers (eigene Entscheidungen, Werte anpassbar)
Alle Zahlen (Bauaufwand, 30 Minuten, 47 Stunden, Schadensstufen (Schwellen), Belohnungsgrößen, Dodo-Stärke) stehen in einer Konfigurationsdatei `src/shared/dodoEvent.ts` und lassen sich später abstimmen.
