import test from 'node:test';
import assert from 'node:assert/strict';
import { calcMarchSec, heroMarchPct, villagePoint } from '../src/shared/marchRules.ts';
import { serverMarchSec, volcanoSpeedPct } from '../src/server/marchTime.ts';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';

const Browser = BrowserModule as any;
const home = { xPct: 20, yPct: 78 };

/** Kopie der bisherigen Browser-Formel: Die neue gemeinsame Rechnung muss dasselbe liefern. */
function old(t: any, h: any, hero: number, volc: number, vip: number, nets: boolean) {
  const dist = Math.hypot((t.xPct - h.xPct) * 1.6, t.yPct - h.yPct);
  let sec = Math.max(16, Math.round((14 + dist * 1.15) / (1 + hero + volc + vip)));
  if (nets) sec = Math.max(12, Math.round(sec * 0.8));
  return sec;
}

test('Marschzeit: identisch mit der bisherigen Formel, auch im Browser-Modul', () => {
  for (let x = 0; x <= 100; x += 7) {
    for (let y = 0; y <= 100; y += 9) {
      for (const [hero, volc, vip, nets] of [[0, 0, 0, false], [0.1, 0.04, 0.03, false], [0.35, 0.1, 0.2, true]] as const) {
        const t = { xPct: x, yPct: y };
        const want = old(t, home, hero, volc, vip, nets);
        assert.equal(calcMarchSec(home, t, { hero, volcano: volc, vip, nets }), want);
        assert.equal(Browser.calcWorldMarchTravelSec({ targetPos: t, homePos: home, heroMarchBonus: hero, volcSpeedBonus: volc, vipMarchBonus: vip, hasNetsTech: nets }), want);
      }
    }
  }
});

test('Heldenbonus: nur Mira, wächst mit Sternen, Splittern und Stufe', () => {
  assert.equal(heroMarchPct(undefined), 0);
  assert.equal(heroMarchPct({ mira: { unlocked: false, level: 20, stars: 3 } } as any), 0);
  assert.equal(heroMarchPct({ zara: { unlocked: true, level: 20, stars: 3 } } as any), 0);
  assert.equal(heroMarchPct({ mira: { unlocked: true, level: 1, stars: 1 } } as any), 0.1);
  assert.equal(heroMarchPct({ mira: { unlocked: true, level: 2, stars: 1 } } as any), 0.1);
  assert.equal(heroMarchPct({ mira: { unlocked: true, level: 11, stars: 3, starTier: 2 } } as any), 0.19);
  assert.equal(heroMarchPct({ mira: { unlocked: true, level: 50, stars: 5, starTier: 3 } } as any), 0.35);
});

test('Dorfmitte: wie im Browser', () => {
  assert.deepEqual(villagePoint({ tileX: 240, tileY: 940 }), { xPct: (243 / 1200) * 100, yPct: (943 / 1200) * 100 });
  const b = Browser.calcHomePos({ homeTile: { x: 5000, y: -3 } });
  assert.deepEqual(villagePoint({ tileX: 5000, tileY: -3 }), { xPct: b.xPct, yPct: b.yPct });
});

test('Server: rechnet mit seinen eigenen Werten (Dorf, Held, VIP, Netze, Vulkan)', () => {
  const tile = { tileX: 240, tileY: 940 };
  const target = { xPct: 70, yPct: 30 };
  const plain = serverMarchSec(undefined, tile, target, 0);
  assert.equal(plain, calcMarchSec(villagePoint(tile), target, {}));
  const ledger: any = { heroes: { mira: { unlocked: true, level: 1, stars: 1 } }, vip: { points: 1000 }, inputs: { completedTechs: ['nets'] } };
  const fast = serverMarchSec(ledger, tile, target, 0.06);
  assert.equal(fast, calcMarchSec(villagePoint(tile), target, { hero: 0.1, vip: 0.03, volcano: 0.06, nets: true }));
  assert.ok(fast < plain);
});

test('Vulkan-Tempo: nur Herrscher und dessen Allianz', () => {
  const v: any = { holderUid: 'chef', activeBuffs: { active: true, holderAllianceId: 'a1', troopSpeedPct: 6 } };
  assert.equal(volcanoSpeedPct(v, 'chef', null), 0.06);
  assert.equal(volcanoSpeedPct(v, 'freund', 'a1'), 0.06);
  assert.equal(volcanoSpeedPct(v, 'fremd', 'a2'), 0);
  assert.equal(volcanoSpeedPct(v, 'fremd', null), 0);
  assert.equal(volcanoSpeedPct({ holderUid: null } as any, 'chef', 'a1'), 0);
  assert.equal(volcanoSpeedPct({ ...v, activeBuffs: { ...v.activeBuffs, active: false } }, 'chef', null), 0);
});
