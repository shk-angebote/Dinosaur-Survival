import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as BrowserPower from '../src/game/worldHuntAndCombat.js';
import { CHAMBER_COUNT, chamberAt } from '../src/shared/dinoCaves.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { evaluateHuntSquad, homeTroops, buildExplorationSquad } from '../src/server/economyCombat.ts';
import { gearItemPower, heroPower, huntSquadPower, bestSquadHeroIds } from '../src/shared/combatPower.ts';
import { createInitialHeroState } from '../src/shared/heroRules.ts';
import { TROOP_RULES } from '../src/shared/troopRules.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_power1';
const hero = (over: Record<string, unknown> = {}) => ({ ...createInitialHeroState(), unlocked: true, ...over });

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 10, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, vipPoints: 0,
    inventory: {},
    troopTiers: { slinger: { 1: 10 }, clubman: { 1: 5 }, dinorider: { 1: 2 } },
    heroes: { zara: { unlocked: true, level: 1, stars: 1 }, brak: { unlocked: true, level: 11, stars: 3, starTier: 2 }, rexar: { unlocked: true, level: 1, stars: 1 }, mira: { unlocked: true }, krag: { unlocked: false } },
    equipmentBag: [],
    exploration: { highestCleared: 0, idleSince: T0, battles: 0, wins: 0 },
    ...over,
  };
}
function first(over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

test('Heldenkraft: Basis, Stufe, Sterne, Ausrüstung, Fähigkeiten (wie im Browser)', () => {
  // epic 260 · Stufe 1 · 1 Stern = 260
  assert.equal(heroPower('zara', hero(), {}), 260);
  // Stufe 11: ×(1+10*0.14)=2.4 ; 3 Sterne + 2/5 = 3.4 → ×(1+2.4*0.35)=1.84 ; 260*2.4*1.84 = 1148.16
  assert.equal(heroPower('brak', hero({ level: 11, stars: 3, starTier: 2 }), {}), 1148);
  // gesperrt oder unbekannt = 0
  assert.equal(heroPower('zara', { ...hero(), unlocked: false }, {}), 0);
  assert.equal(heroPower('nix', hero(), {}), 0);
  // Ausrüstung: gold (1300) Stufe 1 = 1300; Stufe 11 = round(1300*2.2) = 2860
  assert.equal(gearItemPower({ id: 'g', slot: 'waffe', role: 'ranged', rarity: 'gold', name: '', level: 11 }), 2860);
  assert.equal(heroPower('zara', hero({ equipped: { waffe: 'g', ruestung: null, helm: null, amulett: null } }), { g: { id: 'g', slot: 'waffe', role: 'ranged', rarity: 'grey', name: '' } }), 360);
  // Fähigkeiten: jede Stufe über dem Start (12 statt 6 = 6 Extra-Stufen) gibt 120
  assert.equal(heroPower('zara', hero({ skills: { pvp: [2, 2, 2], pve: [2, 2, 2] } }), {}), 260 + 6 * 120);
  assert.equal(heroPower('zara', hero({ skills: { pvp: [3, 3, 3], pve: [3, 3, 3] } }), {}), 260 + 12 * 120);
});

test('Jagdtrupp: Truppen mal Basiskraft, PvE-Bonus, Gegen-Rolle, VIP', () => {
  const heroes = { zara: hero(), rexar: hero() };
  const p = huntSquadPower([], { slinger: 10, clubman: 5, dinorider: 2 }, null, heroes as any, {}, 0);
  assert.equal(p.total, 10 * 14 + 5 * 16 + 2 * 42);
  const withCounter = huntSquadPower(['zara'], {}, { id: 'x', counterRole: 'Fernkampf' }, heroes as any, {}, 0);
  assert.equal(withCounter.total, Math.round(260 * 1.04));
  assert.equal(huntSquadPower(['zara'], {}, null, heroes as any, {}, 10).total, Math.round(260 * 1.1));
  const pve = hero({ skills: { pvp: [1, 1, 1], pve: [3, 1, 1] } });
  assert.equal(huntSquadPower(['zara'], {}, null, { zara: pve } as any, {}, 0).pveBonusPct, 4);
});

test('Dino-Höhlen: Die Vorschau im Browser rechnet für jede Kammer dieselbe Kampfkraft wie der Server', () => {
  const game = readFileSync(new URL('../src/game/gameRuntime.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  /** Ein Stück aus gameRuntime.js, so wie es im Spiel steht: von `start` am Zeilenanfang bis einschließlich `end`. */
  const cut = (start: string, end: string) => {
    const from = game.indexOf(`\n        ${start}`);
    assert.ok(from >= 0, start);
    return game.slice(from, game.indexOf(end, from + 1) + end.length);
  };
  const line = (start: string) => cut(start, ';\n');
  const block = (start: string) => cut(start, start.endsWith('[') ? '\n        ];\n' : '\n        };\n');
  const fn = (name: string) => cut(`function ${name}(`, '\n        }\n');
  const code = [
    line('const HERO_STAR_PARTS = '), line('const GEAR_MAX_LEVEL = '), block('const RARITY_META = {'), block('const HEROES_LIST = ['),
    block('const GEAR_SLOTS = ['), block('const GEAR_RARITIES = ['), line('const GEAR_RARITY_MAP = '),
    block('const TROOP_DEFS = {'), 'for (const k of Object.keys(TROOP_DEFS)) Object.assign(TROOP_DEFS[k], TROOP_RULES[k]);',
    ...['getHeroStarTier', 'getHeroEffectiveStars', 'getGearItemLevel', 'computeGearDetailedStats', 'syncGearItemComputedStats', 'getHeroGearPower',
      'getHeroSkillTotalLevels', 'getHeroSkillPower', 'getHeroPower', 'computeHuntSquadPower'].map(fn),
  ].join('\n');
  const build = new Function('state', 'calcHuntSquadPower', 'TROOP_RULES', 't', 'getTroopBonusPct', `${code}; return computeHuntSquadPower;`);

  const gear = {
    g1: { id: 'g1', slot: 'waffe', role: 'tank', rarity: 'gold', name: '', level: 11 },
    g2: { id: 'g2', slot: 'helm', role: 'ranged', rarity: 'blue', name: '', level: 4 },
  } as const;
  const heroes: any = {
    rexar: hero({ level: 23, stars: 3, starTier: 2, skills: { pvp: [2, 1, 1], pve: [4, 3, 1] }, equipped: { waffe: 'g1', ruestung: null, helm: null, amulett: null } }),
    zara: hero({ level: 7, stars: 2, equipped: { waffe: null, ruestung: null, helm: 'g2', amulett: null } }),
    krag: hero({ level: 3, skills: { pvp: [1, 1, 1], pve: [2, 1, 1] } }),
  };
  const inBrowser = structuredClone(heroes);
  for (const h of Object.values<any>(inBrowser)) for (const slot of Object.keys(h.equipped ?? {})) h.equipped[slot] = h.equipped[slot] ? { ...(gear as any)[h.equipped[slot]] } : null;
  const completed = ['war_slinger_1', 'war_slinger_2', 'war_rider_1', 'war_heroes_1'];
  const power = build({ heroes: inBrowser, completedTechs: completed }, (BrowserPower as any).calcHuntSquadPower, TROOP_RULES, String, () => 6);
  const troops = { slinger: 1234, clubman: 567, dinorider: 89 };
  const totals = new Set<number>();
  for (let n = 1; n <= CHAMBER_COUNT; n++) {
    const { species } = chamberAt(n);
    for (const heroIds of [['rexar', 'zara', 'krag'], ['rexar'], ['zara'], []]) {
      const server = huntSquadPower(heroIds, troops, species, heroes, gear as any, 6, completed);
      assert.deepEqual(power(heroIds, troops, species), server, `Kammer ${n}, ${heroIds}`);
      totals.add(server.total);
    }
  }
  assert.ok(totals.size > 4, 'Die Helden-Art zählt gegen manche Bewohner mehr');
});

test('Beste Helden: nach Kraft, höchstens 3, jede Rolle einmal', () => {
  const heroes: any = { zara: hero(), brak: hero({ level: 11 }), mira: hero(), rexar: hero(), krag: hero() };
  const ids = bestSquadHeroIds(heroes, {});
  assert.equal(ids.length, 3);
  assert.equal(ids[0], 'brak'); // stärkster
  assert.ok(ids.includes('zara') || ids.includes('mira'));
});

test('Server-Prüfung: unzulässige Truppen/Helden werden abgelehnt', () => {
  const l = first();
  const sp = { id: 'compys', counterRole: 'Fernkampf' };
  assert.deepEqual(homeTroops(l), { slinger: 10, clubman: 5, dinorider: 2 });
  assert.equal((evaluateHuntSquad(l, ['zara'], { slinger: 10 }, sp) as any).ok, true);
  assert.equal((evaluateHuntSquad(l, [], { slinger: 11 }, sp) as any).code, 'invalid_troops');
  assert.equal((evaluateHuntSquad(l, [], { clubman: -1 }, sp) as any).code, 'invalid_troops');
  assert.equal((evaluateHuntSquad(l, ['krag'], {}, sp) as any).code, 'invalid_heroes', 'gesperrt');
  assert.equal((evaluateHuntSquad(l, ['zara', 'zara'], {}, sp) as any).code, 'invalid_heroes', 'doppelt');
  assert.equal((evaluateHuntSquad(l, ['rexar', 'zara', 'brak', 'mira'], {}, sp) as any).code, 'invalid_heroes', 'mehr als 3');
  assert.equal((evaluateHuntSquad(l, ['zara', 'mira'], {}, sp) as any).code, 'invalid_heroes', 'Rolle doppelt (beide Fernkampf)');
  assert.equal((evaluateHuntSquad(l, ['nix'], {}, sp) as any).code, 'invalid_heroes');
});

test('Server-Kraft ignoriert Angaben der Anfrage: Erkundung rechnet aus dem Buch', () => {
  const l = first({ troopTiers: { slinger: {}, clubman: {}, dinorider: {} }, heroes: { zara: { unlocked: false } } });
  assert.equal(buildExplorationSquad(l, null)!.power.total, 0);
  const r: any = executeEconomyCommand(l, UID, { type: 'exploration_fight', squadPower: 999999999, heroes: [{ id: 'zara' }] } as any, {}, T0 + 1000);
  assert.equal(r.response.code, 'no_squad', 'erfundene Kraft hilft ohne Trupp nicht');
});

test('Erkundung mit echtem Trupp: Kraft stammt aus dem Buch', () => {
  const l = first({ troopTiers: { slinger: { 1: 5000 }, clubman: {}, dinorider: {} }, heroes: {} });
  const squad = buildExplorationSquad(l, null)!;
  assert.equal(squad.troops.slinger, 5000);
  assert.equal(squad.power.total, 5000 * 14);
  let wins = 0;
  for (let i = 0; i < 20; i++) {
    const r: any = executeEconomyCommand(structuredClone(l), UID, { type: 'exploration_fight', squadPower: 1, heroes: [] } as any, {}, T0 + 1000);
    assert.ok(r.response.ok, JSON.stringify(r.response));
    if (r.response.explorationResult?.victory) wins++;
  }
  assert.equal(wins, 20, 'Der starke Trupp aus dem Buch (nicht die erfundene Kraft 1) bestimmt das Ergebnis');
});
