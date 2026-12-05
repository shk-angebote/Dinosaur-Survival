import test from 'node:test';
import assert from 'node:assert/strict';

// Browser-Umgebung für den Test nachbilden
const listeners: Record<string, () => void> = {};
(globalThis as any).window = { setTimeout, clearTimeout, setInterval, clearInterval, location: { protocol: 'http:', host: 'localhost:3000' } };
(globalThis as any).document = {
  visibilityState: 'visible',
  addEventListener: (n: string, f: () => void) => { listeners[n] = f; },
  removeEventListener: (n: string) => { delete listeners[n]; },
};

const clock = await import('../src/game/gameClock.ts');
const jsonRes = (body: any, ok = true, type = 'application/json') => ({ ok, headers: { get: () => type }, json: async () => body });
const setFetch = (fn: any) => { (globalThis as any).fetch = fn; };
const DAY = 24 * 3600 * 1000;

test('Ohne Abgleich entspricht die Spieluhr der Geräteuhr', () => {
  clock.resetGameClockForTests();
  assert.ok(Math.abs(clock.gameNow() - Date.now()) < 20);
  assert.equal(clock.isGameClockSynced(), false);
});

test('Offset: Serverzeit minus Mittelpunkt der Anfrage', () => {
  assert.equal(clock.computeOffsetMs(10_000, 9_000, 9_200), 900);
});

test('Gerät 3 Tage vorgestellt: nach dem Abgleich zählt die echte Serverzeit', async () => {
  clock.resetGameClockForTests();
  setFetch(async () => jsonRes({ ok: true, serverTimeMs: Date.now() - 3 * DAY }));
  assert.equal(await clock.syncGameClock(500), true);
  assert.ok(Math.abs(clock.gameNow() - (Date.now() - 3 * DAY)) < 100);
});

test('Server nicht erreichbar oder falsche Antwort: Geräteuhr, kein Absturz', async () => {
  clock.resetGameClockForTests();
  setFetch(async () => { throw new Error('offline'); });
  assert.equal(await clock.syncGameClock(200), false);
  assert.equal(clock.getGameClockOffsetMs(), 0);
  setFetch(async () => jsonRes('<html>404</html>', true, 'text/html'));
  assert.equal(await clock.syncGameClock(200), false);
  setFetch(async () => jsonRes({ ok: true, serverTimeMs: 'abc' }));
  assert.equal(await clock.syncGameClock(200), false);
  setFetch(async () => jsonRes({ ok: false }, false));
  assert.equal(await clock.syncGameClock(200), false);
  assert.equal(clock.isGameClockSynced(), false);
});

test('Langsamer Server: Abbruch nach dem Zeitlimit', async () => {
  clock.resetGameClockForTests();
  setFetch((_url: any, init: any) => new Promise((_res, rej) => init.signal.addEventListener('abort', () => rej(new Error('abort')))));
  const started = Date.now();
  assert.equal(await clock.syncGameClock(150), false);
  assert.ok(Date.now() - started < 1000);
});

test('Kleine Schwankungen werden ignoriert, große Änderungen übernommen, ungültige Werte verworfen', () => {
  clock.resetGameClockForTests();
  clock.applyClockOffset(5000);
  clock.applyClockOffset(5800);
  assert.equal(clock.getGameClockOffsetMs(), 5000);
  clock.applyClockOffset(9000);
  assert.equal(clock.getGameClockOffsetMs(), 9000);
  clock.applyClockOffset(NaN);
  assert.equal(clock.getGameClockOffsetMs(), 9000);
});

test('Regelmäßiger Abgleich räumt nach dem Stoppen auf', () => {
  const stop = clock.startGameClockResync(60_000);
  assert.equal(typeof listeners['visibilitychange'], 'function');
  stop();
  assert.equal(listeners['visibilitychange'], undefined);
});
