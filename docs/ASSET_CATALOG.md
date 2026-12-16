# ASSET_CATALOG.md – 3D-Modelle für die Mustersiedlung

Stand: 16.12.2026. Entscheidung des Auftraggebers: **3D-Modelle statt gemaltem Dorf, zuerst die Siedlung (Dorfansicht), Weltkarte später.** Modelle entstehen in Meshy (Auftraggeber), Nachbearbeitung und Einbau durch Claude. Verfahren: `docs/MESHY_WORKFLOW.md`, Stil: `docs/ART_DIRECTION.md`.

## 1. Was im Spiel schon feststeht (Fakt, aus `src/village3d.ts`)

| Gebäude | Spiel-Kennung | Platz im Dorf (x, z) | Radius | Trefferhöhe |
|---|---|---|---|---|
| Großes Signalfeuer | `bonfire` | 0, 0 (Mitte) | 2,35 | 3,4 |
| Wohnhütte | `hut` | 7,0 / −7,2 | 2,35 | 2,7 |
| Jagdhütte | `hunter` | 9,8 / −1,2 | 2,1 | 2,3 |
| Holzfäller-Camp | `lumber` | −9,8 / −1,2 | 2,1 | 2,3 |
| Steinbruch | `quarry` | −6,8 / −7,6 | 2,15 | 2,6 |

- Die Kamera schaut **von Süden (+Z) schräg von oben** auf das Dorf, fester Winkel, Zoom 15 bis 42. Die **Vorderseite jedes Gebäudes zeigt nach +Z** (zur Kamera). Die Beschriftung hängt vorne davor.
- Stufen: höchstens **25**. Heute gibt es 6 Ausbaustufen (Stufe ÷ 5, abgerundet).
- Maße sind nur Verhältnisse: Ich skaliere jedes Modell beim Einbau auf den Platz (Durchmesser ≈ 2 × Radius, plus Terrassenplatte). **Wichtig sind die Proportionen**, nicht der Zahlenwert aus Meshy.

## 2. Gebäudestufen (Vorschlag, bitte bestätigen)

Pro Gebäude **drei Modelle**, die sich in der Bauweise unterscheiden, nicht nur in der Farbe:

| Aussehen | Gilt für Stufe | Charakter |
|---|---|---|
| **A – Urzeit** | 1 bis 4 | einfache primitive Holzkonstruktion, Stroh/Fell, kleine Fläche |
| **B – Ausbau** | 5 bis 14 | stabiler, Steinfundament, größere Dächer, Zusatzdetails (Werkzeug, Knochen, Vorräte) |
| **C – Vollausbau** | 15 bis 25 | imposant, Basaltsockel, geschnitzte Pfosten, eigene Dekoration, Glutschein |

Die vorhandenen Zusätze der 6 Ausbaustufen (Ring, Pfosten, Kristalle) bleiben als Schicht obendrauf **oder** entfallen, sobald das Modell gleichwertige Details hat (Entscheidung beim Einbau, nach Ansehen im Spiel).

## 3. Katalog der ersten Bestellung (Mustersiedlung)

Dreiecksgrenzen und Dateigrenzen: `docs/GRAPHICS_AUDIT.md` Abschnitt 9. Texturen höchstens 1024 × 1024.

| Nr. | Asset | Aussehen | max. Dreiecke | max. Datei | Besonderheit |
|---|---|---|---|---|---|
| 1 | Signalfeuer | A | 10.000 | 1,3 MB | **ohne Flamme und Rauch**, die macht das Spiel selbst (Licht, Partikel) |
| 2 | Signalfeuer | B | 12.000 | 1,6 MB | wie 1 |
| 3 | Signalfeuer | C | 14.000 | 2,0 MB | wie 1 |
| 4 | Wohnhütte | A | 3.000 | 0,8 MB | eine Gruppe von 2–3 Hütten auf einer Plattform |
| 5 | Wohnhütte | B | 3.500 | 0,9 MB | |
| 6 | Wohnhütte | C | 4.000 | 1,0 MB | |
| 7 | Jagdhütte | A | 3.000 | 0,8 MB | Trockengestell für Felle/Fleisch, Speere |
| 8 | Jagdhütte | B | 3.500 | 0,9 MB | |
| 9 | Jagdhütte | C | 4.000 | 1,0 MB | |
| 10 | Holzfäller-Camp | A | 3.000 | 0,8 MB | Stämme, Axt im Block |
| 11 | Holzfäller-Camp | B | 3.500 | 0,9 MB | |
| 12 | Holzfäller-Camp | C | 4.000 | 1,0 MB | |
| 13 | Steinbruch | A | 3.000 | 0,8 MB | Basaltbrocken, einfache Hebevorrichtung |
| 14 | Steinbruch | B | 3.500 | 0,9 MB | |
| 15 | Steinbruch | C | 4.000 | 1,0 MB | |

**Empfohlene Reihenfolge (Credits sparen):** zuerst **Nr. 1 (Signalfeuer A)** und **Nr. 4 (Wohnhütte A)** als Probe. Sehen sie im Spiel gut aus und passen zusammen, werden die übrigen bestellt. Passt der Stil nicht, wird nur der Prompt angepasst, bevor viel Guthaben verbraucht ist.

**Stand 16.12.:** Nr. 1 liegt als Probe vor (`Sf1.glb`, 5 Mio. Dreiecke, 188 MB). Verkleinert auf 9.500 Dreiecke und 1,2 MB (`Sf1_spiel.glb`), Aussehen weitgehend erhalten. Das Signalfeuer steht nur einmal im Dorf, deshalb darf es mehr Dreiecke haben als die anderen Gebäude. **Meshy liefert also hoch aufgelöst, ich verkleinere durch Backen** (Abschnitt 1 im Workflow).

## 4. Landschaft und Dekoration (zweite Bestellung, nach der Probe)

| Nr. | Asset | max. Dreiecke | Hinweis |
|---|---|---|---|
| 16 | Palme (2 Varianten) | 1.500 | **Instancing** im Dorf; vorhanden ist `palme.glb` (2,6 MB), die Dreiecke sind dort noch ok (3.460) |
| 17 | Laubbaum/Nadelbaum (2 Varianten) | 1.500 | für das Dorf, nicht für die Weltkarte |
| 18 | Busch, Farn (je 1) | 400 | Instancing |
| 19 | Felsen groß/klein, Basalt (je 1–2) | 500 | Instancing |
| 20 | Knochen-Dekoration (Rippen, Schädel) | 800 | ersetzt die Formen aus `villageScenery.ts` |
| 21 | Zaun, Fackel, Vorratskorb, Fellrahmen | je 300 | kleine Deko, Instancing |

**Wege und Boden** (Gras, Erde, Basalt, Wege) sind **Texturen, keine Modelle**; sie entstehen im Spiel aus Bildern. Falls du dafür Vorlagen in Meshy erzeugen willst, brauche ich nahtlose Kacheln (512 oder 1024 px).

## 5. Annahmen (dokumentiert, änderbar)

1. Aussehen A/B/C statt 6 Modelle je Gebäude, aus Gründen von Meshy-Guthaben und Dateigröße.
2. Das Signalfeuer ist das größte Modell, weil es der Blickfang ist.
3. Gebäude haben **keine eigene Animation**. Rauch, Flamme, Funken, Fackellicht erzeugt das Spiel.
4. Ein Bewohner-Modell ist nicht Teil der ersten Bestellung (die vorhandenen Figuren bleiben).
