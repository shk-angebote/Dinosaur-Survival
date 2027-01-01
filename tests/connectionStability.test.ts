import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isLinkLost } from '../src/shared/serverLink.ts';
import { createClientReportSink, sanitizeClientReport } from '../src/server/clientReports.ts';
import { reportsFromLastRun } from '../src/shared/clientReport.ts';

test('kurzes Funkloch sperrt das Spiel nicht', () => {
  assert.equal(isLinkLost(1, 0, 60_000), false); // ein einzelner Fehlschlag reicht nie
  assert.equal(isLinkLost(2, 0, 10_000), false);
  assert.equal(isLinkLost(3, 0, 29_999), false);
  assert.equal(isLinkLost(4, 0, 30_000), true);
});

test('Absturz: letzter Lauf endete sichtbar und ohne Abschied', () => {
  const run = { startedAt: 1, state: 'visible' as const, trail: ['map', 'button#wmFireRainGo'] };
  assert.deepEqual(reportsFromLastRun(run), [{ kind: 'crash', trail: ['map', 'button#wmFireRainGo'] }]);
  // Im Hintergrund beendet (iPhone räumt Tabs ab) oder normal geschlossen ist kein Absturz
  assert.deepEqual(reportsFromLastRun({ ...run, state: 'hidden' }), []);
  assert.deepEqual(reportsFromLastRun({ ...run, state: 'closed' }), []);
  assert.deepEqual(reportsFromLastRun(null), []);
});

test('Absturzmeldung nennt Version und letztes Lebenszeichen', () => {
  const run = { startedAt: 1, state: 'visible' as const, trail: [], version: '0.38.5', alive: 'lebte bis 93s' };
  assert.equal(reportsFromLastRun(run)[0].note, 'v0.38.5 · lebte bis 93s');
  assert.equal(reportsFromLastRun({ ...run, version: undefined })[0].note, 'lebte bis 93s');
});

test('Server nimmt nur bekannte, gekürzte Angaben an', () => {
  assert.equal(sanitizeClientReport(null), null);
  assert.equal(sanitizeClientReport({ kind: 'irgendwas' }), null);
  const clean = sanitizeClientReport({
    kind: 'lost',
    trail: Array.from({ length: 80 }, (_, i) => `schritt ${i}\nzweite Zeile ${'x'.repeat(300)}`),
    note: 'a'.repeat(1000),
    durationMs: 1234.7,
    fremd: 'weg',
  });
  assert.ok(clean);
  assert.equal(clean.trail.length, 40);
  assert.ok(clean.trail[39].startsWith('schritt 79'), 'die letzten Schritte bleiben');
  assert.ok(clean.trail.every((s) => s.length <= 120 && !s.includes('\n')));
  assert.equal(clean.note.length, 200);
  assert.equal(clean.durationMs, 1235);
  assert.equal('fremd' in clean, false);
});

test('Meldungsdatei wächst nicht unbegrenzt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ashvale-rep-'));
  const write = createClientReportSink(dir, 500);
  for (let i = 0; i < 50; i += 1) write({ n: i, fuell: 'x'.repeat(100) });
  const file = path.join(dir, 'client-reports.log');
  assert.ok(fs.statSync(file).size <= 700);
  assert.ok(fs.statSync(`${file}.1`).size <= 700);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('Server-Vorlagen komprimieren die Auslieferung', () => {
  for (const f of ['deploy/Caddyfile', 'deploy/Caddyfile.mehrere-welten']) {
    assert.match(fs.readFileSync(f, 'utf8'), /^\tencode zstd gzip\s*$/m, f);
  }
});

test('Absturzmeldung nennt die Spielversion, in der es passiert ist', () => {
  const run = { startedAt: 1, state: 'visible' as const, trail: ['1s visible'] };
  assert.equal(reportsFromLastRun({ ...run, version: '0.38.3' })[0].note, 'v0.38.3');
  assert.equal(reportsFromLastRun(run)[0].note, undefined);
});
