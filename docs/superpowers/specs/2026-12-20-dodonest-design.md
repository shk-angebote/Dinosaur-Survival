# Dodonest und Dodo-Jagd (Allianz-Event nach dem Vorbild der Bärenjagd)

Stand: 20.12.2026. Entwurf, noch nicht freigegeben.

## Absicht
Allianzen bekommen ein eigenes Gebäude, das **Dodonest**, und ein wiederkehrendes Event, die **Dodo-Jagd** (Masterplan 11.1). Ziel: ein regelmäßiger Grund für die Allianz, sich abzusprechen und gemeinsam zu spielen, wie die Bärenjagd bei Whiteout Survival.

## Ziele
- Dodonest als Allianz-Bauwerk im Allianzgebiet (Bau, HP, Besatzung, Angreifbarkeit wie Totem/HQ).
- Event: Der Anführer startet es am Nest, 30 Minuten Dauer, danach Wartezeit.
- Mitglieder greifen den Dodo per Rallye an (vorhandenes Rallye-System, neuer Zieltyp).
- Der Server bestimmt Schaden, Rang und Belohnung aus dem Wirtschaftsbuch. Der Browser bestimmt nichts Verbindliches.
- Persönliche Belohnung nach Rang auf der Schadensliste, dazu eine Belohnung für die ganze Allianz.

## Nicht-Ziele
- Kein zweites Nest, kein Eventkalender, keine serverweite Event-Rangliste (Masterplan 11.5 kommt später).
- Keine Teilnahme ohne Allianz, kein Event ohne stehendes Dodonest.
- Kein Dodo-Event für einzelne Spieler.

## Ansätze
- **A (gewählt vom Auftraggeber): Gemeinsame Rallyes gegen das Nest.** Nutzt `rallyEngine.ts`, Truppen und Kampfkraft kommen aus dem Buch. Truppen werden nur verletzt (Heilung vorhanden).
- B (verworfen): Einzelangriffe ohne Rallye. Einfacher, aber weniger Zusammenspiel.

## Entwurf
**Gebäude.** Neue Bauart `dodonest` neben `hq`, `hq2`, `totem` in `allianceConstruction.ts`. Gleiche Bauweise (Trupps arbeiten, HP wachsen). Eines je Allianz, nur im Startgebiet, erst wenn der Hauptstützpunkt steht. Stufen 1 bis 5, Ausbau mit Allianz-Lagerressourcen durch Anführer/Rang mit Baurecht. Die Stufe bestimmt die höchste Dodo-Stufe und die Belohnungsgröße.

**Event.** Zustand je Allianz: `lastStartAt`, `endsAt`, `dodoLevel`, Schadensliste `{uid → Schaden}`, Angriffszähler `{uid → Zahl}`. Start nur durch Rang mit Eventrecht, wenn die Wartezeit (47 Stunden ab Start) vorbei ist und das Nest steht. Während des Fensters (30 Minuten) ist der Dodo ein Rallye-Ziel mit unendlicher HP; der Schaden jeder Rallye wird addiert. Pro Mitglied höchstens 3 Angriffe je Event (Starter und Teilnehmer zählen). Fällt das Nest (0 HP), endet das Event sofort, die bisherige Wertung wird ausgezahlt.

**Dodo-Stufe.** Beginnt bei 1, steigt nach einem Event um 1, wenn die Allianz eine Mindestschadenssumme erreicht hat, höchstens bis Nest-Stufe x 2. Höhere Stufe: stärkerer Dodo (gegen Schadensabzug) und bessere Belohnung.

**Belohnung.** Nach Ende rechnet der Server die Ränge. Persönlich: Ressourcen und Material nach Rangstufe (Rang 1, 2 bis 3, 4 bis 10, Rest mit Mindestschaden), ausgezahlt über das Postfach. Allianz: Ressourcen ins Allianzlager plus Allianz-XP. Neuer Grundcode im Wirtschaftsbuch (`dodo_event`), vom Server gebucht, nicht vom Browser gemeldet.

**Sicherheit.** Neue Schnittstellen bekommen Anfragelimits. Alle Prüfungen (Rang, Wartezeit, Angriffszahl, Nest steht) auf dem Server. Tests für reine Regeln (Rang, Schaden, Belohnung, Stufe) und Serverlogik.

## Etappen (jede einzeln freigegeben, mit Commit)
1. **Gebäude:** Bauart `dodonest`, Bauen, HP, Anzeige auf der Karte, Angriff auf das Nest, Ausbau Stufe 1 bis 5.
2. **Event-Ablauf (Server):** Start, Zeitfenster, Wartezeit, Zustand speichern, Dodo als Rallye-Ziel, Schaden und Angriffszähler.
3. **Belohnung:** Rangliste, Auszahlung (Postfach, Allianzlager, Allianz-XP), Dodo-Stufe.
4. **Oberfläche und Texte:** Eventfenster im Allianzmenü, Zeitanzeige, Schadensliste, Übersetzungen in alle Sprachen, Patchnotes, `docs/api.md`.

## Aufgaben des Umsetzers (eigene Entscheidungen, Werte anpassbar)
Alle Zahlen (Bauaufwand, 30 Minuten, 47 Stunden, 3 Angriffe, Rangstufen, Belohnungsgrößen, Dodo-Stärke) stehen in einer Konfigurationsdatei `src/shared/dodoEvent.ts` und lassen sich später abstimmen.
