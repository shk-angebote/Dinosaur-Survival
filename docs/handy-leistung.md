# Handy-Leistung: Messung vom 19.12.2026 (Aufgabe 14, Teil 1)

Gemessen wurde am PC (Handy-Fenster 375×812, Pixeldichte 2), gegen den lokalen Server und den fertigen Build `dist/`. **Nicht gemessen** werden konnte die Bildrate: Das Browser-Fenster der Entwicklungsumgebung wird verdeckt nicht gezeichnet (0 Bilder). Echte Bildraten und Speicherverbrauch brauchen ein echtes Handy.

## Messwerte (Fakten)

| Was | Wert |
|---|---|
| Spiel-Code (Build) | 4,06 MB, davon 1,2 MB komprimiert übertragen |
| 3D-Modelle (`public/assets/models`) | 64 Dateien, zusammen 103 MB |
| Ordner `public` gesamt | 143 MB |
| Geladen beim Start des Dorfs (Entwicklungsmodus, ohne Code) | 19 Modelle = 13,7 MB, dazu rund 4 MB Bilder |
| Größte Modelle | Eisdrache 12,8 MB (134.000 Dreiecke, seit 0.29.2 nur noch 1,8 MB und 24.500), Kaya 5,1 MB (30.000), Dino 4,5 MB, Palme 2,5 MB |
| Heldenporträts | 10 Bilder, je 0,7 bis 0,9 MB (JPG) |
| Zeichenfläche auf dem Handy-Fenster | 750×1380 Pixel (Pixeldichte auf höchstens 2 begrenzt) |
| Texturen mit 2048×2048 Pixeln | 45 von 64 Modellen (keine mit 4096) |
| Speicher je Textur-Paar eines Dorfgebäudes | rund 26,6 MB auf der Grafikkarte (jedes Gebäude und jede Ausbaustufe hat eigene Texturen) |
| Palme | 4 Texturen à 2048, rund 85 MB auf der Grafikkarte, für einen Baum |
| Komprimierung (Draco, Meshopt, KTX2) | keine |
| Schatten und Kantenglättung | an (außer bei Software-Grafik) |

## Einschätzung (Annahmen, nicht gemessen)

- **Größtes Risiko ist der Grafikspeicher, nicht die Rechenleistung.** Ein ausgebautes Dorf mit etwa 10 verschiedenen Gebäuden und der Palme kommt rechnerisch auf grob 300 bis 400 MB Texturen. Günstige Android-Handys und iPhones mit wenig Speicher beenden Seiten bei zu hohem Verbrauch von selbst.
- **Erster Start dauert auf Mobilfunk lange.** 13 MB und mehr an Modellen kommen vor dem ersten Dorf. Beim zweiten Start hilft der Zwischenspeicher des Browsers (nicht geprüft, ob der Server dafür richtige Angaben schickt).
- Der Spiel-Code (1,2 MB komprimiert) ist unkritisch.

## Empfehlung in Etappen

1. **Messanzeige im Spiel** (klein): Mit `?perf=1` in der Adresse zeigt das Spiel Bildrate, Dreiecke, Texturen und Speicher an. Damit misst du auf deinem Handy, und wir sehen echte Zahlen.
2. **Texturen verkleinern** (größte Wirkung): Dorfgebäude und Palme von 2048 auf 1024 Pixel. Das spart 75 % Grafikspeicher und macht die Dateien deutlich kleiner. Erst ausprobieren, ob es noch gut aussieht.
3. **Heldenporträts verkleinern**: von rund 0,8 MB auf rund 0,1 MB je Bild (WebP).
4. **Handy-Qualitätsstufe**: auf kleinen Geräten Schatten aus und Pixeldichte 1,5, wenn die Messung es nötig macht.
5. Eisdrache vereinfachen: erledigt mit 0.29.2 (31.12.2026).

## Messanzeige im Spiel (seit 19.12.2026)

`?perf=1` an die Adresse hängen (zum Beispiel `http://<Adresse>/?perf=1`), dann zeigt das Spiel oben links: Bildrate, schlechtestes Bild der letzten Sekunde, je 3D-Ansicht (Dorf, Weltkarte) Zeichenaufrufe, Dreiecke, Texturen, Geometrien, Zeichenfläche, dazu Fenstergröße, Pixeldichte und (nur Chrome/Android) JS-Speicher. `ruht` bedeutet, die Ansicht hat in der letzten halben Sekunde nichts gezeichnet. Der Schalter bleibt im Browser gespeichert; `?perf=0` schaltet ihn aus. Code: `src/perfOverlay.ts`, Tests: `tests/perfOverlay.test.ts`.

Erste Zahl vom PC (Dorf direkt nach dem Start, Signalfeuer Stufe 0): 100 Zeichenaufrufe und rund 529.000 Dreiecke je Bild. Das ist für Handys hoch und sollte auf einem echten Gerät geprüft werden.

## Messung auf einem echten Handy: iPhone 13 (19.12.2026)

Safari, Dorf mit Signalfeuer Stufe 8 und mehreren Gebäuden auf Stufe 5 bis 7, Stromsparmodus **aus** (an: genau 30 FPS, das ist die Grenze von iOS, kein Spielproblem).

| Messwert | Dorf |
|---|---|
| Bildrate | 57 FPS |
| Schlechtestes Bild | 26 ms |
| Zeichenaufrufe | 375 |
| Dreiecke je Bild | 636.600 |
| Texturen | 24 |
| Geometrien | 357 |
| Pixeldichte des Handys | 3 (das Spiel begrenzt auf 2) |

**Einschätzung:** Auf einem iPhone 13 läuft das Dorf flüssig. Das Gerät gehört aber zu den schnelleren. Rund 640.000 Dreiecke und 375 Zeichenaufrufe sind für ältere iPhones und günstige Android-Handys viel. Nicht gemessen: Bildrate nach längerer Spielzeit (Wärme), Speicherverbrauch, Weltkarte mit vielen Objekten, schwächere Geräte. Entscheidung über Optimierungen (Texturen verkleinern, Dreiecke senken) erst nach einer Messung auf einem mittleren oder älteren Android-Handy.

## Grafikspeicher (31.12.2026, Patch 0.29.3)

Anlass: Ein iPhone lud das Spiel mehrmals neu (Startbild), meist beim Losschicken eines Trupps mit dem Eisdrachen. iOS beendet eine Seite, die zu viel Speicher belegt. Gemessen am PC im Handyformat (390 × 800, Pixeldichte 1), nur die Bilder im Grafikspeicher:

| Lage | vorher | nachher |
|---|---|---|
| Weltkarte offen, Dorf unsichtbar, ein Eisdrache unterwegs | 195 MB | 74 MB |
| Dorf offen, Weltkarte vorher besucht | 195 MB | 115 MB |

- Die unsichtbare Ansicht gibt ihre Bilder frei und lädt sie beim Zurückwechseln neu (`src/services/gpuMemory.ts`).
- Dino-Vorschauen (Kampf, Jagdfenster, Bestiarium) wurden nie ganz beendet, jede ließ eine 3D-Fläche zurück. Immer `closeRenderer()` benutzen.
- Modelldateien, die sich ändern, brauchen eine neue Nummer in der Adresse (`?v=2`).

## Weit ausgebautes Dorf auf Handys (31.12.2026, Patch 0.29.5)

Anlass: Nach 0.29.3 startete das Spiel auf einem iPhone noch einmal neu, zuletzt beim Wechsel von der Weltkarte ins Dorf. Gemessen am PC im Handyformat (390 × 760, Zeichenfläche mit Pixeldichte 2), alle Gebäude auf Stufe 25 (`?dorftest=1`). Gezählt sind Bilder, Formen und Zeichenflächen im Grafikspeicher (Zeichenfläche geschätzt) plus entpackte Bilder im Arbeitsspeicher, ohne den Spielcode:

| Lage | vorher | nachher |
|---|---|---|
| Dorf, alle Gebäude einmal gesehen (Höchststand) | 541 MB | 245 MB |
| Weltkarte offen | 406 MB | 194 MB |
| Zurück im Dorf | 468 MB | 224 MB |

- Handys und Tablets verkleinern die Bilder der Gebäude und der Palme beim Laden von 1024 auf 512 Pixel (`shrinkModelTextures` in `src/services/gpuMemory.ts`, Größen `PHONE_COLOR_SIZE` und `PHONE_DETAIL_SIZE`). Mit 768 statt 512 für die Farbbilder wären es rund 50 MB mehr. Der PC behält 1024.
- Alte Ausbaustufen eines Gebäudes werden freigegeben, sobald die neue steht (`dropOtherSiteTiers`). Vorher blieben sie bis zum Neuladen liegen.
- Beim Zurückwechseln ins Dorf wird erst die Karte freigegeben, dann kommen die Bilder zu je vier hoch, statt alle auf einmal (`uploadNext`).
- Nicht geprüft: ein echtes iPhone. Dass der Speicher die Ursache der Neustarts ist, ist wahrscheinlich, aber nicht bewiesen.

## Schwarzes Dorf, schwarze Karte (31.12.2026, Patch 0.33.1)

Handys können einer Seite die 3D-Grafik entziehen, bei knappem Speicher oder im Hintergrund. Das Spiel hat darauf nicht reagiert: Dorf und Karte blieben schwarz, und wenn das Gerät die Grafik zurückgab, fehlte das Umgebungslicht.

- `src/services/contextGuard.ts` sieht alle 1,5 Sekunden nach und baut die Zeichenfläche neu auf, wenn das Gerät sie nicht selbst zurückgibt. Nach drei Fehlversuchen kommt ein Hinweis mit „Neu laden“.
- Jeder Fall geht als Meldung `gpu` an den Server, mit den letzten Schritten.
- Geprüft am PC mit absichtlich entzogener Grafik. Nicht geprüft: ein echtes iPhone, und warum es die Grafik entzieht.

## Unsichtbare Weltkarte im Dorf (01.01.2027, Patch 0.38.2)

Anlass: Ein iPhone startete das Spiel neu, kurz nachdem das Profilfenster geschlossen wurde. Die Weltkarte war seit dem Start nicht offen.

- Die Karte legte ihre Zeichenfläche beim Start in voller Größe an und gab sie erst nach dem ersten Besuch frei. Änderte sich im Dorf die Fenstergröße, holte sie sich die Fläche zurück. Beides ist behoben (`setVisible` und `resize` in `src/worldmap3d.ts`).
- Das Profil selbst räumt nach dem Schließen auf. Offen kostet es rund 26 MB zusätzlich (eigene 3D-Ansicht), der Reiter Skins rund 16 MB für Bilder.
- Nicht bewiesen: dass der Speicher die Ursache dieses Neustarts war. Nicht geprüft: ein echtes iPhone.

## Marschlinien auf der Weltkarte (01.01.2027, Patch 0.38.3)

Anlass: fünf Neustarts eines iPhones auf oder kurz nach der Weltkarte (01:52 bis 02:19 Uhr), meist nachdem ein Trupp losgeschickt wurde.

- Lag das Marschziel hinter der Kamera (Richtung unterer Bildrand), wurde die Linie durch die Perspektive rund 190.000 Punkte lang. Sie ist gestrichelt, bewegt und hatte einen Leuchtschein als Filter, und wird etwa zwölfmal pro Sekunde neu gezeichnet.
- `clipToScreen` (`src/game/screenLine.ts`) kürzt jede Linie auf den Bildschirm: im selben Fall 346 Punkte. Der Leuchtschein ist jetzt eine breite, blasse zweite Linie ohne Filter.
- Der 3D-Speicher war dabei unauffällig: 161 MB vor und nach dem Losschicken. Auch Heldenbilder waren im Entsenden-Fenster nicht geladen.
- Nicht bewiesen: dass die Linie die Ursache der Neustarts war. Dafür müsste man es auf einem iPhone messen.
- Absturzmeldungen nennen ab jetzt im Feld `note` die Spielversion, in der es passiert ist (kommt beim Build aus `patchnotes/`).

## Dauerlast der Weltkarte (01.01.2027, Patch 0.38.5)

Anlass: Auch mit 0.38.3 startete ein iPhone auf der Weltkarte neu (13:05 Uhr). Der Speicherstand war mit rund 165 MB unauffällig, darum wurde diesmal gemessen, was laufend neu erzeugt wird. Gemessen am PC im Handyformat (390 × 844), Karte offen, ohne Eingaben:

| Messwert | vorher | nachher |
|---|---|---|
| Neu gebaute Elemente der Namensschilder je Sekunde | rund 1.700 | praktisch 0 |
| Neu gebaute Elemente der kleinen Karte je Sekunde | rund 230 | praktisch 0 |
| Skelett-Uploads an die Grafik je Bild | 77 (bei 5 Dinos im Bild) | 9 |
| Bilder im Grafikspeicher der Karte (Anzahl) | 80 | 20 |

- Alle Schilder wurden jede Sekunde weggeworfen und neu gebaut, jedes mit eigener Grafikebene. `patchButtons` und `patchSvg` (`src/game/patchList.ts`) tauschen nur noch geänderte Einträge aus, auch bei den Marschlinien.
- `SkeletonUtils.clone` gibt jedem Körperteil ein eigenes Skelett. Bewegliche Figuren auf der Karte immer mit `cloneRigged` kopieren und mit `releaseRig` freigeben (`src/services/sharedSkeleton.ts`), vorher blieben die Skelette im Grafikspeicher liegen.
- Dinos außerhalb des Bildschirms bewegen sich nicht mehr.
- Absturzmeldungen nennen im Feld `note` jetzt auch das letzte Lebenszeichen (alle 3 Sekunden): Sekunden seit dem Start, offene Ansicht, Bilder je Sekunde, Zeichenaufrufe, Texturen, Formen und Zahl der Seitenelemente.
- Nicht bewiesen: dass diese Last die Ursache der Neustarts war. Nicht geprüft: ein echtes iPhone.

## Modelle auf dem Gerät behalten (0.45.1)

- Der Build berechnet für jede Datei unter `public/assets` einen Fingerabdruck des Inhalts (`src/server/assetHashes.ts`, Liste in `dist/asset-versions.json`). Die 3D-Lader hängen ihn an die Adresse (`?v=…`, `src/services/assetCache.ts`), und der Server erlaubt dafür ein Jahr Behalten ohne Nachfrage (`assetCacheControl` in `src/shared/assetVersions.ts`).
- Ändert sich ein Modell, ändert sich die Adresse, und das Gerät lädt nur dieses Modell neu. Von Hand ist nichts zu tun.
- Gemessen mit Edge (02.01.2027, Testspiel, Start bis Dorf): erstes Öffnen 20,2 MB, davon 11,7 MB Modelle. Zweites Öffnen und Öffnen nach einem neuen Build: 0 MB Modelle.
- Grenze: Räumt das Gerät seinen Speicher auf, lädt es erneut. Gegen vollen Grafikspeicher hilft das nicht.
- Der eingebaute Testbrowser der Claude-App behält grundsätzlich nichts, dort lässt sich das nicht messen.
