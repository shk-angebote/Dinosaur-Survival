/** Höhlentrupps als Märsche im Browser: Sie entstehen allein aus der Liste des Servers (src/game/delveMarches.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceDelveMarch, syncDelveMarches } from '../src/game/delveMarches.ts';
import { calcDeployedHeroIds, calcDeployedTroops } from '../src/game/worldHuntAndCombat.js';
import type { DelveJobDTO } from '../src/shared/apiTypes.ts';
import { cavePoint } from '../src/shared/caveSpots.ts';
import { syncPvpMarches } from '../src/shared/pvpMarches.ts';

const SEC = 1000;
const MIN = 60 * SEC;
const T0 = Date.UTC(2027, 0, 2, 12);
/** 40 Sekunden Weg, Kammer 6 bis 8, also drei Minuten in der Höhle. */
const job = (over: Partial<DelveJobDTO> = {}): DelveJobDTO => ({
  id: 'delve_1', caveId: 'cave_west', fight: 1, from: 6, to: 8, reached: 8, victory: true, heroIds: ['kaya', 'mira'],
  troops: { slinger: 400, clubman: 20, dinorider: 3 }, wounded: { slinger: 12, clubman: 0, dinorider: 0 },
  startedAt: T0, arriveAt: T0 + 40 * SEC, leavesAt: T0 + 40 * SEC + 3 * MIN, returnAt: T0 + 80 * SEC + 3 * MIN, ...over,
});
const [march] = syncDelveMarches([], [job()], T0);
const at = (nowMs: number, j = job()) => {
  const [m] = syncDelveMarches([], [j], nowMs);
  return [m.phase, m.startedAt - T0, m.phaseEndsAt - T0];
};

test('Hinweg, in der Höhle, Rückweg: Abschnitt und Uhr an jeder Grenze', () => {
  const arrive = 40 * SEC;
  const leave = arrive + 3 * MIN;
  const back = leave + 40 * SEC;
  assert.deepEqual(at(T0), ['marching_out', 0, arrive]);
  assert.deepEqual(at(T0 + arrive - 1), ['marching_out', 0, arrive]);
  assert.deepEqual(at(T0 + arrive), ['exploring', arrive, leave]);
  assert.deepEqual(at(T0 + leave - 1), ['exploring', arrive, leave]);
  assert.deepEqual(at(T0 + leave), ['marching_back', leave, back]);
  assert.deepEqual(at(T0 + back + 5 * MIN), ['marching_back', leave, back], 'wartet, bis der Server die Beute gebucht hat');
});

test('Scheitert der Trupp, verrät die Uhr in der Höhle es nicht: Sie läuft bis zum geplanten Ende', () => {
  const arrive = 40 * SEC;
  const lost = job({ victory: false, reached: 6, leavesAt: T0 + arrive + MIN, returnAt: T0 + 80 * SEC + MIN });
  assert.deepEqual(at(T0 + arrive + MIN - 1, lost), at(T0 + arrive + MIN - 1), 'genau wie bei einem Sieg');
  assert.deepEqual(at(T0 + arrive + MIN, lost), ['marching_back', arrive + MIN, 80 * SEC + MIN]);
});

test('Weitergehen ändert nur Abschnitt und Uhr desselben Marschs', () => {
  const [m] = syncDelveMarches([], [job()], T0);
  advanceDelveMarch(m, T0 + 41 * SEC);
  assert.equal(m.phase, 'exploring');
  assert.deepEqual({ ...m, phase: march.phase, startedAt: march.startedAt, phaseEndsAt: march.phaseEndsAt }, march);
});

test('Das Ziel ist die Höhle auf der Karte, mit Namen, Trupp und Marschzeit', () => {
  assert.deepEqual([march.id, march.kind, march.targetName, march.targetTileX, march.targetTileY], ['delve_1', 'delve', 'Dino-Höhle West', 240, 600]);
  assert.deepEqual({ xPct: march.targetX, yPct: march.targetY }, cavePoint('cave_west'));
  assert.deepEqual([march.heroes, march.troops, march.travelSec], [['kaya', 'mira'], { slinger: 400, clubman: 20, dinorider: 3 }, 40]);
  assert.deepEqual(march.job, job());
});

test('Die Liste des Servers ersetzt alle Höhlentrupps, andere Märsche bleiben', () => {
  const hunt = { id: 'hunt_1', kind: 'hunt', heroes: ['zara'] };
  const gather = { id: 'g_1' };
  const before = [hunt, march, gather];
  assert.deepEqual(syncDelveMarches(before, [job({ id: 'delve_2', caveId: 'cave_east' })], T0).map((m) => m.id), ['delve_2', 'hunt_1', 'g_1']);
  assert.deepEqual(syncDelveMarches(before, undefined, T0), [hunt, gather], 'abgeholt oder nie da gewesen');
  assert.deepEqual(syncDelveMarches(undefined, [job()], T0).map((m) => m.id), ['delve_1'], 'neues Gerät');
  assert.deepEqual(before.map((m) => m.id), ['hunt_1', 'delve_1', 'g_1'], 'die alte Liste bleibt, wie sie war');
});

test('Angriffe und Höhlentrupps werden getrennt abgeglichen: Die Karten behalten ihre Reihenfolge', () => {
  const attack = {
    attackId: 'pvp_1', defenderUid: 'b', defenderName: 'Bären', targetTile: { tileX: 10, tileY: 10 }, heroIds: [], troops: { slinger: 1, clubman: 0, dinorider: 0 },
    startedAt: T0, arrivesAt: T0 + MIN, returnsAt: T0 + 2 * MIN,
  } as any;
  let list: any[] = [{ id: 'hunt_1', kind: 'hunt' }];
  const orders = new Set<string>();
  for (let i = 0; i < 3; i++) {
    list = syncDelveMarches(list, [job()], T0);
    list = syncPvpMarches(list, [attack], T0);
    orders.add(list.map((m) => m.id).join());
    list = syncDelveMarches(list, [job()], T0);
    orders.add(list.map((m) => m.id).join());
  }
  assert.deepEqual([...orders], ['delve_1,hunt_1,pvp_1']);
});

test('Helden und Soldaten eines Höhlentrupps gelten überall als unterwegs', () => {
  const state = { worldMarches: [march] };
  assert.deepEqual([...calcDeployedHeroIds(state)], ['kaya', 'mira']);
  assert.deepEqual(calcDeployedTroops(state), { slinger: 400, clubman: 20, dinorider: 3 });
});
