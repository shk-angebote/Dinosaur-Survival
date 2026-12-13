import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tm } from '../src/shared/mailI18n.ts';
import { BUILDING_TEXT_ROWS } from '../src/shared/uiTextVillage.ts';

// Im Spiel ausgelesene Texte der Gebäudefenster und der Dorfansicht (# steht für eine Zahl).
const SEEN = `
Bau #:#|St. # · #/# verl.|+# Ausdauer!|Gratis Knochen!|Great Signal Bonfire, Stufe # (Bronze-Ausbau)|Bronze-Ausbau (ab Stufe #)|Ancestral Graveyard, Stufe # (Urzeit-Bau)|Mit Saphiren sofort abschließen
Stufe # / # · Setzt globales Stufen-Limit|Optik-Stufe: Basalt Foundation|Alle # Stufen|Nächste epische Optik-Verwandlung ab|Stufe #|Weltkarten-Synchronisation aktiv:|Jede #-Stufen-Verwandlung des Signalfeuers verändert sofort auch das Aussehen deiner Siedlung auf der Weltkarte!
Wetter & Asche-Nacht-Phase|Ruhige Asche-Nacht|Wechsel in #:#|Effekt: Normaler Holzverbrauch · Stabiler Glut-Erhalt ohne Sturmabzüge.|Glut-Anzeige, Signalfeuer & Heizmodus|Glut #%|Auto-Verbrauch|-# Holz/Min.|Marschwarteschlangen (Max #)|# / # aktiv|Nächste Warteschlange|Ab Signalfeuer St. #|Heizmodus|Normalmodus|Standard-Holz · Basiswärme|Überheizmodus|#× Holz · Voller Sturmschutz
Der gewählte Modus bleibt dauerhaft aktiv. Marschwarteschlangen steigen mit dem Signalfeuer (St. #/#/#/#/# → bis # Märsche, Max-Stufe #).
Arbeitsplatz-Zuweisung (Firekeepers · # Bewohner frei)|Voraussetzungen für Stufe #|Fehlt (Lv. #/#)|Kosten & Bauzeit (Dauer: # Std. # Min. · VIP +#% Bautempo)|Kosten & Bauzeit (Dauer: # Min. # Sek. · VIP +#% Bautempo)|Kosten & Bauzeit (Dauer: # Sek. · VIP +#% Bautempo)
Schließen|Dauerhafter Signalfeuer-Modus|Arbeiter entfernen|Arbeiter hinzufügen|Stufe # / # · Aktuelles Cap: Stufe # (Signalfeuer)|Holz-Ausbeute (VIP +#%)|+# Holz/Min.|Steinbeile-Bonus|+# % aktiv|Erfüllt|Stein-Ausbeute (VIP +#%)|+# Stein/Min.|Schlägel & Keile|Nicht erforscht|Ertrag (VIP +#%)|+# Fleisch · +# Fell/m|Fallenbau-Bonus|Aktuelles Bewohner-Limit|# / # Bewohner|Nächste Stufe|Max. # Bewohner
Ausbildung (#)|Simultan-Ausbildung (# / # Kasernen aktiv)|Antippen zum Wechseln|St. # bereit|Ausgebildete Slingers|# (Fernkampf · Max. St. #)|Gesamte Kampfkraft|# (# KK/Einh. auf St. #)|# Soldaten-Stärke-Kategorien (Lager St. # → Max. Soldaten St. #)|St. # · Kat. I|# KK|Aufwertbar ↑|Freigeschaltet|Aktuelle Max.-Stufe|Ab Lager St. #|Soldaten aufwerten (St. # → Max. St. # · Kat. V)|Vorhanden: #× St. # · Max. pro Schub: #×
Aufwertungen bringen niedrigere Soldaten immer direkt auf deine verfügbare Maximalstufe (|). Pro Durchgang kann nur ein Teil-Kontingent aufgewertet werden.|Leistbar (#)|Max. Schub (#)|St. # → Max. St. # · +# Kampfkraft (+#/Einh.) · Dauer: # Min. # Sek.|#× St. # → St. # aufwerten (# Min. # Sek.)|Neue Slingers ausbilden (Lv. # (Cat. V) · Embercore Warden)|Max. leistbar: # / #|+#k Kampfkraft (St. #) · Dauer: # Min. # Sek.|Ausbildungskosten für #× Slingers (St. # · # Min. # Sek.)|#× Slingers (St. #) ausbilden (# Min. # Sek.)
Niedrigere Soldatenstufe zum Aufwerten wählen|Anzahl Slingers zum Aufwerten|Menge Slingers zum Aufwerten eingeben|Anzahl Slingers für die Ausbildung|Menge Slingers eingeben|Bestand (Fernkampf)|# Einheiten|Ausbildungs-Kontingent|# (Nahkampf · Max. St. #)|Bestand (Nahkampf)|Bestand (Tank)
Opfere Urzeit-Knochen oder Goldene Knochen am Altar der Heldenhöhle (Stufe #). Du kannst Helden, Helden-Splitter,|Ausrüstungskisten|oder reine Ressourcen-Funde erhalten.|Gratis-Knochenfund (Höhle St. #)|Bereit zum Einsammeln (+# Knochen)|Abholen|Knochen-Beschwörung|# Knochen|Chancen:|# % Ressourcen & Ausrüstungskisten|· # % Seltener Held · # % Epischer Held.|#× Ziehen (# Kn.)|Goldene Beschwörung|# % Große Funde|(#× Ausrüstungskisten, Pakete, Boosts) · # % Epischer Held ·|# % Legendärer Held|#× Ziehen (# Gold)|Ressourcen-Fund-Bonus|+# % Beute|Gratis-Knochen Intervall|# Min. # Sek.
Werkstatt St. # · Tempo: +# % (inkl. VIP +#%) · #/# erforscht|Stufe # · Forschungszelt St. #|✓ Freigeschaltet|Erforschbar|# Sek.|Gesperrt|Abgeschlossen|Dauerhafter Bonus aktiv|✓ Aktiv|# Std. # Min.|Forschungstempo|+# % Bonus|Forschungsstufen|Bis Stufe # offen|Expeditions-Plätze|Marsch- & Spähertempo|+# % schneller
Verletzte Einheiten aus Vulkan-Kämpfen, Dinojagden und Gefechten werden im Krankenzelt versorgt. Starte die Heilung, um deine Krieger wieder kampfbereit zu machen.|Belegte Betten|Heiltempo-Bonus|+# % (# Heiler)|Verletzte Einheiten im Lazarett (#)|Fernkampf|# verletzt|Nahkampf|Heilkosten & Dauer (# Min. # Sek.)|Alle # Einheiten heilen (# Min. # Sek.)|Tipp: Während die Heilung läuft, verkürzt Kräutermedizin (Fleisch, Fell oder Urzeit-Knochen) den Heilungsprozess sofort um # %.|Betten-Kapazität|# / # Betten
Optik-Stufe: Foundation Stage|Friedhof noch nicht errichtet|Wechsle oben auf „Gebäude & Ausbau“, um den Friedhof zu errichten und gefallene Krieger mit einem Schamanen-Totem wiederzuerwecken.
Die Stammes-Händler versorgen deine Jäger zu festen Reset-Zeiten um|#:# Uhr|und|mit|# kostenloser Ausdauer|für Weltkarten-Dinojagden (# Ausdauer pro Jagd).|Aktuelle Jagd-Ausdauer|(Max #)|Nächster Markt-Reset|#:# Uhr · #:#:#|⚡ Gratis-Ausdauer-Lieferung (#:# & #:# Uhr)|Bereit!|Gewährt bei jedem festen Reset um|kostenlos|+# Ausdauer|(# Dinojagden). Passive Regeneration: +# alle # Min. # Sek..|Kostenlos +# Ausdauer abholen|Gratis-Ausdauer (#:# / #:#)|+# abholbereit!|Ausdauer-Regen-Bonus|+# % Tempo
Das verstärkte Basalt-Lagerhaus (Stufe #) schützt deine Vorräte mit einer festen|Safe-Kapazität|. Geschützte Mengen können bei künftigen Multiplayer-Angriffen|nicht geplündert|werden.|#k plünderbar|Geschützt:|Vorrat: #k → St. #: #|Safe-Schutz (Fleisch/Holz)|je # geschützt|Safe-Schutz (Stein/Fell)|Barrikade noch nicht errichtet|Wechsle oben auf „Gebäude & Ausbau“, um die Barrikade zu errichten und deine Siedlung mit einem befestigten Basalt- und Palisadenwall zu schützen.
Kein Holz!|Auto · Überheizt|Höchste epische Evolutionsstufe erreicht!|Maximal|Aktiv (+# passiver Slot)|Alle # freigeschaltet|Überheizt (#× Holz)|Aktuelle Leistung|+# Slot|# auf dem Friedhof|Gefallene Einheiten|Wiedererweckung / Totem|Bis zu # Einheiten|Verteidigung & Wall|−# % Beute · +# KK|Vorwarnung: Aschesturm|Aschesturm aktiv|Kälteeinbruch aktiv|Beginnt in #:#|Restzeit #:#
Werkstatt / Schamanen-Zelt mind. Stufe #|Forschung „Feuer“ abgeschlossen|Fertig|Offen|Läuft...|Läuft: Meat Smoking|Gratis fertigstellen|Forschungszelt noch nicht errichtet|Wechsle oben auf „Gebäude & Ausbau“, um die Werkstatt / das Schamanen-Zelt zu errichten (erfordert Großes Signalfeuer Stufe #).|← Zurück zum Forschungsbaum|Dauerhafter Effekt|Voraussetzungen|Fehlt (St. #/#)|Als Nächstes: Werkstatt / Schamanen-Zelt auf Stufe # ausbauen.|Gebäude ausbauen →|Forschungskosten & Dauer (# Min.)|Forschung läuft...|Gratis sofort abschließen|Diese Urzeit-Technologie ist vollständig erforscht und dauerhaft aktiv.
Heldenhöhle noch nicht errichtet|Wechsle oben auf „Gebäude & Ausbau“, um die Heldenhöhle zuerst zu errichten.|Lädt...|Nächster Fund in #:#|Letzte Ziehung (#×)|Ausblenden
Krankenzelt noch nicht errichtet|Wechsle oben auf „Gebäude & Ausbau“, um das Krankenzelt zu errichten und verletzte Einheiten vor dem Tod zu bewahren.|Vulkan-Lazarett · Heilung läuft|Heilungsprozess aktiv|# / # genesen|davon # aus dem Vulkan-Kampf|Kräutermedizin|Verabreiche Fleisch oder seltene Ressourcen, um die Heilung sofort um # % voranzutreiben.|Gratis sofort heilen|Verletzte aus dem Vulkan-Kampf|# vom Vulkan|Alle Einheiten sind wohlauf — keine Verletzten im Krankenzelt.
Gefallene Einheiten, die nicht mehr im Krankenzelt aufgenommen werden konnten, finden hier ihre Ruhe. Opfere ein|Schamanen-Totem|, um bis zu|# gefallene Krieger|sofort wiederzuerwecken.|Gefallene Krieger|Schamanen-Totems|# verfügbar|Gefallene Einheiten auf dem Friedhof|# gefallen|Ritual der Wiedererweckung|# Totem → bis # Einh.|Gezielt wählen|Alle erwecken (#× Totems)|Kein Schamanen-Totem vorhanden
Die|Barrikade (Stufe #)|schützt deine Siedlung vor feindlichen Angriffen, erhöht die Verteidigungskraft deiner Garnison und senkt plünderbare Vorräte.|Verteidigungs-Kampfkraft|Garnisons-Verteidigungsbonus|Wall-Haltbarkeit (Siedlungsschutz)|Zusätzl. Plünderungsschutz|🛡 Siedlungs-Verteidigungsregel & Krankenzelt-Schutz|−# % Ausfälle|Bei einer Siedlungsverteidigung erhält deine Garnison|zuerst ausschließlich Verletzte|für das Krankenzelt (aktuell|# / # Betten|belegt). Erst wenn die Kapazität des Krankenzelts komplett voll ist, werden weitere Ausfälle zu Verlusten.
St.# ★IV|Stufe # · Embercore Warden
Freischaltung ab SF Stufe #|Forschen #|Ausb. #|Heilt #|Baubar|# Kn · # Gold|Nicht gebaut|Aufw. #×|Gebäude zuerst errichten|Ressourcen fehlen|Ressourcen für Aufwertung fehlen|Keine Soldaten auf St. # vorhanden|Keine St. # Slingers zum Aufwerten|Soldaten aufwerten (Stufe # → Max. Stufe)|Freischaltung ab Lager Stufe #|Du besitzt aktuell|#× Stufe-#-Slingers|. Baue dieses Lager auf|Stufe # bis #|aus, um deine niedrigeren Soldaten per Schieberegler schubweise auf die jeweils verfügbare Maximalstufe aufzuwerten!
Aufwertung (#× Slingers: St. # → St. #) läuft...|Ausbildung (#× Slingers · St. #) läuft...|Beschleunigen|Wechsle oben auf eine andere Kaserne, um gleichzeitig weitere Truppentypen auszubilden oder aufzuwerten.|Schleuderer|Keulenkämpfer|Dino-Reiter|Krieger
Phase #/# · Vulkanasche reinigen & Verbrennungen kühlen|Phase #/# · Wunden reinigen & verbinden|Phase #/# · Heilsud & Basaltkräuter regenerieren die Truppe|Phase #/# · Kräutersud & Ruhe wirken|Phase #/# · Kraft & Kampfbereitschaft wiederherstellen|Saphiren sofort heilen|Soldat wurde beim Gefecht an der Vulkan-Zitadelle verletzt und wartet auf Behandlung.|Soldaten wurden beim Gefecht an der Vulkan-Zitadelle verletzt und warten auf Behandlung.
Marktplatz noch nicht errichtet|Lagerhaus noch nicht errichtet|Späher-Posten erforderlich|Errichte den Späher-Posten im Dorf (erfordert Jagdhütte Stufe #), um Jäger auf Expeditionen auszurüsten.|Zum Späher-Posten im Dorf|Späher-Posten St. # · Plätze:|Frei:|Voraussetzungen fehlen
Urzeit-Forschung · Status: Gesperrt|Urzeit-Forschung · Status: Erforschbar|Andere Forschung aktiv|Forschung starten (# Min.)|Kälteeinbruch|Aschesturm|Beginnt in|Restzeit|Wechsel in
Kälteeinbruch zieht auf (+# % Holzverbrauch erwartet) · Prüfe Holzvorrat & Heizmodus.|Aschesturm zieht auf (+# % Holzverbrauch erwartet) · Prüfe Holzvorrat & Heizmodus.|Effekt: +# % Holzverbrauch am Signalfeuer · Überheizmodus schützt Glut & Stammesmoral.|Effekt: +# % Holzverbrauch am Signalfeuer · Überheizmodus verhindert Glut-Verlust.
`.split(/[|\n]/).map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/#/g, '5'));

test('jeder Text der Gebaeudefenster wird uebersetzt', () => {
  // „# KK“, „# Slot“ usw. sind in manchen Sprachen gleich, daher gegen Französisch prüfen.
  assert.deepEqual(SEEN.filter((s) => tm(s, 'fr') === s), []);
  assert.deepEqual(SEEN.map((s) => tm(s, 'en')).filter((s) => /[äöüÄÖÜß„]/.test(s)), []);
});

test('Gebaeudetexte: 8 Sprachen mit denselben Platzhaltern', () => {
  const holes = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const row of BUILDING_TEXT_ROWS) {
    assert.equal(row.length, 8, row[0]);
    assert.ok(row.every(Boolean), row[0]);
    for (const cell of row) assert.equal(holes(cell), holes(row[0]), `${row[0]} -> ${cell}`);
  }
});

test('die Seite wird beim Anzeigen uebersetzt, nur einmal gestartet', () => {
  const src = fs.readFileSync('src/game/gameRuntime.js', 'utf8');
  assert.match(src, /watchTranslation\(\);/);
});

test('Zeitangaben erscheinen in der Spielsprache, auch mitten in einem übersetzten Satz', () => {
  const source = fs.readFileSync('src/game/gameRuntime.js', 'utf8');
  assert.match(source, /function fmtDuration\(totalSec\) \{\s*return tm\(fmtDurationDe\(totalSec\)\);/);
});
