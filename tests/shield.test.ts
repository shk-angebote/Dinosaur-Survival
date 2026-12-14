import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { sanitizeLedger } from '../src/server/economyAuthority.ts';
import { SHIELD_ITEMS, shieldRemainingMs } from '../src/shared/shieldRules.ts';

const T0 = 1_800_000_000_000;
const ledger = (over: Record<string, unknown> = {}) =>
  ({
    atMs: T0,
    resources: { meat: 0, wood: 0, stone: 0, fur: 0 },
    ember: 50,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: {},
    inputs: { completedTechs: [], fireMode: 'normal', hero: { meat: 0, fur: 0, wood: 0, stone: 0, fireSave: 0 }, vipResProdPct: 0, volcano: { active: false, resourceProdPct: 0 }, isVolcanoRuler: false },
    usage: {},
    seenClaimIds: [],
    sapphires: 1000,
    inventory: {},
    ...over,
  }) as any;
const run = (l: any, command: any, ctx: any = {}, at = T0) => executeEconomyCommand(l, 'u1', command, ctx, at);

test('Sechs Schilde mit Dauer und Preis', () => {
  assert.deepEqual(
    Object.entries(SHIELD_ITEMS).map(([id, s]) => [id, s.seconds, s.sapphires]),
    [
      ['shield_30m', 1800, 50],
      ['shield_1h', 3600, 80],
      ['shield_8h', 28800, 300],
      ['shield_12h', 43200, 400],
      ['shield_24h', 86400, 600],
      ['shield_72h', 259200, 1500],
    ]
  );
});

test('Kaufen: Saphire weg, Schild im Rucksack; ohne genug Saphire nicht', () => {
  const r = run(ledger(), { type: 'shield_buy', itemId: 'shield_8h' });
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.sapphires, 700);
  assert.equal(r.ledger.inventory!.shield_8h, 1);
  assert.equal(r.response.sapphiresSpent, 300);
  const poor = run(ledger({ sapphires: 49 }), { type: 'shield_buy', itemId: 'shield_30m' });
  assert.equal(poor.response.code, 'sapphires');
  assert.equal(poor.ledger.sapphires, 49);
  assert.equal(run(ledger(), { type: 'shield_buy', itemId: 'bones' }).response.code, 'invalid_item');
});

test('Aktivieren: Item weg, Restzeit läuft; ein zweites Schild verlängert', () => {
  const r = run(ledger({ inventory: { shield_1h: 2 } }), { type: 'shield_use', itemId: 'shield_1h' });
  assert.equal(r.response.shieldUntil, T0 + 3_600_000);
  assert.equal(r.ledger.inventory!.shield_1h, 1);
  const again = run({ ...r.ledger, atMs: T0 + 600_000 }, { type: 'shield_use', itemId: 'shield_1h' }, {}, T0 + 600_000);
  assert.equal(again.ledger.shieldUntil, T0 + 7_200_000);
  assert.equal(run({ ...again.ledger, atMs: T0 }, { type: 'shield_use', itemId: 'shield_1h' }).response.code, 'no_item');
  assert.equal(shieldRemainingMs(T0 + 5000, T0), 5000);
  assert.equal(shieldRemainingMs(T0 - 1, T0), 0);
  assert.equal(shieldRemainingMs(undefined, T0), 0);
});

test('Spähen: geschütztes Ziel abgelehnt, sonst erlischt der eigene Schild', () => {
  const own = ledger({ shieldUntil: T0 + 3_600_000 });
  const blocked = run(own, { type: 'shield_spy' }, { targetShieldUntil: T0 + 1000 });
  assert.equal(blocked.response.code, 'target_shielded');
  assert.equal(blocked.ledger.shieldUntil, T0 + 3_600_000);
  const ok = run(own, { type: 'shield_spy' }, { targetShieldUntil: T0 - 1 });
  assert.equal(ok.response.ok, true);
  assert.equal(ok.response.shieldUntil, 0);
  assert.equal(ok.ledger.shieldUntil, undefined);
});

test('Der Schild übersteht Speichern und Laden', () => {
  assert.equal(sanitizeLedger(ledger({ shieldUntil: T0 + 99 }))!.shieldUntil, T0 + 99);
});
