/** Sicherung außerhalb des Servers (29.12.2026): packen auf dem Server, prüfen und aufräumen auf dem PC. */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { ablegen, behalten, packen, pruefen } from '../deploy/sicherung/sicherung.mjs';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 29, 3);
const nameAt = (ms: number) => `ashvale-${new Date(ms).toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}.tar.gz`;

function world(dir: string, players: number) {
  mkdirSync(path.join(dir, 'mail'), { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'world.db'));
  db.exec('create table players (uid text); create table alliances (id text); create table kv (k text)');
  for (let i = 0; i < players; i++) db.prepare('insert into players values (?)').run(`p${i}`);
  db.close();
  writeFileSync(path.join(dir, 'mail', 'p0.json'), '{"brief":1}');
  writeFileSync(path.join(dir, '.session-secret'), 'geheim');
}
function lab(t: { after(f: () => void): void }) {
  const root = mkdtempSync(path.join(tmpdir(), 'sicherung-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [w1, w2, out, pc] = ['w1', 'w2', 'out', 'pc'].map((n) => path.join(root, n));
  world(w1, 3); world(w2, 2);
  return { root, w1, w2, out, pc, welten: { welt1: w1, welt2: w2 } };
}

test('Paket: enthält beide Welten mit Postfach, aber keine Geheimnisse', (t) => {
  const l = lab(t);
  const file = packen({ welten: l.welten, ziel: l.out, now: NOW });
  const info = pruefen(file);
  assert.equal(path.basename(file), nameAt(NOW));
  assert.deepEqual(info.welten, { welt1: { players: 3, alliances: 0 }, welt2: { players: 2, alliances: 0 } });
  assert.ok(info.dateien['welt1/mail/p0.json']);
  assert.ok(!Object.keys(info.dateien).some((f) => /secret|env/.test(f)));
  assert.deepEqual(readdirSync(l.w1).sort(), ['.session-secret', 'mail', 'world.db'], 'in der Welt selbst bleibt nichts liegen');
});

test('Paket: eine kaputte Welt ergibt kein Paket', (t) => {
  const l = lab(t);
  writeFileSync(path.join(l.w2, 'world.db'), 'kaputt'.repeat(400));
  assert.throws(() => packen({ welten: l.welten, ziel: l.out, now: NOW, pause: 1 }));
  assert.deepEqual(readdirSync(l.out), []);
});

test('Paket: der Server hebt nur die letzten 7 auf', (t) => {
  const l = lab(t);
  for (let i = 0; i < 9; i++) packen({ welten: l.welten, ziel: l.out, now: NOW + i * DAY });
  assert.deepEqual(readdirSync(l.out).sort(), [2, 3, 4, 5, 6, 7, 8].map((i) => nameAt(NOW + i * DAY)));
});

test('PC: ein halbes oder verändertes Paket wird nie abgelegt und verdrängt nichts', (t) => {
  const l = lab(t);
  const good = readFileSync(packen({ welten: l.welten, ziel: l.out, now: NOW }));
  const first = ablegen(good, l.pc, NOW);
  assert.ok(existsSync(first.datei));
  assert.throws(() => ablegen(good.subarray(0, good.length - 200), l.pc, NOW));
  assert.throws(() => ablegen(Buffer.alloc(0), l.pc, NOW));
  assert.deepEqual(readdirSync(l.pc), [nameAt(NOW)]);
});

test('PC: ein altes Paket fällt auf, weil der Server dann nichts Neues packt', (t) => {
  const l = lab(t);
  const paket = readFileSync(packen({ welten: l.welten, ziel: l.out, now: NOW }));
  assert.equal(ablegen(paket, l.pc, NOW + DAY).veraltet, false);
  assert.equal(ablegen(paket, l.pc, NOW + 3 * DAY).veraltet, true);
});

test('Aufbewahrung: 30 Tage und je Monat ein Stand für ein Jahr', () => {
  const names = Array.from({ length: 500 }, (_, i) => nameAt(NOW - i * DAY));
  const keep = behalten(names, NOW);
  for (let i = 0; i < 30; i++) assert.ok(keep.has(names[i]), `Tag ${i}`);
  const older = names.slice(30).filter((n) => keep.has(n));
  assert.equal(older.length, 11, 'Dezember 2026 steckt schon in den 30 Tagen, dazu Januar bis November');
  assert.ok(older.includes('ashvale-20260601-0300.tar.gz'), 'der erste Stand des Monats bleibt');
  assert.ok(!keep.has(names[499]));
  // War der PC lange aus, bleiben die alten Stände trotzdem: gezählt wird nach Ständen, nicht nach Kalendertagen
  const few = names.slice(100, 120);
  assert.equal(behalten(few, NOW).size, 20);
});
