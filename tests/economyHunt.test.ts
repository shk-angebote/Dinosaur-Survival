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
const hunt = (o: any = {}) => ({ type: 'hunt_start', expeditionId: 'h1', targetId: 'dino_1', speciesId: 'compsognathus', dinoLevel: 1, huntTroops: { dinorider: 450 }, itemIds: [], travelSec: 60, ...o });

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

test('Speichern/Laden übersteht', () => {
  const a = cmd(first(), hunt());
  const back = sanitizeLedger(JSON.parse(JSON.stringify(a.ledger)));
  assert.equal(back!.world!.hunts.length, 1);
  assert.equal(back!.world!.stamina, 75);
  assert.equal(sanitizeWorld(null, T0).stamina, 120);
});

test('Marschgröße: mehr Soldaten als die Helden führen können wird abgelehnt', () => {
  const tooMany = cmd(first({ troopTiers: { slinger: { 1: 900 }, clubman: {}, dinorider: {} }, economyInputs: structuredClone(NEUTRAL_INPUTS) }), hunt({ huntTroops: { slinger: 301 } }));
  assert.equal(tooMany.response.ok, false);
  assert.equal(tooMany.response.code, 'march_size');
  assert.match(tooMany.response.error, /höchstens 300/);
  // Zara (episch) führt zusätzlich 500
  assert.equal(cmd(first({ troopTiers: { slinger: { 1: 900 }, clubman: {}, dinorider: {} }, economyInputs: structuredClone(NEUTRAL_INPUTS) }), hunt({ huntTroops: { slinger: 800 }, itemIds: ['zara'] })).response.ok, true);
});
