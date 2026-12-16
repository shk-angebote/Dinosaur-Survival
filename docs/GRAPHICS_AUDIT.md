# GRAPHICS_AUDIT.md – Bestandsaufnahme der Grafik (Phase 1)

Stand: 16.12.2026, Branch `alpha-0.1`. Nur gelesen und gezählt, **am Spielcode wurde nichts geändert**. Einzige neue Datei ist dieser Bericht. (Zum Messen der Paketgröße wurde einmal `npm run build` ausgeführt; der Ordner `dist/` ist von Git ausgeschlossen.)

Ehrlich getrennt: **Fakt** = im Code oder in den Dateien nachgesehen, **Nicht gemessen** = nur vermutet, **Empfehlung** = meine Einschätzung.

## 1. Kurzfassung

- Die Grafik besteht aus **zwei großen, getrennten 3D-Ansichten**: Dorf (`src/village3d.ts`, 4.048 Zeilen) und Weltkarte (`src/worldmap3d.ts`, 4.155 Zeilen). Dazu kommen kleine Zusatz-Ansichten (Heldenfenster, Dino-Vorschauen).
- Fast alles im Dorf ist **aus einfachen Formen im Code gebaut** (Zylinder, Kegel, Würfel), nicht aus Modellen. Die 16 Gebäude sind solche Code-Konstruktionen.
- Echte Modelle (GLB) gibt es nur für **Dinos, Helden (Kaya), Dino-Nest und seit 15.12. die Dorf-Palmen**.
- Viele Dinge, die der Auftrag verlangt, gibt es schon in Ansätzen: Instancing, Software-Grafik-Notlauf, Schatten, Nebel, Wetter, Glut-Partikel, bewegte Dorfbewohner, gemalte Siedlungs-Skins. Es fehlen: Grafikprofile (LOW bis ULTRA), Komprimierung der Modelle und Texturen, LOD, ein Asset-Verwalter.
- **Größtes Risiko für Handys:** 48 MB Modelle, 32 MB unbenutzte-wirkende Bilder in `public/assets/aistudio`, ein Programmpaket von 4,1 MB (1,2 MB gepackt), keine Grafikstufen.

## 2. Aufbau der Grafik (Fakt)

| Teil | Datei | Aufgabe |
|---|---|---|
| Dorf-Ansicht | `src/village3d.ts` (Klasse `Village3DController`) | eigener WebGL-Renderer, Szene, Kamera, Licht, 16 Gebäude, Boden, Dorfbewohner, Glut |
| Dorf-Landschaft | `src/villageScenery.ts`, `src/villageGround.ts` | Vulkan, Palmen (jetzt Modell), Farne, Felsen, Knochen; Bodentextur und Wege |
| Weltkarte | `src/worldmap3d.ts` (Klasse `WorldMap3DController`) | eigener Renderer, Kontinent, Siedlungen, Sammelstellen, Dinos, Märsche, Vulkan, Allianzbauten |
| Weltkarte Gelände | `worldLandscape.ts`, `worldBiomes.ts`, `worldZonesOverlay.ts`, `worldNestArt.ts` | Bäume/Büsche, Biome, Gebietsgrenzen, Nester |
| Gemalte Effekte | `src/paintedEffects.ts` | Flammen und Rauch auf gemalten Siedlungsbildern |
| Modell-Lader | `services/ownDinoModelLoader.ts`, `marchCreatures.ts`, `icyDragonModelLoader.ts`, `heroModelViewer.ts` | je ein eigener `GLTFLoader` |
| Oberfläche | `src/components/*.tsx` (React) plus `src/game/gameRuntime.js` (HTML-Texte im Code) und 419 KB CSS in `src/styles/` | Fenster, Leisten, Menüs |

Die Verbindung zwischen Spiel und 3D läuft über Schnappschüsse (`VillageSnapshot`, `BuildingSnapshot`, `WorldMapEntitiesPayload`): die 3D-Ansicht bekommt Daten und zeichnet, sie entscheidet keine Spielregeln. **Das ist gut und deckt die Trennungsregel aus dem Auftrag bereits ab.**

Die vom Auftrag vorgeschlagenen Bausteine gibt es nur teilweise:

| Zielbild | Heute |
|---|---|
| GraphicsEngine / SceneManager | in den zwei Controller-Klassen, nicht getrennt |
| CameraController | als Methoden (`applyCameraTransform`, `updateCameraTransform`) |
| LightingManager | im Dorf fest im `init` (Halbkugel-, Haupt-, Gegenlicht, Feuer-Punktlicht) |
| AssetManager | nicht vorhanden, vier einzelne Lader mit eigenem Zwischenspeicher |
| ParticleManager | Glut als `InstancedMesh` im Dorf, Weltkarte `initCalderaEmbers` |
| LODManager | nicht vorhanden |
| GraphicsSettings | nicht vorhanden, nur die Ja/Nein-Prüfung `detectSoftwareWebGL()` |

## 3. Dorf (Fakt)

- **Kamera:** feste Blickrichtung (`FIXED_CAM_DIR`), Zoom 15 bis 42, begrenzter Bereich `PAN_BOUNDS`, Wischen/Mausrad. Isometrisch im Sinne des Auftrags, kein Drehen.
- **Licht:** Halbkugellicht, ein Hauptlicht mit Schatten (Schattenkarte 1024 × 1024), ein blaues Gegenlicht, ein flackerndes Punktlicht am Signalfeuer, Umgebungsbeleuchtung aus `RoomEnvironment`. Tonemapping ACES. Nebel und Lichtfarbe wechseln mit dem Wetter (Ruhe/Aschesturm/Kältesturm).
- **Renderer:** Pixeldichte höchstens 2, Kantenglättung an, ohne Grafikkarte (Software-WebGL) werden Schatten, Glättung und Gras abgeschaltet und die Bildrate gedrosselt.
- **16 Gebäude** (`BuildingId`): Signalfeuer, Hütten, Steinbruch, Holzfäller, Jäger, Schleuderer, Keulenkämpfer, Dino-Reiter, Heldenhöhle, Werkstatt, Späher, Krankenlager, Friedhof, Markt, Lager, Palisade. Jedes ist in einer eigenen Funktion `buildXxx` aus Formen zusammengesetzt.
- **Gebäudestufen:** Maximalstufe 25 (`buildingRules.ts`). Sichtbar sind **6 Ausbaustufen** (`min(5, Stufe/5)`): Urzeit-Bau, Bronze-Ausbau, Obsidian-Bastion und weitere. Der Ausbau fügt Zusatzteile (Ring, Pfosten, Kristalle) hinzu und tauscht Materialien; zusätzlich wächst das Gebäude leicht. Das entspricht dem Auftrag „nicht nur andere Farbe“ **teilweise**: es kommen echte Teile dazu, aber alle Gebäude bekommen dieselben Zusätze (`buildEpicUpgradeRig`).
- **Gemalte Siedlungs-Skins:** Die Hauptsiedlung kann als **flaches gemaltes Bild** erscheinen (`settlement_default.webp`, `lava_citadel.webp` usw.) mit überlagerten Flammen/Rauch (`paintedEffects.ts`). Bei aktivem Skin werden die 3D-Gebäude ausgeblendet (`replaceWithCustomSkin`). **Wichtig für die Planung:** neue 3D-Gebäude und diese Skins stehen in Konkurrenz.
- **Landschaft:** Boden aus einer erzeugten Textur mit Wegen, Vulkan im Norden, 70 Palmen (Modell), 150 Farne, 48 Felsen, Knochen, bis 1.400 Grasbüschel, Lavapfützen, bewegte Dorfbewohner (nur Figuren aus Formen, Beine pendeln).
- **Leistungsfreundlich schon heute:** Palmen, Farne, Felsen und Gras sind `InstancedMesh` (ein Zeichenaufruf pro Sorte); Materialien werden geteilt; Berechnungsobjekte werden wiederverwendet („zero GC“ im Zeichenlauf).

## 4. Weltkarte (Fakt)

- Eigener Renderer, **Schatten aus** (`shadowMap.enabled = false`), Kontinent als große Bodentextur mit Biomen (Wald, Wiese, Steppe, Asche, Lava), Vulkan in der Mitte, Raster, Gebietsgrenzen und Nebel (K6).
- **Bäume:** bis 1.200 (bei schwacher Grafik 300) als Instancing aus je 3 Formen (Stamm, zwei Kegel), Büsche bis 1.800. Platz machen für Siedlungen übernimmt `updateClearings`. Felsen 260 Stück.
- **Siedlungen:** Modell aus Formen oder gemaltes Bild; Sammelstellen aus Formen; Dinos und Märsche als GLB-Modelle mit Formen-Ersatz, solange das Modell lädt.
- Zusätzliche Mini-Renderer für Vorschaufenster (Kampf-Dino, T-Rex, Spinosaurus, Triceratops, Eisdrache, Kaya): **jeder hat einen eigenen WebGL-Kontext.** Browser (vor allem auf dem Handy) erlauben nur wenige gleichzeitige Kontexte; die Vorschauen werden beim Schließen aufgeräumt (`cleanup…`), das ist gut, sollte aber im Test geprüft werden.

## 5. Modelle und Bilder (Fakt)

**GLB-Modelle** (`public/assets/models`, zusammen **48 MB**):

| Modell | Größe |
|---|---|
| `textures/icy_dragon.glb` | 13,4 MB |
| `heroes/kaya.glb` | 5,3 MB |
| `textures/dinosaur.glb` | 4,7 MB |
| `textures/triceratops.glb` | 3,1 MB |
| `dinonest.glb` | 3,0 MB |
| `scenery/palme.glb` | 2,6 MB |
| `textures/spoinosaurus animated…glb` | 1,9 MB |
| übrige 17 Dino-/Boss-Modelle | je 0,3 bis 1,0 MB |

Auffällig: Die drei größten Dino-Dateien und der Eisdrache liegen in `textures/` mit eingebauten großen Texturen. Es gibt **keine** Komprimierung: kein Meshopt, kein Draco, kein KTX2 (nichts davon im Projekt oder in `package.json`).

**Bilder:** `public/assets/aistudio` hat **32 MB** (über 40 PNG/JPEG, größte 3,7 MB) und stammt aus AI Studio. Nur zwei Stellen im Code verweisen dorthin (`settlementSkins.ts`, `gameRuntime.js`, zusammen 2 Treffer). **Vermutung (nicht geprüft): der größte Teil ist ungenutzt.** Das kostet nur dann Ladezeit, wenn die Dateien im Build mitgeliefert werden; sie werden aber im Hosting-Paket mitkopiert. Dazu 1 MB Siedlungs-/Skin-Bilder (WebP, gut) und 8,3 MB Heldenporträts (JPEG/PNG, 0,5 bis 0,9 MB je Bild, im Programmpaket).

**Programmpaket (`npm run build`):** `index-*.js` **4,1 MB** (gepackt 1,2 MB), CSS 444 KB, alles in **einem** Stück. Das Warnsignal von Vite („über 500 KB“) wird ausgegeben. Dorf und Weltkarte werden nicht nachgeladen; nur `heroModelViewer` ist abgetrennt.

## 6. Leistung (überwiegend **nicht gemessen**)

Gemessen wurde nichts auf einem Handy. Aus dem Code lassen sich diese Risiken ablesen:

1. **Keine Grafikstufen.** Es gibt nur „Software-Grafik ja/nein“. Ein schwaches Handy mit echter GPU bekommt dieselbe Ladung wie ein starker PC (Schatten, 2× Pixeldichte, Glättung, 1.200 Bäume, 1.400 Gras).
2. **Pixeldichte 2** auf Handys mit 3-facher Dichte ist ein Kompromiss, aber ohne automatische Anpassung an die Bildrate.
3. **Dateigewicht** (Abschnitt 5): Modelle laden einzeln und ohne Komprimierung. Zusammen mit dem 4,1-MB-Programmpaket ist der Erststart auf Mobilfunk langsam.
4. **Drei bis fünf WebGL-Kontexte** je nach geöffneten Fenstern.
5. **Dorf-Gebäude sind viele Einzelteile** (jedes Gebäude = viele kleine Meshes plus 6 Ausbaustufen als versteckte Gruppen im Speicher). Die Zahl der Zeichenaufrufe ist **nicht gemessen**; sie dürfte deutlich über den Instancing-Gruppen liegen.
6. **Aufräumen:** In der Weltkarte gibt es saubere `dispose`-Funktionen für Dinos und Märsche (Zeilen um 1242 und 1526). Für das Dorf wurde bei der Prüfung nur `pmrem.dispose()` gefunden; ob beim Verlassen der Ansicht alles freigegeben wird, ist **offen** und sollte gemessen werden.
7. **Schwache Rechner ohne GPU** werden berücksichtigt (gedrosselte Bildrate per `fenceSync`), das ist eine Stärke.

## 7. Was bei Änderungen geschützt werden muss (Fakt aus Code und CLAUDE.md)

- Die 3D-Ansichten bekommen nur **Schnappschüsse**; Spielregeln liegen im Server (`src/shared`, `src/server`). Solange das so bleibt, ist Grafik austauschbar ohne die Spiellogik anzufassen.
- Tests, die Grafik-nahe Regeln sichern: `villageScenery.test.ts`, `villageGround.test.ts`, `villageFire.test.ts`, `villageI18n.test.ts`, `world*.test.ts`, `worldVillageArt.test.ts`. Gebäude-Schnittstelle (`BuildingId`, `BUILDING_LAYOUTS` mit Position, Radius, Trefferhöhe) wird vom Anklicken und von den Beschriftungen benutzt.
- Gebäude-IDs, Stufenzahl (25) und die Zuordnung Stufe → Ausbau (`Stufe/5`) stehen in Regeln und Anzeige; ein neues Modell muss dazu passen.
- **Anmerkung zum Auftragstext:** „Adminsystem“ und „Events“ als fertige Systeme gibt es laut `CLAUDE.md` (Abschnitt „Bewusst nicht Teil von Alpha 0.1“) nicht oder nur teilweise. Das betrifft die Grafik nicht, ist aber bei „Regressionsprüfung“ zu beachten.

## 8. Abhängigkeiten (Fakt)

- `three` 0.187, `react` 19, `vite` 8. `GLTFLoader`, `SkeletonUtils`, `RoomEnvironment` kommen aus `three/addons` (schon vorhanden). **`MeshoptDecoder`, `DRACOLoader` und `KTX2Loader` gehören ebenfalls zu `three/addons`**; es wäre also **kein neues Paket** nötig, nur zusätzliche Dateien für den Decoder (Meshopt ist reiner JavaScript-Code und der einfachste Anfang).
- **Meshy Pro** (laut Auftrag gesetzt) ist ein **kostenpflichtiger externer Dienst**. Nach `CLAUDE.md` Regel 6 brauche ich vor der Nutzung deine ausdrückliche Zustimmung, und ich kann bei Meshy keine Modelle erzeugen: Das Anlegen dort machst du, ich bearbeite die gelieferten Dateien (Blender ist bei dir vorhanden und funktioniert, wie ich es mit deinem Heldenmodell getestet habe).
- Praktische Grenze, die ich heute gesehen habe: Das Weltkarten-Baumpaket `Baum/weltkarte/tree.glb` hat 240.000 Dreiecke und ist so nicht einsetzbar. **Meshy-Ergebnisse müssen deshalb von Anfang an mit einer Dreiecksgrenze bestellt werden** (Vorschlag unten).

## 9. Vorschlag für die Polygon- und Dateigrenzen (Empfehlung, noch nicht beschlossen)

| Objekt | Dreiecke | Datei |
|---|---|---|
| Gebäude, Hauptgebäude (Signalfeuer) | bis 6.000 | bis 1,5 MB |
| normale Gebäude | bis 3.000 | bis 0,8 MB |
| Baum / Palme auf der Weltkarte (mit Instancing) | bis 600 | unter 150 KB |
| Baum / Palme im Dorf | bis 2.000 | unter 400 KB |
| Texturen | höchstens 1024², wenn möglich 512² | WebP oder später KTX2 |

## 10. Empfohlene Reihenfolge für Phase 2 (Grafikarchitektur)

Kleine Schritte, jeweils mit Test und Commit, ohne dass sich das Aussehen ändert:

1. **Grafikstufen** `LOW / MEDIUM / HIGH / ULTRA` als eine kleine Datei (`GraphicsSettings`): steuert Pixeldichte, Schatten, Baum- und Grasanzahl; Voreinstellung aus dem Gerät, später ein Schalter in den Einstellungen. Ersetzt nur die jetzigen festen Zahlen, Aussehen auf HIGH = heute.
2. **Gemeinsamer Modell-Lader** (`AssetManager`): ein Zwischenspeicher, eine Stelle für Meshopt/KTX2, die vier vorhandenen Lader rufen ihn auf.
3. **Aufräum-Prüfung des Dorfs** und Messung (Zeichenaufrufe, Dreiecke, Speicher) mit `renderer.info`, Ergebnis in `PERFORMANCE_REPORT.md`.
4. **Programmpaket teilen** (Dorf und Weltkarte nachladen) und die 32 MB in `aistudio` prüfen (nur nach deiner Freigabe aufräumen, nichts wird ohne Zustimmung gelöscht).
5. Erst danach Phase 3 (Mustersiedlung): Wichtige Vorfrage ist, wie die **gemalten Skins** und die **neuen 3D-Gebäude** zusammenspielen sollen.

## 11. Offene Entscheidungen für dich

1. **Meshy Pro:** Soll ich davon ausgehen, dass du es bezahlst und die Modelle selbst dort erzeugst (nach einer Liste und Vorgaben von mir)? Das ist die einzige Stelle mit Kosten.
2. **Gemalte Skins vs. 3D-Gebäude:** Die gemalte Hauptsiedlung (heute Standard auf der Weltkarte und im Dorf wählbar) verdeckt die 3D-Gebäude. Soll der 3D-Standard das gemalte Dorf ablösen, oder beides nebeneinander bleiben?
3. **Handy-Ziel:** Welches Gerät ist dein Mindest-Handy? Dann kann ich die Grenzen aus Abschnitt 9 daran ausrichten.
4. **Mustersiedlung zuerst nur im Dorf,** die Weltkarte später (Empfehlung), oder beides parallel?

## 12. Nicht gemessen / bekannte Lücken dieses Berichts

- Keine Bildraten-, Dreiecks- oder Speichermessung (kein Handy, kein Profiler gelaufen).
- Die 16 Gebäudefunktionen wurden nach Namen und Aufbau erfasst, nicht einzeln auf ihre Dreieckszahl untersucht.
- Welche Dateien in `public/assets/aistudio` tatsächlich verwendet werden, ist nur über zwei Textstellen grob geprüft, nicht Datei für Datei.
- Die Oberfläche (React/CSS) wurde nur nach Umfang erfasst, nicht auf Einheitlichkeit oder Handy-Tauglichkeit bewertet. Das gehört in Phase 7.
