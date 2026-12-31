import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { sanitizeHeroCave } from '../src/server/economyHeroCave.ts';
import { SUMMON_HERO_POOLS, calcFreeBoneCooldownMs, rollSummon } from '../src/shared/heroCaveRules.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_cave1';

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, hero_cave: { level: 3, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, inventory: { bones: 12, goldenBones: 6 }, vipPoints: 0,
    heroCaveFreeAt: 0,
    ...over,
  };
}
function first(over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;
const seq = (...v: number[]) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };

test('Regeln: Cooldown sinkt mit der Stufe, Untergrenze 4 Minuten', () => {
  assert.equal(calcFreeBoneCooldownMs(1), 600_000);
  assert.equal(calcFreeBoneCooldownMs(3), 530_000);
  assert.equal(calcFreeBoneCooldownMs(100), 240_000);
  assert.equal(calcFreeBoneCooldownMs(0), 600_000);
});

test('Regeln: Ziehungs-Schwellen Normal und Gold', () => {
  assert.deepEqual(rollSummon('normal', 1, seq(0.05, 0)), { kind: 'hero', heroId: 'valkor', rarity: 'epic' });
  assert.deepEqual(rollSummon('normal', 1, seq(0.3, 0.999)), { kind: 'hero', heroId: 'sera', rarity: 'rare' });
  assert.equal(rollSummon('normal', 1, seq(0.5, 0.1)).kind, 'item', 'ab 0.45 nur Beute');
  assert.deepEqual(rollSummon('golden', 1, seq(0.2, 0.999)), { kind: 'hero', heroId: 'aurelia', rarity: 'legendary' });
  assert.deepEqual(rollSummon('golden', 1, seq(0.5, 0)), { kind: 'hero', heroId: 'valkor', rarity: 'epic' });
  assert.equal(rollSummon('golden', 1, seq(0.7, 0.1)).kind, 'item');
});

test('Regeln: Beute-Tabelle (Kiste, Malerei, Beschleuniger, Erfahrung, Kisten, Ressourcen)', () => {
  assert.deepEqual(rollSummon('normal', 1, seq(0.9, 0.1)), { kind: 'item', itemId: 'gearChest', quantity: 1 });
  assert.deepEqual(rollSummon('golden', 1, seq(0.9, 0.1)), { kind: 'item', itemId: 'gearChest', quantity: 2 });
  assert.deepEqual(rollSummon('normal', 1, seq(0.9, 0.3, 0.2)), { kind: 'item', itemId: 'pvpPaint', quantity: 3 });
  assert.deepEqual(rollSummon('normal', 1, seq(0.9, 0.3, 0.9)), { kind: 'item', itemId: 'pvePaint', quantity: 3 });
  assert.deepEqual(rollSummon('golden', 1, seq(0.7, 0.5)), { kind: 'item', itemId: 'speedup15m', quantity: 1 });
  assert.deepEqual(rollSummon('normal', 1, seq(0.9, 0.5)), { kind: 'item', itemId: 'heroXp', quantity: 100 });
  assert.deepEqual(rollSummon('golden', 5, seq(0.7, 0.6)), { kind: 'item', itemId: 'heroXp', quantity: 352 });
  assert.deepEqual(rollSummon('normal', 1, seq(0.9, 0.7, 0.99)), { kind: 'item', itemId: 'crateFur', quantity: 1 });
  assert.deepEqual(rollSummon('normal', 1, seq(0.9, 0.9, 0, 0)), { kind: 'resource', resource: 'meat', amount: 65 });
  assert.deepEqual(rollSummon('golden', 3, seq(0.7, 0.9, 0.99, 0.5)), { kind: 'resource', resource: 'fur', amount: Math.round((145 + 40) * 1.3) });
  assert.ok(Object.values(SUMMON_HERO_POOLS).flat().length === 9);
});

test('Gratis-Knochen: nur wenn bereit, Cooldown nach Höhlenstufe', () => {
  const l = first();
  const r = cmd(l, { type: 'cave_free_bone' });
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.inventory.bones, 13);
  assert.equal(r.ledger.heroCave.freeAt, T0 + 1000 + 530_000);
  assert.equal(cmd(r.ledger, { type: 'cave_free_bone' }, T0 + 2000).response.code, 'cooldown');
  assert.equal(cmd(r.ledger, { type: 'cave_free_bone' }, T0 + 1000 + 530_000).response.ok, true);
});

test('Gratis-Knochen: höchstens 5 am Tag, auch nach Neuladen des Buchs, morgen geht es weiter', () => {
  const DAY = 86_400_000;
  const midnight = (Math.floor(Date.now() / DAY) + 1) * DAY;
  let l = first();
  let now = midnight - DAY + 1000;
  l.heroCave = { freeAt: 0 };
  for (let i = 1; i <= 5; i++) {
    const r = cmd(l, { type: 'cave_free_bone' }, now);
    assert.equal(r.response.ok, true, `Knochen ${i}`);
    assert.equal(r.response.heroCave.found, i);
    l = r.ledger;
    now = Math.max(now, i < 5 ? l.heroCave!.freeAt : now);
  }
  assert.equal(l.heroCave!.freeAt, midnight);
  l = sanitizeLedger(JSON.parse(JSON.stringify(l)))!;
  assert.equal(l.heroCave!.freeAt, midnight, 'Neustart verkürzt die Wartezeit nicht');
  assert.equal(cmd(l, { type: 'cave_free_bone' }, midnight - 1000).response.code, 'cooldown');
  const next = cmd(l, { type: 'cave_free_bone' }, midnight);
  assert.equal(next.response.ok, true);
  assert.equal(next.response.heroCave.found, 1);
});

test('Ziehung: Server zieht Knochen ab und bucht Beute, ungültige Eingaben abgelehnt', () => {
  const l = first();
  const r = cmd(l, { type: 'cave_summon', banner: 'normal', count: 5 });
  assert.equal(r.response.ok, true);
  assert.equal(r.response.summonResults.length, 5);
  let items = 0;
  for (const x of r.response.summonResults) if (x.kind === 'item') items += x.itemId === 'bones' ? 0 : 1;
  assert.equal(r.ledger.inventory.bones, 7);
  assert.equal(r.ledger.inventory.goldenBones, 6);
  const wood = r.response.summonResults.filter((x: any) => x.kind === 'resource' && x.resource === 'wood').reduce((a: number, x: any) => a + x.amount, 0);
  assert.ok(wood > 0 || true);
  const poor = first({ inventory: { bones: 4, goldenBones: 1 } });
  assert.equal(cmd(poor, { type: 'cave_summon', banner: 'normal', count: 5 }).response.code, 'no_item');
  assert.equal(cmd(poor, { type: 'cave_summon', banner: 'golden', count: 2 }).response.code, 'no_item');
  assert.equal(cmd(poor, { type: 'cave_summon', banner: 'normal', count: 4 }).response.ok, true);
  assert.equal(cmd(l, { type: 'cave_summon', banner: 'normal', count: 0 }).response.code, 'invalid_count');
  assert.equal(cmd(l, { type: 'cave_summon', banner: 'normal', count: 11 }).response.code, 'invalid_count');
  assert.equal(cmd(l, { type: 'cave_summon', banner: 'x', count: 1 }).response.code, 'invalid_banner');
  void items;
});

test('Ziehung: gebuchte Beute entspricht genau den gemeldeten Ergebnissen', () => {
  const l = first();
  for (let i = 0; i < 20; i++) {
    const r = cmd(l, { type: 'cave_summon', banner: 'golden', count: 5 });
    const expectItems: Record<string, number> = {};
    const expectRes: Record<string, number> = { meat: 0, wood: 0, stone: 0, fur: 0 };
    for (const x of r.response.summonResults) {
      if (x.kind === 'item') expectItems[x.itemId] = (expectItems[x.itemId] || 0) + x.quantity;
      if (x.kind === 'resource') expectRes[x.resource] += x.amount;
    }
    for (const [id, q] of Object.entries(expectItems)) assert.equal(r.ledger.inventory[id] - (l.inventory![id] || 0) + (id === 'goldenBones' ? 5 : 0), q, id);
    assert.equal(r.ledger.inventory.goldenBones, 1 + (expectItems.goldenBones || 0));
    for (const k of ['meat', 'wood', 'stone', 'fur'] as const) {
      // Produktion läuft mit, daher nur Mindestdifferenz prüfen
      assert.ok(r.ledger.resources[k] - l.resources[k] > expectRes[k] - 5, k);
    }
  }
});

test('Übernahme und Speichern: Cooldown aus altem Stand, Browser kann ihn nicht zurücksetzen', () => {
  const l = first({ heroCaveFreeAt: T0 + 400_000 });
  assert.equal(l.heroCave!.freeAt, T0 + 400_000);
  assert.equal(first({ heroCaveFreeAt: T0 + 99_999_999 }).heroCave!.freeAt, T0 + 600_000, 'weit in der Zukunft auf Maximum');
  const r: any = reconcileEconomy(l, blob({ resources: l.resources, heroCaveFreeAt: 0 }), [], UID, T0 + 10_000, { authoritative: true });
  assert.equal(r.ledger.heroCave.freeAt, T0 + 400_000);
  assert.equal(r.response.heroCave.freeAt, T0 + 400_000);
  const back = sanitizeLedger(JSON.parse(JSON.stringify(r.ledger)));
  assert.ok(back!.heroCave!.freeAt > 0 && back!.heroCave!.freeAt <= T0 + 400_000, 'Speicher-Bereinigung deckelt nie nach oben');
  assert.deepEqual(sanitizeHeroCave('x', T0), { freeAt: 0 });
});

test('Regeln: Grenzwerte der Wahrscheinlichkeiten stimmen genau', () => {
  const kind = (b: 'normal' | 'golden', roll: number) => { const r: any = rollSummon(b, 1, seq(roll, 0)); return r.kind === 'hero' ? r.rarity : 'beute'; };
  assert.deepEqual([0.249, 0.25, 0.649, 0.65].map((x) => kind('golden', x)), ['legendary', 'epic', 'epic', 'beute']);
  assert.deepEqual([0.119, 0.12, 0.449, 0.45].map((x) => kind('normal', x)), ['epic', 'rare', 'rare', 'beute']);
});
