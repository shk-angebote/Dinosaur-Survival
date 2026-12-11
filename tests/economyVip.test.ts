import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const DAY = 86_400_000;
const UID = 'guest_vip1';

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 5000, wood: 5000, stone: 5000, fur: 5000 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 3, workers: 0 }, hut: { level: 2, workers: 0 }, hunter: { level: 2, workers: 0 }, lumber: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 100,
    inventory: { vipToken100: 2, vipToken500: 1 },
    vipPoints: 0,
    vipDailyClaimDate: null,
    dailyLogin: { lastClaimDate: null, streak: 0, totalClaimedDays: 0 },
    ...over,
  };
}
function first(over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000, ctx = {}) => executeEconomyCommand(l, UID, c, ctx, now) as any;

test('VIP: erster Abgleich übernimmt Punkte und Login-Stand, danach gehört beides dem Server', () => {
  const l = first({ vipPoints: 1200, dailyLogin: { lastClaimDate: '2027-01-10', streak: 3, totalClaimedDays: 5 } });
  assert.deepEqual(l.vip, { points: 1200, dailyClaimDay: null });
  assert.deepEqual(l.daily, { lastClaimDay: '2027-01-10', streak: 3, total: 5 });
  const r: any = reconcileEconomy(l, blob({ vipPoints: 999999, dailyLogin: { lastClaimDate: null, streak: 0, totalClaimedDays: 0 } }), [], UID, T0 + 10_000, { authoritative: true });
  assert.equal(r.ledger.vip.points, 1200, 'Browser kann VIP-Punkte nicht erhöhen');
  assert.equal(r.ledger.daily.streak, 3, 'Browser kann Login-Stand nicht zurücksetzen');
  assert.equal(r.response.vip.points, 1200);
});

test('VIP: Produktionsbonus kommt aus den Server-Punkten, nicht aus dem Browser-Bericht', () => {
  const l = first({ vipPoints: 3500 }); // Stufe 3 = 9 %
  const b: any = blob({ vipPoints: 0 });
  b.economyInputs = { ...b.economyInputs, vipResProdPct: 200 };
  const r: any = reconcileEconomy(l, b, [], UID, T0 + 10_000, { authoritative: true });
  assert.equal(r.ledger.inputs.vipResProdPct, 9);
});

test('vip_use_token: zieht Token ab, addiert Punkte, begrenzt auf Bestand', () => {
  const l = first();
  const r = cmd(l, { type: 'vip_use_token', itemId: 'vipToken100', count: 5 });
  assert.equal(r.response.ok, true);
  assert.equal(r.response.vipGain, 200);
  assert.equal(r.ledger.vip.points, 200);
  assert.equal(r.ledger.inventory.vipToken100, 0);
  const again = cmd(r.ledger, { type: 'vip_use_token', itemId: 'vipToken100' });
  assert.equal(again.response.code, 'no_item');
  assert.equal(cmd(l, { type: 'vip_use_token', itemId: 'speedup5m' }).response.code, 'invalid_item');
});

test('vip_buy_points: nur feste Pakete oder der Rest bis zur nächsten Stufe, Preis vom Server', () => {
  const l = first({ vipPoints: 900 });
  assert.equal(cmd(l, { type: 'vip_buy_points', points: 100 }).ledger.sapphires, 50);
  assert.equal(cmd(l, { type: 'vip_buy_points', points: 7 }).response.code, 'invalid_points');
  const fill = cmd(l, { type: 'vip_buy_points', points: 100 }); // Rest bis Stufe 2 ist ebenfalls 100
  assert.equal(fill.response.ok, true);
  const l2 = first({ vipPoints: 600, sapphires: 1000 });
  const f = cmd(l2, { type: 'vip_buy_points', points: 400 }); // Rest 400 -> 180 Saphire
  assert.equal(f.response.ok, true);
  assert.equal(f.response.sapphiresSpent, 180);
  assert.equal(f.ledger.vip.points, 1000);
  assert.equal(cmd(first({ sapphires: 10 }), { type: 'vip_buy_points', points: 100 }).response.code, 'sapphires');
});

test('vip_claim_daily: einmal pro UTC-Tag, Punkte nach Stufe', () => {
  const l = first({ vipPoints: 1000 }); // Stufe 2 -> 120
  const r = cmd(l, { type: 'vip_claim_daily' });
  assert.equal(r.response.vipGain, 120);
  assert.equal(cmd(r.ledger, { type: 'vip_claim_daily' }, T0 + 2000).response.code, 'already_claimed');
  const next = cmd(r.ledger, { type: 'vip_claim_daily' }, T0 + DAY);
  assert.equal(next.response.ok, true);
});

test('claim_daily_login: Belohnung vom Server, einmal pro Tag, Serie zählt hoch', () => {
  let l = first({ sapphires: 0, inventory: {} });
  const r = cmd(l, { type: 'claim_daily_login' });
  assert.equal(r.response.ok, true);
  assert.equal(r.response.dailyReward.day, 1);
  assert.equal(r.ledger.sapphires, 25);
  assert.equal(r.ledger.inventory.crateMeat, 1);
  assert.equal(r.ledger.inventory.crateWood, 1);
  assert.equal(cmd(r.ledger, { type: 'claim_daily_login' }, T0 + 2000).response.code, 'already_claimed');
  const d2 = cmd(r.ledger, { type: 'claim_daily_login' }, T0 + DAY);
  assert.equal(d2.response.dailyReward.day, 2);
  assert.equal(d2.ledger.sapphires, 25 + 35);
  assert.equal(d2.ledger.daily.total, 2);
  // Tag 8 beginnt wieder bei Tag 1
  l = first({ sapphires: 0, inventory: {}, dailyLogin: { lastClaimDate: '2027-01-01', streak: 7, totalClaimedDays: 7 } });
  assert.equal(cmd(l, { type: 'claim_daily_login' }).response.dailyReward.day, 1);
});

test('Zeitzone: Tageswechsel um Mitternacht UTC, nicht nach Geräteuhr', () => {
  const l = first({ sapphires: 0, inventory: {} });
  const late = Date.UTC(2027, 0, 10, 23, 59, 0);
  const r = cmd(l, { type: 'claim_daily_login' }, late);
  assert.equal(r.ledger.daily.lastClaimDay, '2027-01-10');
  assert.equal(cmd(r.ledger, { type: 'claim_daily_login' }, late + 120_000).response.ok, true, 'nach Mitternacht UTC wieder möglich');
});

test('Bauen: VIP-Bonus kommt aus den Server-Punkten, nicht aus der Anfrage', () => {
  const l = first({ vipPoints: 0 });
  const normal = cmd(l, { type: 'build_start', buildingId: 'quarry' }, T0 + 1000, {});
  const cheat = cmd(l, { type: 'build_start', buildingId: 'quarry' }, T0 + 1000, { vipBuildSpeedPct: 200 });
  assert.equal(cheat.ledger.build.slot1.endsAt, normal.ledger.build.slot1.endsAt);
});

test('Speichern/Laden: VIP und Login überstehen sanitizeLedger', () => {
  const l = first({ vipPoints: 77, dailyLogin: { lastClaimDate: '2027-01-09', streak: 2, totalClaimedDays: 2 } });
  const back = sanitizeLedger(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(back!.vip, l.vip);
  assert.deepEqual(back!.daily, l.daily);
});
