# MESHY_WORKFLOW.md – So entstehen die Gebäude

Stand: 16.12.2026. Meshy Pro wird vom Auftraggeber bezahlt und bedient. Claude erzeugt dort nichts, sondern liefert Vorlagen, verkleinert und baut ein.

**Hinweis:** Wo genau Meshy Optionen wie Stil, Dreieckszahl oder „Remesh/Low-Poly“ anbietet, kann sich ändern und ist hier nicht geprüft. Bitte dort in der Oberfläche nachsehen.

## Ablauf pro Modell

1. **Erzeugen** (Auftraggeber): den Prompt aus Abschnitt 3 in Meshy einfügen (Text-zu-3D). Nach Möglichkeit:
   - Stil: stilisiert/Cartoon (nicht fotorealistisch),
   - **Höchste Qualität exportieren** (die Dreiecksgrenze aus dem Katalog musst du nicht einstellen; Meshy liefert Millionen Dreiecke, ich verkleinere das in Blender, siehe Abschnitt Verkleinern),
   - Pose/Symmetrie: nicht relevant.
2. **Auswählen:** aus den Vorschlägen den besten nehmen, in Meshy „Texturen“ (Farben) erzeugen lassen.
3. **Exportieren:** als **GLB**. Dateiname: `<kennung>_<aussehen>.glb`, z. B. `bonfire_A.glb`, `hut_B.glb`.
4. **Ablegen:** in einem Ordner, z. B. `G:\Games\Ashvale Tribes 3D Modelle\Siedlung\`. Dann Bescheid sagen.
5. **Bearbeiten** (Claude, Blender): Ursprung am Boden in der Mitte, Vorderseite nach +Z, auf Platzgröße skalieren, Dreiecke und Texturen prüfen/verkleinern, wenn nötig.
6. **Einbauen** (Claude): als Austausch für die Formen-Gebäude, mit Notlauf auf die alten Formen, falls ein Modell nicht lädt. Zeigt Screenshots aus dem Spiel.
7. **Abnahme** (Auftraggeber): Aussehen im Spiel, Stil, Lesbarkeit aus der Spielkamera.

## Verkleinern (Claude, Blender) – erprobt am Signalfeuer
1. Grundform: das feine Modell wird zu einer geschlossenen Form umgerechnet (Remesh) und auf die Dreiecksgrenze reduziert. **Reines Reduzieren zerreißt das Modell zu Splittern** (ausprobiert).
2. Neue Texturkoordinaten, dann werden Farbe und Oberflächenrelief vom feinen Modell auf die einfache Form übertragen (Backen), je 1024 × 1024, als JPEG.
3. Ursprung unten in der Mitte, auf Spielgröße skaliert, Export als GLB. Dauer ca. 3 Minuten je Modell.
4. Grenze: dünne Teile unter etwa 1,5 cm (Seile, feine Leitersprossen) werden zu Textur statt Form.

## Abnahme-Checkliste für jedes Modell
- [ ] Silhouette erkennbar aus der Spielkamera (weit oben, schräg)
- [ ] passt zum Stil (`ART_DIRECTION.md`), nicht zu dunkel
- [ ] keine Flamme/Rauch/Figuren im Modell
- [ ] Dreiecke und Dateigröße innerhalb der Grenze
- [ ] Gebäude steht gerade, Boden ist flach (kein „Schweben“, kein Einsinken)
- [ ] Stufen A/B/C sind an der Bauweise unterscheidbar

## 3. Prompts (Englisch, Meshy versteht das am besten)

**Stilblock (immer an das Ende jedes Prompts anhängen):**

> stylized hand-painted prehistoric tribal game asset, chunky slightly exaggerated cartoon proportions, warm natural wood, dark volcanic basalt stone, thatched straw roof with hide patches, bone and rope details, muted warm colors, clean readable silhouette for an isometric mobile game, single building on flat round ground base, no characters, no fire, no smoke, no text, PBR textures

### Probe-Bestellung (zuerst)

**Nr. 1 – Signalfeuer A (Urzeit):**
> Primitive tribal signal bonfire platform: a low ring of rough basalt stones around a pit with stacked logs and a simple wooden tripod frame holding an empty brazier bowl made of wood and bone, two carved wooden posts with hanging bone charms, flat round stone base. Early stage, rough and primitive, small. + Stilblock

**Nr. 4 – Wohnhütte A (Urzeit):**
> Small group of two to three simple prehistoric huts on a flat round wooden platform: round walls of woven branches and animal hide, cone-shaped straw roofs tied with rope, one low doorway each, a few wooden posts and a drying rack. Early stage, primitive and small. + Stilblock

### Danach (nur nach bestandener Probe)

**Aussehen B (Ausbau)** – gleiche Beschreibung, aber: *"sturdier construction, stone foundation, larger overlapping thatched roofs, carved wooden beams, extra details such as tools, bone decorations and storage baskets"*

**Aussehen C (Vollausbau)** – *"imposing fully developed version, tall basalt stone plinth, large layered thatched roofs, carved and painted totem posts, polished obsidian and bone ornaments, rich details, glowing ember-orange accents in a few carved runes"*

**Jagdhütte:** *"hunter's lodge: low hide-covered hut with a large wooden drying rack for hides and meat, spears leaning against a post, animal skull trophy over the door"*

**Holzfäller-Camp:** *"lumberjack camp: open-sided timber shelter with a thatched roof, stacked logs, a chopping block with a stone axe, saw horse, a pile of branches"*

**Steinbruch:** *"stone quarry station: cut into a basalt rock face, piles of cut dark basalt blocks, a simple wooden crane with rope and stone counterweight, wooden cart without wheels, stone tools"*

## Abrechnung und Guthaben
Wie viele Credits ein Modell kostet, steht in deinem Meshy-Konto. **Vorschlag:** die Probe (2 Modelle) zuerst, dann erst die übrigen 13. Nicht gelungene Versuche nicht „durchprobieren“, sondern den Prompt anpassen und sagen, was stört.

## Rechtliches
Nur eigene Prompts verwenden. Keine Namen oder Bilder anderer Spiele in Meshy eingeben oder als Vorlage hochladen.
