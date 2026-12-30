import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { calcHealing, calcHerbal, calcInfirmaryCapacity, graveyardRevivePerTotem } from '../src/shared/healRules.ts';
import { calcInfirmaryCapacity as fromVillage } from '../src/game/villageBuildings.js';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_heilung1';
const tiers = (a: Record<number, number> = {}) => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, ...a });

function blob(over: Record<string, unknown> = {}, infLvl = 3, workers = 0) {
  return {
    resources: { meat: 50000, wood: 50000, stone: 50000, fur: 50000 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: {
      bonfire: { level: 5, workers: 0 },
      hut: { level: 2, workers: 0 },
      slinger: { level: 3, workers: 0 },
      infirmary: { level: infLvl, workers },
      graveyard: { level: 2, workers: 0 },
    },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 100,
    inventory: { speedup5m: 3, shamanTotem: 2, bones: 5 },
    vipPoints: 0,
    troopTiers: { slinger: tiers({ 1: 100 }), clubman: tiers({ 1: 50 }), dinorider: tiers({ 1: 10 }) },
    activeTrainings: { slinger: null, clubman: null, dinorider: null },
    ...over,
  };
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;
const sync = (l: EconomyLedgerDTO, over: Record<string, unknown>, now: number) => {
  const r: any = reconcileEconomy(l, blob(over), [], UID, now, { authoritative: true });
  assert.ok(r.ok);
  return r;
};
/** Ledger, in dem 30 Schleuderer und 6 Keulenschwinger das Dorf verlassen haben. */
function wounded(over: Record<string, unknown> = {}, infLvl = 3, workers = 0): EconomyLedgerDTO {
  const a: any = reconcileEconomy(undefined, blob(over, infLvl, workers), [], UID, T0, { authoritative: true });
  const b = sync(a.ledger, { ...over, troopTiers: { slinger: tiers({ 1: 70 }), clubman: tiers({ 1: 44 }), dinorider: tiers({ 1: 10 }) } }, T0 + 500);
  assert.equal(b.ledger.troops.away.slinger[1], 30);
  return b.ledger;
}

test('Alle nötigen Beschleuniger auf einmal: Heilung wird fertig, der Überschuss kommt zurück', () => {
  const l = wounded({ inventory: { speedup_heal_1h: 1, speedup5m: 3 } });
  const s = cmd(l, { type: 'troop_heal_start', injured: { slinger: 30, clubman: 6 } });
  assert.equal(s.response.ok, true, s.response.error);
  const r = cmd(s.ledger, { type: 'speedup_all', speedupKind: 'heal' }, T0 + 2000);
  assert.equal(r.response.ok, true, r.response.error);
  assert.deepEqual(r.response.speedupsUsed, [{ itemId: 'speedup_heal_1h', count: 1 }]);
  assert.ok(r.response.speedupRefunds.length > 0);
  assert.equal(r.ledger.troops.heal, null);
});

test('Regeln: Kapazität stimmt mit dem Dorf-Code überein, Kosten und Dauer', () => {
  for (const l of [0, 1, 5, 25, 99]) assert.equal(calcInfirmaryCapacity(l), fromVillage(l), `Stufe ${l}`);
  const h = calcHealing(36, 3, 0);
  assert.deepEqual(h.cost, { meat: 144, wood: 72 });
  assert.equal(h.durationSec, 1092);
  assert.equal(calcInfirmaryCapacity(3), 1116);
  assert.equal(calcHealing(0, 3, 0).durationSec, 0);
  assert.ok(calcHealing(36, 3, 2).durationSec < h.durationSec, 'Arbeiter beschleunigen');
  assert.equal(calcHerbal(36, 100_000).cutMs, 25_000);
  assert.equal(graveyardRevivePerTotem(2), 11);
  assert.equal(graveyardRevivePerTotem(0), 0);
});

test('Heilung: Auftrag nach Serverregeln, Menge auf Rückkehr-Vorrat gekürzt', () => {
  const l = wounded();
  const r = cmd(l, { type: 'troop_heal_start', injured: { slinger: 999, clubman: 6, dinorider: 4 } });
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.troops.heal.total, 36, '30 + 6, Dinoreiter gar nicht verloren');
  const calc = calcHealing(36, 3, 0);
  assert.equal(r.ledger.troops.heal.endsAt, T0 + 1000 + calc.durationSec * 1000);
  assert.equal(Math.round(l.resources.meat - r.ledger.resources.meat), calc.cost.meat);
  assert.equal(r.ledger.troops.away.slinger[1], 0);
  assert.equal(cmd(r.ledger, { type: 'troop_heal_start', injured: { slinger: 1 } }).response.code, 'busy');
});

test('Heilung: Ablehnungen', () => {
  const l = wounded();
  assert.equal(cmd(first0(), { type: 'troop_heal_start', injured: { slinger: 5 } }).response.code, 'no_wounded');
  assert.equal(cmd(wounded({}, 0), { type: 'troop_heal_start', injured: { slinger: 5 } }).response.code, 'no_infirmary');
  const poor = wounded({ resources: { meat: 1, wood: 1, stone: 1, fur: 1 } });
  assert.equal(cmd(poor, { type: 'troop_heal_start', injured: { slinger: 30 } }).response.code, 'cost');
  assert.ok(l);
});
function first0(): EconomyLedgerDTO {
  const a: any = reconcileEconomy(undefined, blob(), [], UID, T0, { authoritative: true });
  return a.ledger;
}

test('Heilung: fertig nach Serverzeit, Truppen kehren in ihre Stufe zurück, einmalig', () => {
  const l = wounded();
  const s = cmd(l, { type: 'troop_heal_start', injured: { slinger: 30, clubman: 6 } });
  const ends = s.ledger.troops.heal.endsAt;
  const early = sync(s.ledger, { troopTiers: { slinger: tiers({ 1: 70 }), clubman: tiers({ 1: 44 }), dinorider: tiers({ 1: 10 }) } }, ends - 1000);
  assert.equal(early.response.completedHealing, undefined);
  const done = sync(s.ledger, { troopTiers: { slinger: tiers({ 1: 70 }), clubman: tiers({ 1: 44 }), dinorider: tiers({ 1: 10 }) } }, ends + 1000);
  assert.equal(done.ledger.troops.tiers.slinger[1], 100);
  assert.equal(done.ledger.troops.tiers.clubman[1], 50);
  assert.equal(done.ledger.troops.heal, null);
  assert.equal(done.response.completedHealing.length, 1);
  assert.equal(done.response.completedHealing[0].total, 36);
  assert.equal(done.response.troopCorrections.slinger, undefined, 'Ereignis, keine Korrektur');
  const again = sync(done.ledger, { troopTiers: { slinger: tiers({ 1: 100 }), clubman: tiers({ 1: 50 }), dinorider: tiers({ 1: 10 }) } }, ends + 11_000);
  assert.equal(again.ledger.troops.tiers.slinger[1], 100);
  assert.equal(again.response.completedHealing, undefined);
});

test('Browser kann Heilung nicht vorzeitig abschließen: Truppen nur nach Ablauf', () => {
  const l = wounded();
  const s = cmd(l, { type: 'troop_heal_start', injured: { slinger: 30 } });
  const cheat = sync(s.ledger, { troopTiers: { slinger: tiers({ 1: 100 }), clubman: tiers({ 1: 44 }), dinorider: tiers({ 1: 10 }) } }, T0 + 5000);
  assert.equal(cheat.ledger.troops.tiers.slinger[1], 70);
  assert.equal(cheat.response.troopCorrections.slinger[1], -30);
});

test('Heilung: kostenlos fertig nur bei kleinem Rest, Kräutermedizin, Beschleuniger, Saphire', () => {
  const l = wounded();
  const s = cmd(l, { type: 'troop_heal_start', injured: { slinger: 30, clubman: 6 } });
  const ends = s.ledger.troops.heal.endsAt;
  assert.equal(cmd(s.ledger, { type: 'troop_heal_finish_free' }, T0 + 2000).response.code, 'too_long');
  const free = cmd(s.ledger, { type: 'troop_heal_finish_free' }, ends - 10_000);
  assert.equal(free.response.completedHealing.length, 1);

  const h = cmd(s.ledger, { type: 'troop_heal_herbal', paymentId: 'meat' }, T0 + 2000);
  assert.equal(h.response.ok, true);
  const calcH = calcHerbal(36, s.ledger.troops.heal.baseDurationMs);
  assert.equal(h.ledger.troops.heal.endsAt, ends - calcH.cutMs);
  assert.equal(h.ledger.troops.heal.herbalUsed, 1);
  assert.equal(cmd(s.ledger, { type: 'troop_heal_herbal', paymentId: 'gold' }, T0 + 2000).response.code, 'invalid_payment');
  const bones = cmd(s.ledger, { type: 'troop_heal_herbal', paymentId: 'bones' }, T0 + 2000);
  assert.equal(bones.ledger.inventory.bones, 5 - calcH.cost.bones);
  const noBones = wounded({ inventory: { bones: 0 } });
  const s2 = cmd(noBones, { type: 'troop_heal_start', injured: { slinger: 30 } });
  assert.equal(cmd(s2.ledger, { type: 'troop_heal_herbal', paymentId: 'bones' }, T0 + 2000).response.code, 'cost');

  const it = cmd(s.ledger, { type: 'troop_heal_speedup_item', itemId: 'speedup5m' }, T0 + 2000);
  assert.equal(it.ledger.inventory.speedup5m, 2);
  assert.equal(cmd(s.ledger, { type: 'troop_heal_speedup_item', itemId: 'crateMeat' }, T0 + 2000).response.code, 'invalid_item');
  const sap = cmd(s.ledger, { type: 'troop_heal_speedup_sapphires' }, T0 + 2000);
  assert.equal(sap.response.completedHealing.length, 1);
  assert.ok(sap.response.sapphiresSpent > 0);
  const poor = wounded({ sapphires: 0 });
  const s3 = cmd(poor, { type: 'troop_heal_start', injured: { slinger: 30 } });
  assert.equal(cmd(s3.ledger, { type: 'troop_heal_speedup_sapphires' }, T0 + 2000).response.code, 'sapphires');
});

test('Wiederbelebung: Totems, Menge je Totem, nur aus dem Rückkehr-Vorrat', () => {
  const l = wounded(); // 30 Schleuderer weg, Friedhof 2 => 11 pro Totem
  const r = cmd(l, { type: 'troop_revive', revive: { slinger: 11 } });
  assert.equal(r.response.ok, true);
  assert.equal(r.response.totemsUsed, 1);
  assert.equal(r.ledger.inventory.shamanTotem, 1);
  assert.equal(r.ledger.troops.tiers.slinger[1], 81);
  assert.equal(r.ledger.troops.away.slinger[1], 19);
  const two = cmd(l, { type: 'troop_revive', revive: { slinger: 20 } });
  assert.equal(two.response.totemsUsed, 2);
  assert.equal(two.ledger.inventory.shamanTotem, 0);
  const tooMany = cmd(l, { type: 'troop_revive', revive: { slinger: 30 } }); // 3 Totems nötig, nur 2 da
  assert.equal(tooMany.response.code, 'no_totems');
  assert.equal(cmd(l, { type: 'troop_revive', revive: { dinorider: 5 } }).response.code, 'none_revived');
  const noGrave = wounded({ buildings: { ...blob().buildings, graveyard: { level: 0, workers: 0 } } });
  assert.equal(cmd(noGrave, { type: 'troop_revive', revive: { slinger: 5 } }).response.code, 'no_graveyard');
});

test('Startgutschrift: schon vorhandene Verwundete/Gefallene werden einmalig übernommen', () => {
  const a: any = reconcileEconomy(undefined, blob({ awaySeed: { slinger: 12, clubman: 0, dinorider: 0 } }), [], UID, T0, { authoritative: true });
  assert.equal(a.ledger.troops.away.slinger[1], 12);
  assert.equal(a.ledger.troops.awaySeeded, true);
  const b = sync(a.ledger, { awaySeed: { slinger: 50, clubman: 0, dinorider: 0 } }, T0 + 10_000);
  assert.equal(b.ledger.troops.away.slinger[1], 12, 'kein zweites Mal');
  // Altes Buch ohne awaySeeded
  const old = structuredClone(a.ledger);
  delete (old.troops as any).awaySeeded;
  old.troops!.away.slinger[1] = 4;
  const c = sync(old, { awaySeed: { slinger: 12, clubman: 0, dinorider: 0 } }, T0 + 10_000);
  assert.equal(c.ledger.troops.away.slinger[1], 12, 'nur der fehlende Teil');
});

test('Übernahme einer schon laufenden Heilung und Speichern/Laden', () => {
  const now = T0;
  const a: any = reconcileEconomy(undefined, blob({ activeHealing: { troops: { slinger: 7, clubman: 0, dinorider: 0 }, totalCount: 7, startedAt: now - 1000, endsAt: now + 90_000, baseDurationMs: 91_000, herbalUsedCount: 1 } }), [], UID, now, { authoritative: true });
  assert.equal(a.ledger.troops.heal.total, 7);
  assert.equal(a.ledger.troops.heal.herbalUsed, 1);
  const back = sanitizeLedger(JSON.parse(JSON.stringify(a.ledger)));
  assert.deepEqual(back!.troops!.heal, a.ledger.troops.heal);
});

test('Teleport: verbraucht genau ein Teleport-Item aus dem Buch', () => {
  const l = wounded({ inventory: { teleportItem: 1 } });
  const r = cmd(l, { type: 'teleport' });
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.inventory.teleportItem, 0);
  assert.equal(cmd(r.ledger, { type: 'teleport' }, T0 + 2000).response.code, 'no_teleport');
});
