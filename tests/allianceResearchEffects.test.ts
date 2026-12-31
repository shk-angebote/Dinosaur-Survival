/** Jede Allianz-Forschung und jeder Level-Bonus tut, was der Text verspricht: Feuerholz, Betten, Kampfkraft, Vulkan, Verteidigung. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';
import { previewSquad, squadBonusPct } from '../src/game/rallyView.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { startDelve } from '../src/server/economyCaves.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { evaluateHuntSquad, garrisonContribution } from '../src/server/economyCombat.ts';
import { prepareSquad } from '../src/server/economyGather.ts';
import { NEUTRAL_INPUTS, projectEconomy } from '../src/server/economyShadow.ts';
import { evaluateVolcanoSquad } from '../src/server/economyVolcano.ts';
import { tickPvp, type PvpContext } from '../src/server/pvpAttacks.ts';
import { powerOf, pvpForce } from '../src/server/pvpCombat.ts';
import { evaluateRallySquad } from '../src/server/rallyTroops.ts';
import { startStructureAttack, structureArrives, type StructureContext } from '../src/server/structureAttacks.ts';
import { ALLIANCE_SKILLS, computeAllianceTerritoryStats } from '../src/shared/allianceConfig.ts';
import { NO_ALLIANCE_BONUS, allianceEconomyBonusFor, sanitizeAllianceBonus } from '../src/shared/allianceEconomy.ts';
import { allianceLevelBonuses, computeAllianceStatsWithLevel } from '../src/shared/allianceLevel.ts';
import { BUILDING_RULES } from '../src/shared/buildingRules.ts';
import { calculateEconomyRates } from '../src/shared/economySim.ts';
import * as HealRules from '../src/shared/healRules.ts';
import { setLanguage, t } from '../src/shared/i18n.ts';
import { NO_COMPANION } from './fixtures/gameRuntime.ts';
import type { MailEntry } from '../src/shared/mailboxStore.ts';
import { playerPower } from '../src/shared/powerRules.ts';
import { computeRallyTroopPower } from '../src/shared/rallyEngine.ts';
import { averageUnitPower } from '../src/shared/rallyPower.ts';
import { garrisonPowerOf } from '../src/shared/volcanoGarrison.ts';
import { caveTarget, nestTarget, volcanoTarget } from '../src/shared/volcanoRallyTarget.ts';

const { calcHealing, calcInfirmaryCapacity } = HealRules;
const T0 = Date.UTC(2027, 0, 10, 12);
const NONE = { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } };
const TROOPS = { slinger: 100, clubman: 100, dinorider: 100 };
const RALLY = { slinger: 100, clubber: 100, rider: 100 };
const BASE = 100 * 14 + 100 * 16 + 100 * 42;
const LANGS = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];
const sk = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, level]) => [k, { level, xp: 0 }]));
const bonus = (over: object = {}) => ({ ...NO_ALLIANCE_BONUS, ...over });
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { assert.ok(r.ok, JSON.stringify(r)); return r as Extract<T, { ok: true }>; };
const spot = (id: string) => ({ id, name: id, x: 1, y: 1, garrisonPower: 5000 });
const BOSS: any = { ...volcanoTarget(5000), type: 'dino_boss', targetId: 'boss_obsidian_stego_1', icon: 'stegosaurus' };

function ledger(alliance?: object, troops = 400): any {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 90_000, wood: 90_000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 8, workers: 0 }, infirmary: { level: 3, workers: 0 }, warehouse: { level: 1, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, inventory: {}, vipPoints: 0, heroes: {},
    troopTiers: { slinger: { 1: troops }, clubman: { 1: troops }, dinorider: { 1: troops } },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
  }, [], 'x', T0, { authoritative: true, allianceBonus: alliance as any });
  assert.ok(r.ok);
  return r.ledger;
}

test('Voll ausgebaute Allianz: jede Forschung kommt beim Spieler an, die Wirtschaft bleibt bei höchstens 25 %', () => {
  const all = Object.fromEntries(ALLIANCE_SKILLS.map((s) => [s.id, { level: s.maxLevel, xp: 0 }]));
  const max = { woodStonePct: 25, meatFurPct: 25, trainingPct: 25, healingPct: 25, firewoodPct: 30, bedsPct: 50, powerPct: 20, volcanoPct: 30 };
  assert.deepEqual(allianceEconomyBonusFor({ skills: all, ep: 10_000_000 }), max);
  assert.deepEqual(sanitizeAllianceBonus(Object.fromEntries(Object.keys(max).map((k) => [k, 9999]))), max, 'mehr als voll ausgebaut geht nicht');
  const one = allianceEconomyBonusFor({ skills: sk({ territory_beacon: 1, territory_barracks: 2, territory_infirmary: 1, territory_volcano: 2 }), ep: 0 });
  assert.deepEqual(one, bonus({ trainingPct: 12, healingPct: 10, firewoodPct: 10, bedsPct: 10, powerPct: 8, volcanoPct: 20 }));
});

test('Signalfeuer: weniger Feuerholz bei Ruhe und im Sturm, auch auf dem Server', () => {
  const buildings = { hunter: { level: 1, workers: 0 }, lumber: { level: 1, workers: 0 }, quarry: { level: 1, workers: 0 }, bonfire: { level: 5, workers: 1 }, hut: { level: 2, workers: 0 } };
  const burn = (phase: string, alliance?: object) => calculateEconomyRates({
    state: { resources: { meat: 100, wood: 100, stone: 50, fur: 20 }, ember: 80, morale: 100, pop: { total: 5 }, weather: { phase, type: 'ash' }, buildings },
    buildingsConfig: BUILDING_RULES, hasTech: () => false, isOverheatMode: () => false,
    getHeroBonuses: () => ({ meat: 0, fur: 0, wood: 0, stone: 0, fireSave: 0 }),
    getActiveVolcanoAllianceBuffs: () => ({ active: false, resourceProdPct: 0 }), getVipBonuses: () => ({}), isOwnTribeVolcanoRuler: () => false,
    getAllianceBonuses: () => alliance as any,
  }).woodBurn;
  for (const phase of ['calm', 'storm']) {
    assert.ok(Math.abs(burn(phase, { firewoodPct: 30 }) - burn(phase, {}) * 0.7) < 1e-9, phase);
  }
  assert.equal(burn('calm', undefined), burn('calm', { firewoodPct: 0 }));

  const s: any = { resources: { meat: 5000, wood: 5000, stone: 50, fur: 20 }, ember: 80, morale: 100, pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings };
  for (const minutes of [1, 120]) {
    const wood = (alliance: object) => projectEconomy(structuredClone(s), { ...NEUTRAL_INPUTS, alliance: alliance as any }, 'u', T0, T0 + minutes * 60_000).state.resources.wood;
    assert.ok(wood(bonus({ firewoodPct: 30 })) > wood(bonus()), `${minutes} Minuten`);
  }
});

test('Feldlazarett: mehr Betten im Krankenzelt, Browser und Server rechnen damit', () => {
  assert.equal(calcInfirmaryCapacity(3), 1154);
  assert.equal(calcInfirmaryCapacity(3, [], 10), 1269);
  assert.equal(calcInfirmaryCapacity(3, [], 50), 1731);
  assert.equal(calcInfirmaryCapacity(3, [], 9999), 1731, 'höchstens 50 %');
  assert.equal(calcInfirmaryCapacity(3, [], undefined), 1154);
  assert.equal(calcInfirmaryCapacity(0, [], 50), 0, 'ohne Krankenzelt keine Betten');
  assert.ok(calcHealing(1000, 3, 0, [], 0, 50).durationSec < calcHealing(1000, 3, 0, [], 0).durationSec, 'das Zelt ist nicht so voll');

  const heal = (allianceBonus: object) => {
    const l = ledger();
    l.troops.away.slinger = { 1: 300 };
    const r: any = executeEconomyCommand(l, 'u', { type: 'troop_heal_start', injured: { slinger: 300 } } as any, { allianceBonus } as any, T0 + 1000);
    assert.equal(r.response.ok, true, JSON.stringify(r.response));
    return (r.ledger.troops.heal.endsAt - T0 - 1000) / 1000;
  };
  assert.equal(heal(bonus({ bedsPct: 50 })), calcHealing(300, 3, 0, [], 0, 50).durationSec);
  assert.equal(heal(bonus()), calcHealing(300, 3, 0, []).durationSec);
});

/** Kraft desselben Trupps in jedem Kampf, den der Server rechnet; `volcano`: dort zählt der Kriegsrat. */
const FIGHTS: [string, boolean, (l: any) => number][] = [
  ['Jagd', false, (l) => ok(evaluateHuntSquad(l, [], TROOPS, null)).power.total],
  ['Sammelstelle', false, (l) => ok(prepareSquad(l, { troops: TROOPS }, T0)).squad.squadPower],
  ['Siedlung', false, (l) => powerOf(pvpForce(l, TROOPS, []))],
  ['Besatzung einer Höhle', false, (l) => garrisonPowerOf([garrisonContribution(l, { uid: 'x', name: 'x', heroIds: [], heroNames: [], troops: TROOPS }, 0)], null, null)],
  ['Besatzung am Vulkan', true, (l) => garrisonPowerOf([garrisonContribution(l, { uid: 'x', name: 'x', heroIds: [], heroNames: [], troops: TROOPS }, 0, true)], null, null)],
  ['Angriff auf Vulkan oder Nest', true, (l) => ok(evaluateVolcanoSquad(l, [], TROOPS, NONE, false)).power],
  ['Rallye auf den Vulkan', true, (l) => ok(evaluateRallySquad(l, RALLY, NONE, volcanoTarget(5000))).power],
  ['Rallye auf ein Dinonest', true, (l) => ok(evaluateRallySquad(l, RALLY, NONE, nestTarget(spot('nest_nw')))).power],
  ['Rallye auf eine Höhle', false, (l) => ok(evaluateRallySquad(l, RALLY, NONE, caveTarget(spot('cave_west')))).power],
];

test('Drillplatz: 4 % mehr Kampfkraft je Stufe in jedem Kampf', () => {
  for (const [name, , power] of FIGHTS) {
    assert.equal(Math.round(power(ledger())), BASE, name);
    assert.equal(Math.round(power(ledger(bonus({ powerPct: 20 })))), BASE * 1.2, name);
  }
  const l = ledger(bonus({ powerPct: 20 }));
  assert.equal(ok(evaluateRallySquad(l, RALLY, NONE, BOSS)).power, computeRallyTroopPower(RALLY, { unitPower: averageUnitPower(l.troops.tiers, []), bonusPct: 20, target: BOSS }), 'Boss-Rallye');
  const reached = (l: any) => ok(startDelve(l, { ok: true, caveId: 'cave_west', fight: 1, easy: false }, { marchId: 'm', depth: 10, troops: { slinger: 0, clubman: 0, dinorider: 300 } }, T0, () => 0.5)).job.reached;
  assert.ok(reached(ledger(bonus({ powerPct: 20 }), 40_000)) >= reached(ledger(undefined, 40_000)), 'Kammern');
});

test('Kriegsrat: zählt an Zitadelle und Dinonestern, sonst nirgends', () => {
  for (const [name, volcano, power] of FIGHTS) {
    assert.equal(Math.round(power(ledger(bonus({ volcanoPct: 30 })))), volcano ? BASE * 1.3 : BASE, name);
    assert.equal(Math.round(power(ledger(bonus({ powerPct: 20, volcanoPct: 30 })))), volcano ? BASE * 1.5 : BASE * 1.2, `${name}, beide Forschungen`);
  }
  assert.equal(ok(evaluateRallySquad(ledger(bonus({ volcanoPct: 30 })), RALLY, NONE, BOSS)).power, ok(evaluateRallySquad(ledger(), RALLY, NONE, BOSS)).power);
});

test('Ein Buch aus der Zeit vor den neuen Boni rechnet ohne sie weiter', () => {
  const l = ledger();
  l.inputs.alliance = { woodStonePct: 5, meatFurPct: 5, trainingPct: 5, healingPct: 5 };
  for (const [name, , power] of FIGHTS) assert.equal(Math.round(power(l)), BASE, name);
  delete l.inputs.alliance;
  for (const [name, , power] of FIGHTS) assert.equal(Math.round(power(l)), BASE, name);
  assert.equal(playerPower(l).troops, playerPower(ledger()).troops);
});

test('Die angezeigte Gesamt-KK enthält den Drillplatz, aber nicht den Kriegsrat', () => {
  const troops = (l: any) => playerPower(l).troops;
  assert.equal(troops(ledger(bonus({ powerPct: 20, volcanoPct: 30 }))), Math.round(troops(ledger()) * 1.2));
});

// ------------------------------------------------------------ Browser

const RUNTIME = readFileSync(new URL('../src/game/gameRuntime.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
/** Eine Funktion aus gameRuntime.js, bis zur schließenden Klammer in gleicher Einrückung. */
function fn(name: string): string {
  const start = RUNTIME.search(new RegExp(`^ +function ${name}\\(`, 'm'));
  assert.ok(start >= 0, name);
  const indent = RUNTIME.slice(start).match(/^ +/)![0];
  return RUNTIME.slice(start, RUNTIME.indexOf(`\n${indent}}\n`, start) + indent.length + 3);
}

test('Browser: Vorschau mit Drillplatz und Kriegsrat zeigt dieselbe Zahl wie der Server', () => {
  const alliance = { skills: sk({ territory_barracks: 5, territory_volcano: 3, territory_infirmary: 5 }), ep: 0 };
  const l = ledger(allianceEconomyBonusFor(alliance));
  const env: Record<string, unknown> = {
    ...NO_COMPANION, getAuraPct: () => 0, allianceEconomyBonusFor, HealRules, getTotalInjuredTroops: () => 1500, calcGatherSquadPower: (BrowserModule as any).calcGatherSquadPower, calcInfirmaryCapacity,
    getMyAllianceLive: () => alliance, getVipBonuses: () => ({ troopPowerPct: 0 }), isOwnFireLordSkinActive: () => false, isOwnTribeVolcanoRuler: () => true,
    FIRE_LORD_SKIN_LETHALITY_PCT: 1.5, HEROES_LIST: [], getHeroPower: () => 0,
    state: { heroes: {}, troopTiers: l.troops.tiers, completedTechs: [], buildings: { infirmary: { level: 3 } } },
  };
  const code = ['getAllianceEconomyBonus', 'troopBonusParts', 'getTroopBonusPct', 'getVolcanoBonusPct', 'computeGatherSquadPower', 'getInfirmaryCapacity', 'getHealingCostAndDuration'].map(fn).join('\n');
  const game = new Function(...Object.keys(env), `${code}\nreturn { getTroopBonusPct, getVolcanoBonusPct, computeGatherSquadPower, getInfirmaryCapacity, getHealingCostAndDuration };`)(...Object.values(env));
  assert.equal(game.getTroopBonusPct(), 20);
  assert.equal(game.getVolcanoBonusPct(), 50);
  assert.equal(game.computeGatherSquadPower([], TROOPS).total, BASE * 1.2);
  assert.equal(game.computeGatherSquadPower([], TROOPS, 0, true).total, ok(evaluateVolcanoSquad(l, [], TROOPS, NONE, true)).power);
  assert.equal(game.getInfirmaryCapacity(), calcInfirmaryCapacity(3, [], 50));
  assert.equal(game.getHealingCostAndDuration().durationSec, calcHealing(1500, 3, 0, [], 25, 50).durationSec);
  assert.match(RUNTIME, /vipPowerPct: getTroopBonusPct\(\),\n +volcanoPowerPct: getVolcanoBonusPct\(\),/);

  const snap: any = { unitPower: averageUnitPower(l.troops.tiers, []), vipPowerPct: game.getTroopBonusPct(), volcanoPowerPct: game.getVolcanoBonusPct(), heroes: [], heroState: {}, completedTechs: [], troopTiers: l.troops.tiers };
  for (const target of [volcanoTarget(5000), nestTarget(spot('nest_nw')), caveTarget(spot('cave_west')), BOSS]) {
    const server = ok(evaluateRallySquad(l, RALLY, NONE, target));
    const shown = previewSquad(target, RALLY, [], snap);
    assert.deepEqual([shown.power, shown.vipPct, squadBonusPct(target, snap)], [server.power, server.vipPct, server.vipPct], target.targetId);
  }
});

test('Rallye-Fenster und Rallye-Liste zeigen den Bonus des Ziels', () => {
  const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  assert.match(src('components/RallyTroopModal.tsx'), /bonusPct: squadBonusPct\(target, troopSnapshot\)/);
  const hook = src('hooks/useAllianceRallies.ts');
  assert.match(hook, /bonusPct: squadBonusPct\(params\.target, snap\)/);
  assert.match(hook, /bonusPct: squadBonusPct\(params\.rally\.target, snap\)/);
  const tab = src('components/alliance/AllianceSkillTreeTab.tsx');
  assert.match(tab, /bonusBeds'\)\}<\/span>\s*<strong className="mono">\+\{territoryStats\.infirmaryBedsBonusPct\} %/);
  assert.match(tab, /bonusPower'\)\}<\/span>\s*<strong className="mono">\+\{territoryStats\.troopPowerBonusPct\} %/);
});

test('Server: Einzelangriff, Nachschub und Rallye am Vulkan und an den Nestern rechnen mit dem Kriegsrat, Höhlen nicht', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const calls = [...server.matchAll(/garrisonContribution\(([\s\S]*?)\);/g)].map((m) => m[1].trim());
  assert.equal(calls.length, 2);
  for (const call of calls) assert.match(call, /,\s*true$/);
  assert.doesNotMatch(readFileSync(new URL('../src/server/caveAttacks.ts', import.meta.url), 'utf8'), /garrisonContribution\([^;]*?,\s*true\s*\)/);
});

// ------------------------------------------------------------ Basalt-Zitadelle

test('Basalt-Zitadelle: die Besatzung eines Allianz-Bauwerks verteidigt um 15 % je Stufe stärker', () => {
  const siege = (defensePct?: number) => {
    const ledgers = new Map<string, any>([['a', ledger()], ['b', ledger()]]);
    const mails: [string, MailEntry][] = [];
    const owner: any = { garrison: [{ uid: 'b', name: 'b', troops: { slinger: 90, clubman: 90, dinorider: 90 }, heroIds: [], arriveAt: T0 - 1000, sentAt: T0 - 2000 }], garrisonCapacity: null };
    const sc: StructureContext = {
      allianceOfPlayer: (uid) => (uid === 'a' ? { allianceId: 'A', totems: [{ tileX: 100, tileY: 100 }] } : { allianceId: 'B', totems: [{ tileX: 125, tileY: 100 }] }),
      find: () => ({ allianceId: 'B', allianceName: 'Bären', kind: 'totem', totemId: 't1', tileX: 125, tileY: 100, owner, ...(defensePct === undefined ? {} : { defensePct }) }),
      save: () => {}, destroy: () => {}, announce: () => {},
    };
    const ctx: PvpContext = {
      attacks: new Map(), ledger: (uid) => ledgers.get(uid), putLedger: (uid, l) => void ledgers.set(uid, l),
      settlement: () => ({ tileX: 10, tileY: 10, tribeName: 'x' }) as any, sameAlliance: () => false, reserved: () => NONE, travelSec: () => 60,
      mail: (uid, mail) => void mails.push([uid, mail]), rand: () => 0.5, structureArrive: (a) => structureArrives(ctx, sc, a),
    };
    ok(startStructureAttack(ctx, sc, { attackerUid: 'a', allianceId: 'B', ref: { kind: 'totem', totemId: 't1' }, heroIds: [], troops: TROOPS }, T0));
    tickPvp(ctx, T0 + 61_000);
    const report = mails.find(([uid]) => uid === 'a')![1];
    return { won: report.outcome === 'victory', defender: Number(report.body.match(/gegen ([\d.]+)\)/)![1].replaceAll('.', '')) };
  };
  assert.deepEqual(siege(), { won: true, defender: BASE * 0.9 });
  assert.deepEqual(siege(0), { won: true, defender: BASE * 0.9 });
  assert.deepEqual(siege(45), { won: false, defender: Math.round(BASE * 0.9 * 1.45) });
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(server, /const base = \{ allianceId, allianceName: al\.name, defensePct: computeAllianceStatsWithLevel\(al\.skills, al\.ep\)\.defenseBonusPct \};/);
});

// ------------------------------------------------------------ Level und Texte

test('Allianz-Level: statt „Felder Gebiet“ gibt jede Stufe 1 % Verteidigung für die Bauwerke', () => {
  assert.deepEqual(allianceLevelBonuses(1), { memberSlots: 0, warehouseCapacityPct: 0, extraTotems: 0, defensePct: 0, memberBonusPct: 0 });
  assert.equal(allianceLevelBonuses(10).defensePct, 9);
  const skills = sk({ territory_fortress: 3 });
  assert.equal(computeAllianceTerritoryStats(skills).defenseBonusPct, 45);
  assert.equal(computeAllianceStatsWithLevel(skills, 10_000_000).defenseBonusPct, 54);
  const files = ['AllianceDashboard.tsx', 'alliance/AllianceMembersTab.tsx', 'alliance/AllianceLevelCard.tsx'].map((f) => readFileSync(new URL(`../src/components/${f}`, import.meta.url), 'utf8'));
  for (const text of files) assert.doesNotMatch(text, /territoryRadius/, 'der Radius war nie das echte Gebiet');
});

test('Jede Allianz-Forschung hat Namen, Kurztext, Beschreibung und Einheit', () => {
  for (const s of ALLIANCE_SKILLS)
    for (const text of [s.name, s.shortEffect, s.description, s.valueUnit]) assert.ok(text && !text.startsWith('ali.skill.'), `${s.id}: ${text}`);
});

test('Texte in 8 Sprachen: Verteidigung statt Felder, dazu Kampfkraft und Betten in der Übersicht', () => {
  const seen = { level: new Set<string>(), power: new Set<string>(), beds: new Set<string>() };
  for (const lang of LANGS) {
    setLanguage(lang as never);
    const line = t('ali.lvl.bDefense', { n: 3 });
    assert.match(line, /3/, lang);
    seen.level.add(line);
    seen.power.add(t('ali.tree.bonusPower'));
    seen.beds.add(t('ali.tree.bonusBeds'));
    assert.equal(t('ali.lvl.bTerritory', undefined, 'weg'), 'weg', lang);
    assert.doesNotMatch(t('ali.dash.dirMeta'), /\{radius\}/, lang);
  }
  setLanguage('de' as never);
  for (const [key, texts] of Object.entries(seen)) {
    assert.equal(texts.size, 8, key);
    assert.ok(![...texts].some((x) => x.startsWith('ali.')), key);
  }
  const text = (id: string) => `${t(`ali.skill.${id}.short`)} ${t(`ali.skill.${id}.desc`)}`;
  assert.doesNotMatch(text('territory_beacon'), /im Sturm/, 'das Signalfeuer spart immer');
  assert.match(text('territory_fortress'), /Dodonest/);
  assert.match(text('territory_volcano'), /Dinonester/);
  assert.match(text('territory_infirmary'), /Betten/);
  assert.match(text('territory_barracks'), /Kampfkraft/);
});
