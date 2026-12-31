# Schamanenforschung mit drei Bäumen (freigegeben 14.12.2026)

Drei Reiter im Schamanenzelt: **Siedlung, Schlacht, Wirtschaft**. Mischung aus Stufenforschungen
(5 Stufen) und großen Einzelforschungen. Es läuft immer nur eine Forschung gleichzeitig.
Grundzeit aller Bäume zusammen rund 13,5 Monate, mit Schamanen, Helden, VIP und „Forscherwissen“
etwa 5–6 Monate, Beschleuniger und Saphire verkürzen zusätzlich.

## Stufen (für jede Stufenforschung gleich)

| Stufe | Grundzeit | Zelt-Stufe | Holz / Stein / Fell |
|---|---|---|---|
| 1 | 20 Min. | 3 | 400 / 300 / 200 |
| 2 | 6 Std. | 5 | 1.200 / 900 / 600 |
| 3 | 18 Std. | 8 | 3.200 / 2.400 / 1.600 |
| 4 | 2 Tage | 12 | 7.200 / 5.400 / 3.600 |
| 5 | 4 Tage | 16 | 16.000 / 12.000 / 8.000 |

Große Einzelforschungen am Ende: **40 Tage**, Zelt Stufe 20, 60.000 Holz, 45.000 Stein, 30.000 Fell, 30.000 Fleisch.

## Etappe 1: Wirtschaft (umgesetzt)

| Forschung | Wirkung je Stufe | vorher nötig |
|---|---|---|
| Fleischwirtschaft | +4 % Fleisch | Feuerstein-Spitzen |
| Waldwirtschaft | +4 % Holz | Steinbeile |
| Steinwerk | +4 % Stein | Schlägel & Keile |
| Fellverarbeitung | +4 % Fell | Fallenbau |
| Sammeltechnik | +5 % Sammeltempo | Räuchern |
| Tragegestelle | +6 % Tragkraft beim Sammeln | Fell-Gerben |
| Forscherwissen | +8 % Forschungstempo | – |
| **Reiche Ernte** (groß) | +20 % auf alle vier Erträge | die vier Ertragsforschungen Stufe 5 |
| **Große Karawanen** (groß) | +25 % Sammeltempo und Tragkraft | Sammeltechnik und Tragegestelle Stufe 5 |

Die sieben alten Forschungen liegen als Einzelforschungen im Wirtschaftsbaum und bleiben erledigt.

## Etappe 2: Siedlung (umgesetzt)

| Forschung | Wirkung je Stufe |
|---|---|
| Drill | +8 % Ausbildungstempo |
| Sparsame Ausrüstung | −4 % Kosten beim Ausbilden und Aufwerten |
| Musterung | +8 % Truppen je Ausbildung |
| Kräuterkunde | +8 % Heiltempo |
| Krankenlager | +10 % Betten im Krankenzelt |
| Heerführung | +5 % Marschgröße |
| Stammesruf | +50.000 Plätze in eigenen Rallyes |
| Kriegszug | +6 % Marschgröße (nach Heerführung Stufe 5) |
| Kriegstrommeln | +100.000 Plätze in eigenen Rallyes (nach Stammesruf Stufe 5) |
| **Große Heerschar** (groß) | +25 % Marschgröße (nach Heerführung und Stammesruf Stufe 5) |
| **Heilquellen** (groß) | +25 % Heiltempo und Betten (nach Kräuterkunde und Krankenlager Stufe 5) |

**Marschgröße** (`src/shared/marchSize.ts`): Grundwert 1.000 ohne Helden, dazu je Held (höchstens 3)
selten 600 (+60 je Heldenstufe), episch 1.000 (+100), legendär 1.600 (+160), jeder weitere Stern +10 %,
dazu die Taverne (Stufe 25: +86.250). Darauf Forschung bis +80 % und Begleiter bis +12 %.
Alles auf Maximum: rund 256.000. Gilt für Jagd, Sammeln und den eigenen Anteil an einer Rallye, nicht für den Vulkan.
Rallyes haben keine Heldenauswahl: es zählen die drei stärksten Helden, die nicht unterwegs sind.

**Rallye-Größe:** Start 50.000, Taverne bis +1.000.000, „Stammesruf“ bis +250.000, „Kriegstrommeln“ bis +500.000,
zusammen 1.800.000. Die Taverne gibt es ab Signalfeuer 5, ihre Werte stehen in `TAVERN` (`marchSize.ts`).

## Etappe 3: Schlacht (umgesetzt)

| Forschung | Wirkung je Stufe |
|---|---|
| Schleuderkunst / Keulenkampf / Reiterschule | +4 % Kraft der jeweiligen Truppenart |
| Heldenmut | +5 % Heldenkraft im Trupp |
| Schildwall | −4 % Verluste |
| Eilmarsch | +6 % Marschtempo |
| **Alphatöter** (groß) | +15 % Kraft aller Truppen (nach den drei Truppenforschungen Stufe 5) |
| **Veteranen** (groß) | −10 % Verluste, +15 % Heldenkraft (nach Heldenmut und Schildwall Stufe 5) |

Kraft gilt für Jagd, Sammelstellen, Erkundung, Vulkan und Rallyes. Weniger Verluste gelten für Jagd,
Sammelstellen, Vulkan (jede Seite nach ihren eigenen Forschungen) und Rallyes (je Mitstreiter).
Marschtempo gilt für Jagd, Sammeln, Expedition und den Weg zum Boss.
Die angezeigte Stammes-Kampfkraft oben im Bild ändert sich dadurch nicht.

## Nachtrag 17.12.2026: vier weitere Stufenforschungen

| Forschung | Baum | Wirkung je Stufe |
|---|---|---|
| Baumeister | Siedlung | +5 % Bautempo (wird zum VIP-Bonus addiert) |
| Totemkunde | Siedlung | +10 % Wiederbelebte je Schamanen-Totem |
| Spurenleser | Schlacht | +5 % Rohstoffe aus der Dinojagd (nicht Gegenstände, nicht Rallye-Bosse) |
| Kundschafter | Wirtschaft | +6 % Rohstoffe aus Expeditionen |

Kosten, Zeiten, Zelt-Stufen und Asche wie oben. Keine Vorbedingung.

## Vulkanasche (ergänzt 14.12.2026)

Zweiter Preis der Forschung (`src/shared/volcanicAsh.ts`). Liegt als Gegenstand im Rucksack, nicht handelbar.

| Stufe | 1 | 2 | 3 | 4 | 5 | Große |
|---|---|---|---|---|---|---|
| Asche | 0 | 5 | 15 | 40 | 80 | 300 |

Zusammen 5.440. Die sieben alten Forschungen kosten keine Asche.

**Quellen:** Auto-Idle der Erkundung (0,3 + 0,006 je besiegter Stufe pro Stunde, höchstens 12 Stunden,
angefangene Asche bleibt stehen) und Expeditionen (Raptorennest 15 % auf 1, Mammutfriedhof 50 % auf 1,
Obsidiankrater 2; höchstens 15 pro Tag, Überschuss verfällt, Tageswechsel 00:00 UTC).

Schätzung: normales Spielen rund 20 Asche am Tag, alle Bäume in etwa 9 Monaten.
