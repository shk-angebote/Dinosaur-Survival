import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAILY_LOGIN_REWARD_RULES, VIP_LEVEL_RULES, VIP_SAPPHIRE_PACKAGES, VIP_TOKEN_POINTS, getVipRule } from '../src/shared/vipRules.ts';
import { CRATE_DEFS } from '../src/server/economyCommands.ts';

const src = readFileSync(new URL('../src/game/gameRuntime.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');

function block(start: string, end: string): string {
  const a = src.indexOf(start);
  assert.ok(a >= 0, start);
  const b = src.indexOf(end, a);
  assert.ok(b > a, end);
  return src.slice(a, b);
}

test('Abgleich mit dem Spiel: VIP-Stufen (Punkte und Boni)', () => {
  const b = block('const VIP_LEVELS = [', '\n        ];');
  const numbers = (key: string) => [...b.matchAll(new RegExp(`${key}: (\\d+)`, 'g'))].map((m) => Number(m[1]));
  assert.deepEqual(numbers('level'), VIP_LEVEL_RULES.map((l) => l.level));
  assert.deepEqual(numbers('reqPoints'), VIP_LEVEL_RULES.map((l) => l.reqPoints));
  assert.deepEqual(numbers('resProdPct'), VIP_LEVEL_RULES.map((l) => l.resProdPct));
  assert.deepEqual(numbers('buildSpeedPct'), VIP_LEVEL_RULES.map((l) => l.buildSpeedPct));
  assert.deepEqual(numbers('freeFinishSec'), VIP_LEVEL_RULES.map((l) => l.freeFinishSec));
  assert.deepEqual(numbers('researchSpeedPct'), VIP_LEVEL_RULES.map((l) => l.researchSpeedPct));
});

test('Abgleich mit dem Spiel: Tagesbelohnungen', () => {
  const b = block('const DAILY_LOGIN_REWARDS = [', '\n        ];');
  const days = [...b.matchAll(/day: (\d+),/g)].map((m) => Number(m[1]));
  assert.deepEqual(days, DAILY_LOGIN_REWARD_RULES.map((d) => d.day));
  const sap = [...b.matchAll(/sapphires: (\d+),/g)].map((m) => Number(m[1]));
  assert.deepEqual(sap, DAILY_LOGIN_REWARD_RULES.map((d) => d.sapphires));
  const pk = [...b.matchAll(/itemId: '(\w+)', count: (\d+)/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(pk, DAILY_LOGIN_REWARD_RULES.flatMap((d) => d.packages.map((p) => `${p.itemId}:${p.count}`)));
});

test('Abgleich mit dem Spiel: Kisten, VIP-Token, Punktepakete', () => {
  for (const [id, def] of Object.entries(CRATE_DEFS)) {
    const m = src.match(new RegExp(`id: '${id}',[\\s\\S]*?resource: '(\\w+)',\\s*amount: (\\d+),`));
    assert.ok(m, id);
    assert.equal(m![1], def.resource, id);
    assert.equal(Number(m![2]), def.amount, id);
  }
  for (const [id, pts] of Object.entries(VIP_TOKEN_POINTS)) {
    const m = src.match(new RegExp(`id: '${id}',[\\s\\S]*?vipPoints: (\\d+),`));
    assert.ok(m, id);
    assert.equal(Number(m![1]), pts, id);
  }
  for (const [pts, cost] of Object.entries(VIP_SAPPHIRE_PACKAGES)) {
    assert.ok(src.includes(`data-vip-buy-sap="${pts}"\n                      data-vip-sap-cost="${cost}"`), `${pts} -> ${cost}`);
  }
});

test('VIP: Stufe aus Punkten', () => {
  assert.equal(getVipRule(0).level, 1);
  assert.equal(getVipRule(999).level, 1);
  assert.equal(getVipRule(1000).level, 2);
  assert.equal(getVipRule(10_000_000).level, 10);
});
