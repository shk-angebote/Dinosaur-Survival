import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTapGuard, isDrag } from '../src/game/tapGuard.ts';
import { fn, source } from './fixtures/gameRuntime.ts';

/** Verlorene Tipper (28.12.2026): Das Spiel zeichnet sich jede Sekunde neu. Zwischen „Finger drauf“ und „Finger weg“ darf das nicht passieren. */
function setup() {
  let clock = 1000;
  const timers: Array<{ at: number; run: () => void }> = [];
  const page = new EventTarget();
  const guard = createTapGuard(page, () => clock, (run, ms) => timers.push({ at: clock + ms, run }));
  const drawn: string[] = [];
  /** So zeichnet das Spiel: entweder sofort oder, wenn gerade getippt wird, später. */
  const draw = (what: string): void => {
    if (guard.hold(what, () => draw(what))) return;
    drawn.push(what);
  };
  return {
    guard,
    drawn,
    draw,
    fire: (type: string) => page.dispatchEvent(new Event(type)),
    wait: (ms: number) => {
      clock += ms;
      for (const t of timers.splice(0)) (t.at <= clock ? t.run() : timers.push(t));
    },
  };
}

test('Niemand tippt: Es wird sofort gezeichnet', () => {
  const s = setup();
  s.draw('fenster');
  s.draw('fenster');
  assert.deepEqual(s.drawn, ['fenster', 'fenster']);
});

test('Finger drauf: Das Zeichnen wartet und kommt genau einmal, nachdem der Klick durch ist', () => {
  const s = setup();
  s.fire('pointerdown');
  s.draw('fenster');
  s.draw('karte');
  s.draw('fenster');
  s.wait(120);
  assert.deepEqual(s.drawn, []);
  s.fire('pointerup');
  s.wait(20);
  assert.deepEqual(s.drawn, [], 'auf dem Handy kommt der Klick erst etwas später');
  s.wait(100);
  assert.deepEqual(s.drawn, ['fenster', 'karte']);
  s.wait(1000);
  assert.equal(s.drawn.length, 2);
});

test('Was der Klick selbst auslöst, erscheint sofort und wird nicht doppelt gezeichnet', () => {
  const s = setup();
  s.fire('pointerdown');
  s.draw('fenster');
  s.fire('pointerup');
  s.fire('click');
  s.draw('fenster');
  assert.deepEqual(s.drawn, ['fenster']);
  s.wait(500);
  assert.deepEqual(s.drawn, ['fenster']);
});

test('Wer ein 3D-Modell antippt, sieht das Fenster sofort', () => {
  const s = setup();
  s.fire('pointerdown');
  s.fire('pointerup');
  s.guard.done();
  s.draw('fenster');
  assert.deepEqual(s.drawn, ['fenster']);
});

test('Wischen bricht den Tipp ab: Danach geht es normal weiter', () => {
  const s = setup();
  s.fire('pointerdown');
  s.draw('fenster');
  s.fire('pointercancel');
  s.wait(100);
  assert.deepEqual(s.drawn, ['fenster']);
});

test('Zwei schnelle Tipper: Das nachgeholte Zeichnen fällt nicht in den zweiten', () => {
  const s = setup();
  s.fire('pointerdown');
  s.draw('fenster');
  s.fire('pointerup');
  s.wait(40);
  s.fire('pointerdown');
  s.wait(60);
  assert.deepEqual(s.drawn, [], 'der Finger ist schon wieder drauf');
  s.fire('pointerup');
  s.wait(100);
  assert.deepEqual(s.drawn, ['fenster']);
});

test('Ein liegen gebliebener Finger hält das Spiel nicht an', () => {
  const s = setup();
  s.fire('pointerdown');
  s.draw('fenster');
  s.wait(1500);
  s.draw('fenster');
  assert.deepEqual(s.drawn, ['fenster']);
});

test('Ein verwackelter Fingertipp ist kein Ziehen, mit der Maus zählt es schneller', () => {
  assert.equal(isDrag(6, 6, 'touch'), false);
  assert.equal(isDrag(10, 6, 'touch'), true);
  assert.equal(isDrag(5, 1, 'mouse'), false);
  assert.equal(isDrag(6, 4, 'mouse'), true);
});

test('Karte, Dorf und Fenster zeichnen nur mit dieser Rücksicht', () => {
  for (const name of ['renderAll', 'renderSheet', 'renderWorldMap']) {
    const events: string[] = [];
    const run = new Function('tapGuard', 'record', `
      const isShellMounted = () => { record('gezeichnet'); return false; };
      const gameNow = () => { record('gezeichnet'); throw new Error('Schluss'); };
      const openSheet = null;
      ${fn(name)}
      return ${name};
    `);
    const held = run({ hold: (key: string, again: () => void) => { events.push(typeof key, typeof again); return true; } }, (x: string) => events.push(x));
    held();
    assert.deepEqual(events, ['string', 'function'], name);
  }
  // Beide Karten benutzen dieselbe Grenze zwischen Tippen und Ziehen
  assert.match(source, /isDrag\(dx, dy, e\.pointerType\)/);
});
