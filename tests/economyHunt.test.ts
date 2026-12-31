import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { sanitizeWorld } from '../src/server/economyHunt.ts';
import { claimMarketStamina, getNextMarketResetTimestamp, regenStamina, resolveHunt, STAMINA_HARD_CAP } from '../src/shared/huntRules.ts';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_hunt1';
const comp = DINO_SPECIES.find((s) => s.id === 'compsognathus')!;

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, marketplace: { level: 2, workers: 0 } },
    // 400 Soldaten ohne Helden brauchen die Marschforschung (Grenze 300 → 450)
    economyInputs: { ...structuredClone(NEUTRAL_INPUTS), completedTechs: ['set_march_1', 'set_march_2', 'set_march_3', 'set_march_4', 'set_march_5', 'set_host'] },
    sapphires: 10, inventory: { bones: 1 }, vipPoints: 0,
    troopTiers: { slinger: { 1: 400 }, clubman: {}, dinorider: { 1: 450 } },
    heroes: { zara: { unlocked: true, level: 1, stars: 1 } },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
    ...over,
  };
}
function first(over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;
const hunt = (o: any = {}) => ({ type: 'hunt_start', expeditionId: 'h1', targetId: 'dino_1', speciesId: 'compsognathus', dinoLevel: 3, huntTroops: { dinorider: 450 }, itemIds: [], travelSec: 60, ...o });

test('Ausdauer: Startübernahme (auf 900 begrenzt) und Erholung nach Serverzeit', () => {
  assert.equal(first({ stamina: 5000 }).world!.stamina, STAMINA_HARD_CAP);
  const l = first();
  assert.equal(l.world!.stamina, 100);
  // Marktplatz Stufe 2: Intervall 120000/1.1 = 109091 ms; 10 Minuten = 5 Schritte
  const r = cmd(l, { type: 'stamina_claim' }, T0 + 1000); // Lieferung bereit
  assert.equal(r.response.ok, true);
  const w = { stamina: 100, regenAt: T0, marketClaimAt: 0 };
  regenStamina(w, 2, T0 + 600_000);
  assert.equal(w.stamina, 105);
  const cap = { stamina: 299, regenAt: T0, marketClaimAt: 0 };
  regenStamina(cap, 2, T0 + 10_000_000);
  assert.equal(cap.stamina, 300);
});

test('Marktplatz-Lieferung: einmal je Fenster, braucht den Marktplatz, Obergrenze 900', () => {
  const l = first();
  const a = cmd(l, { type: 'stamina_claim' });
  assert.equal(a.response.ok, true);
  assert.equal(a.response.staminaGained, 300);
  assert.equal(a.ledger.world.stamina, 400);
  assert.equal(a.ledger.world.marketClaimAt, getNextMarketResetTimestamp(T0 + 1000));
  assert.equal(cmd(a.ledger, { type: 'stamina_claim' }, T0 + 2000).response.code, 'cooldown');
  const none = first({ buildings: { bonfire: { level: 5, workers: 0 } } });
  assert.equal(cmd(none, { type: 'stamina_claim' }).response.code, 'no_marketplace');
  const full = { stamina: 800, regenAt: T0, marketClaimAt: 0 };
  assert.equal(claimMarketStamina(full, 1, T0).gained, 100);
  assert.equal(full.stamina, 900);
});

test('Jagd starten: Kosten, Auftrag mit Kampfkraft aus dem Buch, erfundene Werte zählen nicht', () => {
  const l = first();
  const r = cmd(l, { ...hunt(), squadPower: 99_999_999 });
  assert.equal(r.response.ok, true, JSON.stringify(r.response));
  assert.equal(r.ledger.world.stamina, 75);
  const job = r.ledger.world.hunts[0];
  assert.equal(job.squadPower, 18900, '450 Dinoreiter à 42, nicht die behauptete Kraft');
  assert.equal(job.victory, true);
  assert.equal(job.arriveAt, T0 + 1000 + 60_000);
  assert.equal(job.returnAt, T0 + 1000 + 120_000);
  assert.ok(job.xp > 0 && job.items.amethystSmall > 0);
});

test('Jagd starten: Ablehnungen', () => {
  const l = first();
  assert.equal(cmd(first({ stamina: 10 }), hunt()).response.code, 'stamina');
  assert.equal(cmd(l, hunt({ speciesId: 'nix' })).response.code, 'invalid_target');
  assert.equal(cmd(l, hunt({ dinoLevel: 9 })).response.code, 'invalid_level');
  assert.equal(cmd(l, hunt({ huntTroops: { slinger: 401 } })).response.code, 'invalid_troops');
  assert.equal(cmd(l, hunt({ huntTroops: { slinger: 0 } })).response.code, 'no_troops');
  assert.equal(cmd(l, hunt({ itemIds: ['krag'] })).response.code, 'invalid_heroes');
  const a = cmd(l, hunt({ huntTroops: { slinger: 240 } }));
  assert.equal(cmd(a.ledger, hunt({ expeditionId: 'h2', huntTroops: { slinger: 10 } })).response.code, 'dino_busy', 'Dino schon im Visier');
  assert.equal(cmd(a.ledger, hunt({ expeditionId: 'h1', targetId: 'dino_2' })).response.code, 'duplicate');
  assert.equal(cmd(a.ledger, hunt({ expeditionId: 'h2', targetId: 'dino_2', huntTroops: { slinger: 161 } })).response.code, 'invalid_troops', 'Truppen schon unterwegs');
  assert.equal(cmd(a.ledger, hunt({ expeditionId: 'h2', targetId: 'dino_2', huntTroops: { slinger: 160 } })).response.ok, true);
  const h = cmd(l, hunt({ itemIds: ['zara'] }));
  assert.equal(h.response.ok, true);
  assert.equal(cmd(h.ledger, hunt({ expeditionId: 'h2', targetId: 'dino_2', huntTroops: { slinger: 1 }, itemIds: ['zara'] })).response.code, 'invalid_heroes', 'Held schon unterwegs');
});

test('Beute abholen: erst bei Rückkehr, genau einmal, Rohstoffe, Gegenstände und Helden-XP', () => {
  const l = first();
  const a = cmd(l, hunt());
  const job = a.ledger.world.hunts[0];
  assert.equal(cmd(a.ledger, { type: 'hunt_collect', expeditionId: 'h1' }, job.returnAt - 1).response.code, 'not_ready');
  const b = cmd(a.ledger, { type: 'hunt_collect', expeditionId: 'h1' }, job.returnAt);
  assert.equal(b.response.ok, true);
  assert.equal(b.response.huntCollected.xp, job.xp);
  assert.deepEqual(b.response.huntCollected.resources, job.resources);
  const base = cmd(a.ledger, { type: 'stamina_claim' }, job.returnAt).ledger; // gleiche Zeit, ohne Beute
  for (const k of ['meat', 'wood', 'stone', 'fur'] as const) assert.ok(Math.abs(b.ledger.resources[k] - base.resources[k] - (job.resources[k] ?? 0)) < 0.01, k);
  assert.equal(b.ledger.inventory.heroXp, job.xp);
  assert.equal(b.ledger.inventory.amethystSmall, job.items.amethystSmall);
  assert.equal(b.ledger.world.hunts.length, 0);
  assert.equal(cmd(b.ledger, { type: 'hunt_collect', expeditionId: 'h1' }, job.returnAt + 1).response.code, 'no_hunt');
});

test('Gefecht: Sieg bei Übermacht, Niederlage mit Verlusten bei Unterlegenheit', () => {
  const win = resolveHunt(comp, 1, 200000, { slinger: 100, clubman: 0, dinorider: 0 }, () => 0.5);
  assert.equal(win.victory, true);
  assert.equal(win.troopsLost.slinger, 0);
  assert.ok(win.resources.meat! >= 1);
  const lose = resolveHunt(comp, 1, 1, { slinger: 100, clubman: 0, dinorider: 0 }, () => 0.99);
  assert.equal(lose.victory, false);
  assert.equal(lose.troopsLost.slinger, 25);
  assert.deepEqual(lose.resources, {});
  assert.equal(lose.xp, 0);
});

const NONE = { slinger: 0, clubman: 0, dinorider: 0 };
const collect = (l: EconomyLedgerDTO, now: number) => cmd(l, { type: 'hunt_collect', expeditionId: 'h1' }, now);
const recall = (l: EconomyLedgerDTO, now: number, id = 'h1') => cmd(l, { type: 'hunt_recall', expeditionId: id }, now);
/** Abgleich, bei dem der Browser `dinorider` Dinoreiter der Stufe 1 meldet. */
const report = (l: EconomyLedgerDTO, dinorider: number, now: number) =>
  reconcileEconomy(l, blob({ troopTiers: { slinger: { 1: 400 }, clubman: {}, dinorider: { 1: dinorider } } }), [], UID, now, { authoritative: true }) as any;

test('Verluste bucht der Server, sobald der Trupp zurück ist, genau einmal und auch gegen den Browser', () => {
  // 450 Dinoreiter sind nur wenig stärker als der Dino: Sieg mit Verlusten
  const a = cmd(first(), hunt());
  const job = a.ledger.world.hunts[0];
  const lost = job.losses.dinorider;
  assert.equal(job.victory, true);
  assert.ok(lost > 0 && lost < 450, String(lost));

  // Unterwegs fehlt noch niemand
  const marching = report(a.ledger, 450, job.arriveAt + 1000);
  assert.equal(marching.response.casualties, undefined);
  assert.equal(marching.ledger.troops.tiers.dinorider[1], 450);

  const home = collect(marching.ledger, job.returnAt);
  assert.equal(home.response.huntCollected.victory, true);
  const booked = report(home.ledger, 450, job.returnAt + 1000);
  assert.deepEqual(booked.response.casualties.map(({ mode, troops, fallen }: any) => ({ mode, troops, fallen })), [
    { mode: 'capacity', troops: { ...NONE, dinorider: lost }, fallen: undefined },
  ]);
  assert.equal(booked.ledger.troops.tiers.dinorider[1], 450 - lost);

  // Ein Browser, der die Verluste nicht abzieht, wird berichtigt; der ehrliche nicht
  const cheat = report(booked.ledger, 450, job.returnAt + 2000);
  assert.deepEqual(cheat.response.troopCorrections, { dinorider: { 1: -lost } });
  assert.equal(cheat.ledger.troops.tiers.dinorider[1], 450 - lost);
  const honest = report(booked.ledger, 450 - lost, job.returnAt + 2000);
  assert.deepEqual([honest.response.casualties, honest.response.troopCorrections ?? {}], [undefined, {}]);
});

test('Zwei Jagden mit derselben Marsch-Kennung ohne Abgleich dazwischen: Beide Verluste zählen', () => {
  const a = cmd(first(), hunt());
  const one = a.ledger.world.hunts[0];
  const b = cmd(collect(a.ledger, one.returnAt).ledger, hunt({ huntTroops: { dinorider: 450 - one.losses.dinorider } }), one.returnAt);
  const two = b.ledger.world.hunts[0];
  assert.ok(two.losses.dinorider > 0);
  const after = report(collect(b.ledger, two.returnAt).ledger, 450, two.returnAt + 1000);
  assert.equal(after.ledger.troops.tiers.dinorider[1], 450 - one.losses.dinorider - two.losses.dinorider);
});

test('Zurückgerufen: kein Kampf, keine Beute, keine Verluste, kein Wochenziel; die Ausdauer bleibt weg', () => {
  const a = cmd(first(), hunt({ itemIds: ['zara'] }));
  const { startedAt, arriveAt } = a.ledger.world.hunts[0];
  const turn = startedAt + 20_000;
  const r = recall(a.ledger, turn);
  assert.equal(r.response.ok, true, JSON.stringify(r.response));
  const job = r.response.world.hunts[0];
  assert.deepEqual([job.victory, job.losses, job.resources, job.items, job.xp], [false, NONE, {}, {}, 0]);
  assert.deepEqual([job.arriveAt, job.returnAt], [turn, turn + 20_000], 'zurück dauert so lange wie bisher hin');

  // Bis zur Heimkehr sind Held und Soldaten noch unterwegs
  assert.equal(cmd(r.ledger, hunt({ expeditionId: 'h2', targetId: 'dino_2', huntTroops: { slinger: 1 }, itemIds: ['zara'] }), turn + 1000).response.code, 'invalid_heroes');
  assert.equal(collect(r.ledger, turn + 19_999).response.code, 'not_ready');

  const home = collect(r.ledger, turn + 20_000);
  assert.ok(turn + 20_000 < arriveAt, 'früher daheim, als der Kampf gewesen wäre');
  assert.deepEqual(home.response.huntCollected, { id: 'h1', victory: false, resources: {}, items: {}, xp: 0 });
  assert.equal(home.ledger.weekly?.counts.hunts, undefined);
  assert.equal(home.ledger.world.stamina, 75);
  const after = report(home.ledger, 450, turn + 21_000);
  assert.equal(after.response.casualties, undefined);
  assert.equal(after.ledger.troops.tiers.dinorider[1], 450);
  assert.equal(cmd(after.ledger, hunt({ expeditionId: 'h2', huntTroops: { dinorider: 450 }, itemIds: ['zara'] }), turn + 22_000).response.ok, true);
});

test('Zurückrufen geht nur auf dem Hinweg; der Heimweg dauert mindestens 1,5 Sekunden', () => {
  const a = cmd(first(), hunt());
  const { startedAt, arriveAt } = a.ledger.world.hunts[0];
  const late = recall(a.ledger, arriveAt);
  assert.equal(late.response.code, 'too_late');
  assert.deepEqual(late.ledger.world.hunts[0], a.ledger.world.hunts[0], 'die Jagd läuft unverändert weiter');
  assert.equal(recall(a.ledger, startedAt + 1000, 'h9').response.code, 'no_hunt');
  const quick = recall(a.ledger, startedAt + 200);
  assert.equal(quick.ledger.world.hunts[0].returnAt, startedAt + 200 + 1500);
  // Zweimal gedrückt: Der Heimweg wird dadurch nicht kürzer oder länger
  const again = recall(quick.ledger, startedAt + 900);
  assert.equal(again.response.code, 'too_late');
  assert.equal(again.ledger.world.hunts[0].returnAt, startedAt + 200 + 1500);
});

test('Jagden von vor der Umstellung: Ihre Verluste hat der Browser schon abgezogen, der Server bucht sie nicht noch einmal', () => {
  const a = cmd(first(), hunt());
  const { losses, ...old } = a.ledger.world.hunts[0];
  const saved = { ...a.ledger, world: { ...a.ledger.world, hunts: [{ ...old, troopsLost: { slinger: 0, clubman: 0, dinorider: 90 } }] } };
  const back = sanitizeLedger(JSON.parse(JSON.stringify(saved)))!;
  const home = collect(back, old.returnAt);
  assert.equal(home.response.ok, true);
  const after = report(home.ledger, 360, old.returnAt + 1000);
  assert.equal(after.response.casualties, undefined);
  assert.equal(after.ledger.troops.tiers.dinorider[1], 360);
});

test('Speichern/Laden übersteht', () => {
  const a = cmd(first(), hunt());
  const back = sanitizeLedger(JSON.parse(JSON.stringify(a.ledger)));
  assert.deepEqual(back!.world!.hunts, a.ledger.world.hunts);
  assert.equal(back!.world!.stamina, 75);
  assert.equal(sanitizeWorld(null, T0).stamina, 120);
});

test('Marschgröße: mehr Soldaten als die Helden führen können wird abgelehnt', () => {
  const tooMany = cmd(first({ troopTiers: { slinger: { 1: 2500 }, clubman: {}, dinorider: {} }, economyInputs: structuredClone(NEUTRAL_INPUTS) }), hunt({ huntTroops: { slinger: 1001 } }));
  assert.equal(tooMany.response.ok, false);
  assert.equal(tooMany.response.code, 'march_size');
  assert.match(tooMany.response.error, /höchstens 1000/);
  // Zara (episch) führt zusätzlich 1.000
  assert.equal(cmd(first({ troopTiers: { slinger: { 1: 2500 }, clubman: {}, dinorider: {} }, economyInputs: structuredClone(NEUTRAL_INPUTS) }), hunt({ huntTroops: { slinger: 2000 }, itemIds: ['zara'] })).response.ok, true);
});
