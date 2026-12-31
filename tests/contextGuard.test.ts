/** Schwarzes Bild auf Handys: Das Gerät entzieht einer 3D-Ansicht die Grafik, das Spiel muss sie zurückholen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sanitizeClientReport } from '../src/server/clientReports.ts';
import { GUARD_TRIES, createContextGuard, type GuardResult } from '../src/services/contextGuard.ts';

const setup = (over: { create?: () => any } = {}) => {
  const make = (id: string, lost = false) => {
    const one: any = { id, lost, domElement: {} };
    one.getContext = () => ({ isContextLost: () => one.lost });
    return one;
  };
  const s = { cur: make('alt'), active: true, time: 0, closed: [] as string[], refreshed: [] as string[], reports: [] as [GuardResult, number][] };
  const guard = createContextGuard<any>({
    current: () => s.cur,
    active: () => s.active,
    create: over.create ?? (() => make('neu')),
    close: (x) => s.closed.push(x.id),
    swap: (x) => { s.cur = x; },
    refresh: () => s.refreshed.push(s.cur.id),
    report: (result, ms) => s.reports.push([result, ms]),
  }, () => s.time);
  const tick = () => { s.time += 1500; guard.check(); };
  return { s, guard, tick };
};

test('Grafik weg und nicht zurückgegeben: neue Zeichenfläche mit neuem Licht, die alte wird geschlossen', () => {
  const { s, tick } = setup();
  tick();
  assert.deepEqual(s.reports, []);
  s.cur.lost = true;
  tick();
  assert.equal(s.cur.id, 'alt', 'erst darf das Gerät sie selbst zurückgeben');
  tick();
  assert.equal(s.cur.id, 'neu');
  assert.deepEqual([s.closed, s.refreshed, s.reports], [['alt'], ['neu'], [['rebuilt', 1500]]]);
  tick();
  assert.equal(s.reports.length, 1);
});

test('Gibt das Gerät die Grafik selbst zurück, wird nur das Licht erneuert, auch bei einer ganz kurzen Unterbrechung', () => {
  const { s, guard, tick } = setup();
  guard.noteLost();
  tick();
  assert.deepEqual([s.cur.id, s.refreshed, s.closed, s.reports], ['alt', ['alt'], [], [['restored', 1500]]]);
});

test('Im Hintergrund oder bei geschlossener Ansicht wird gewartet, danach geholfen', () => {
  const { s, tick } = setup();
  s.cur.lost = true;
  s.active = false;
  for (let i = 0; i < 10; i++) tick();
  assert.equal(s.cur.id, 'alt');
  s.active = true;
  tick();
  tick();
  assert.equal(s.cur.id, 'neu');
});

test('Gibt das Gerät gar keine Grafik mehr her, kommt nach drei Versuchen genau ein Hinweis', () => {
  let made = 0;
  const { s, tick } = setup({ create: () => { made += 1; if (made === 1) throw new Error('kein WebGL'); return { id: `kaputt${made}`, getContext: () => ({ isContextLost: () => true }) }; } });
  s.cur.lost = true;
  for (let i = 0; i < 20; i++) tick();
  assert.equal(made, GUARD_TRIES);
  assert.equal(s.cur.id, 'alt');
  assert.deepEqual(s.closed, ['kaputt2', 'kaputt3'], 'missglückte Flächen belegen keinen Speicher');
  assert.deepEqual(s.reports.map((r) => r[0]), ['failed']);
});

test('Dorf und Weltkarte sind beide überwacht, der Server nimmt die Meldung an', () => {
  for (const f of ['src/village3d.ts', 'src/worldmap3d.ts']) assert.match(readFileSync(f, 'utf8'), /this\.checkContext = guardView\(/, f);
  assert.equal(sanitizeClientReport({ kind: 'gpu', note: 'Dorf rebuilt', trail: [] })?.kind, 'gpu');
});
