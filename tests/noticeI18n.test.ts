import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tm } from '../src/shared/mailI18n.ts';

// So sehen die Hinweiskarten im Dorf aus (Gebäude-, Truppen- und Forschungsnamen sind schon uebersetzt).
const NOTICES = [
  'Ausbildung abgeschlossen', 'Ausbau abgeschlossen', 'Forschung abgeschlossen', 'Heilung abgeschlossen',
  'Beschleuniger eingesetzt', 'Ausbildung gestartet', 'Ausbildung (T2)', 'Ausbildung (3 Kasernen)',
  'Soldaten-Aufwertung (St. 1 → St. 3)', 'Baufortschritt (50%)', 'Fast fertig (80%)', 'Ausbau gestartet (Schleife 2)',
  '+12 Clubmen einsatzbereit!', 'Sawmill erreicht Stufe 4!', 'Sawmill → St. 4 · Rückerstattung: 2× Speed', 'Fire · Rückerstattung: 2× Speed',
  'Fire abgeschlossen!', '+1.200 Clubmen · Rückerstattung: 2× Speed', '8 Einheiten genesen · Rückerstattung: 1× Speed', '8 Einheiten vollständig genesen!',
  'Sawmill → St. 4 um 5 Min. verkürzt', 'Clubmen (20×) um 1 Std. 5 Min. verkürzt', 'Krankenzelt (8 Verletzte) um 30 Sek. verkürzt',
  '12× Clubmen · Dauer 2 T. 3 Std.', 'Sawmill → St. 4 · noch 00:12', 'Sawmill → St. 4', 'Sawmill → St. 4 (2 Min. 10 Sek.)',
  'Sawmill erreicht Stufe 4 (−15 Saphire)', 'Fire sofort beendet (−15 Saphire)', '+12 Clubmen einsatzbereit (−15 Saphire)', '8 Einheiten genesen (−15 Saphire)',
];
const GERMAN = /[äöü]|Ausbau|Ausbildung|Forschung|Heilung|Beschleuniger|Schleife|Kasernen|Stufe|St\.|Rückerstattung|einsatzbereit|genesen|Einheiten|verkürzt|Dauer|noch|beendet|Saphire|abgeschlossen|Verletzte|Krankenzelt|Sek\.|Std\.|\d T\.|Aufwertung|fertig|Baufortschritt|gestartet/;

test('jede Hinweiskarte im Dorf laesst sich uebersetzen', () => {
  assert.deepEqual(NOTICES.filter((n) => GERMAN.test(tm(n, 'en'))), []);
  assert.equal(tm('+12 Clubmen einsatzbereit!', 'en'), '+12 Clubmen ready for battle!');
  assert.equal(tm('Sawmill → St. 4 um 5 Min. verkürzt', 'fr').includes('Sawmill → Niv. 4'), true);
  assert.equal(tm('+12 Clubmen einsatzbereit!', 'de'), '+12 Clubmen einsatzbereit!');
});

test('die Hinweiskarten werden beim Anzeigen uebersetzt', () => {
  const src = fs.readFileSync('src/game/gameRuntime.js', 'utf8');
  const fn = src.slice(src.indexOf('function pushVillageNotice('), src.indexOf('function pushVillageNotice(') + 600);
  assert.match(fn, /title = tm\(title\)/);
  assert.match(fn, /detail = tm\(detail\)/);
});
