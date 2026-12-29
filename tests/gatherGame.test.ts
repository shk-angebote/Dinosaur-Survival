/** Sammeln im Spiel: Losschicken, Zurückrufen und Heimkehr. Die Funktionen aus src/game/gameRuntime.js sprechen hier mit dem echten Server-Buch. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { resolveNodeArrivals } from '../src/server/nodeArrivals.ts';
import { sanitizeNodeWorld } from '../src/server/nodeWorld.ts';
import { companionBonus, sanitizeCompanions } from '../src/shared/companionRules.ts';
import type { EconomyLedgerDTO, GatherJobDTO } from '../src/shared/apiTypes.ts';
import { isFireChunkId } from '../src/shared/fireRain.ts';
import { gatherYieldBonus } from '../src/shared/gatherRules.ts';
import { setLanguage } from '../src/shared/i18n.ts';
import { nodeNameDe } from '../src/shared/worldNodes.ts';
import * as BattleModule from '../src/game/worldHuntAndCombat.js';
import { fn, line, source } from './fixtures/gameRuntime.ts';

const Battle = BattleModule as any;

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_gather1';
const SEC = 1000;
const TRAVEL = 60 * SEC;
const NODE = 'stone_se';
const RIVAL = 'guest_rival1';

const FUNCTIONS = [
  'launchWorldGatherManaged', 'recallWorldMarch', 'turnMarchAround', 'recallServerGather', 'syncServerGatherMarch', 'collectServerGather', 'mirrorWorld', 'processWorldMapTick',
  'handleServerGatherContest', 'ensureCombatStats', 'ensureTroopTiers', 'applyServerCasualties',
];
const CODE = `
  let buildCommandBusy = false;
  let recallingHuntId = null;
  ${line('let gatherCollectBusy = ')}
  ${FUNCTIONS.map(fn).join('')}
  return { ${FUNCTIONS.join(', ')} };`;

/** Ein Spieler mit 60 Schleuderern, Dorf bei [600, 600], und eine Steinstelle mit 340 Vorrat. */
function play() {
  const clock = { now: T0 };
  const nodes = sanitizeNodeWorld(undefined);
  const sent: string[] = [];
  const ended: string[] = [];
  const waiting: (() => void)[] = [];
  const net = { slow: false, lost: false };
  const state: any = {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, inventory: {}, vipPoints: 0, heroes: {},
    troops: { slinger: 60, clubman: 0, dinorider: 0 }, troopTiers: { slinger: { 1: 60 }, clubman: {}, dinorider: {} },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0, worldMarches: [],
  };
  let ledger: EconomyLedgerDTO | undefined;
  let rival: EconomyLedgerDTO | undefined;
  const mailbox = { fetched: 0 };
  const settle = () => resolveNodeArrivals(nodes, clock.now, [], () => 0.5, {
    get: (uid) => (uid === RIVAL ? rival : ledger),
    put: (uid, next) => { if (uid === RIVAL) rival = next; else ledger = next; },
  });
  const sync = () => {
    const r: any = reconcileEconomy(ledger, structuredClone(state), [], UID, clock.now, { authoritative: true });
    assert.ok(r.ok);
    ledger = r.ledger;
    game.applyServerCasualties(r.response.casualties);
    settle();
    game.mirrorWorld({ world: structuredClone(ledger!.world) });
  };
  const nothing = () => {};
  const info = { id: NODE, name: 'Steinbruch', resource: 'stone', level: 1, capacity: 340 };
  const env: Record<string, unknown> = {
    state, gameNow: () => clock.now, isServerManaged: () => true, isFireChunkId,
    // Der Server entscheidet sofort; bei langsamer Leitung kommt nur die Antwort später an
    runServerCommand: (command: any, onResponse: (resp: any) => void) => new Promise((resolve) => {
      sent.push(command.type);
      settle();
      const r = executeEconomyCommand(ledger!, UID, command.type === 'gather_start' ? { ...command, travelSec: TRAVEL / SEC } : command, {}, clock.now, sanitizeDinoWorld(undefined, T0), nodes);
      ledger = r.ledger;
      const reply: any = net.lost ? { ok: false, backendUnavailable: true } : structuredClone(r.response);
      const answer = () => { onResponse?.(reply); resolve(reply); };
      if (net.slow) waiting.push(answer);
      else answer();
    }),
    window: { DinoMultiplayer: { broadcastMarch: nothing, completeMarch: (id: string) => void ended.push(id), syncMailbox: () => void mailbox.fetched++ } },
    requestServerSyncSoon: () => sync(), applyServerEconomy: (resp: any) => game.mirrorWorld(resp), syncDelveMarches: (marches: unknown) => marches,
    addInventoryItem: (id: string, n: number, reason: unknown) => {
      assert.equal(reason, false, 'gebucht hat schon der Server');
      state.inventory[id] = (state.inventory[id] ?? 0) + n;
    },
    getNodePos: (id: string) => ({ xPct: nodes[id].xPct, yPct: nodes[id].yPct, wx: nodes[id].xPct * 12, wy: nodes[id].yPct * 12 }),
    getWorldNodeInfo: () => info, getWorldNodeState: () => nodes[NODE], getHomePos: () => ({ xPct: 50, yPct: 50, wx: 600, wy: 600 }),
    relocateWorldNode: () => assert.fail('das macht der Server'), creditResources: () => assert.fail('das macht der Server'),
    // Verluste und Bericht kommen vom Server
    applyPvpCasualtiesToMarch: () => assert.fail('das macht der Server'), addPvpCombatReportToMailbox: () => assert.fail('das macht der Server'),
    TROOP_DEFS: { slinger: {}, clubman: {}, dinorider: {} }, getInfirmaryFreeBeds: () => 0, getMaxUnlockedTroopTier: () => 1, fmtNum: String, fmtInt: String, pumpHuntCollects: nothing,
    saveState: nothing, renderAll: nothing, closeSheet: nothing, showToast: nothing, showFogNotice: nothing, SoundFX: { play: nothing },
    describeCommandError: () => '', fireLootList: () => [], getInventoryItemDisplayName: String, pendingNotices: [],
    RESOURCE_LABELS: {}, WORLD_NODES: [], WORLD_DINOS: [], WORLD_GRID_COLS: 1200, WORLD_GRID_ROWS: 1200,
  };
  const game: any = new Function(...Object.keys(env), CODE)(...Object.values(env));
  const settled = () => new Promise((done) => setImmediate(done));
  sync();
  return {
    state, sent, ended, net, clock, sync, node: nodes[NODE], mailbox,
    /** Ein anderer Spieler schickt Schleuderer, die in 20 Sekunden an derselben Stelle ankommen. */
    attack: (slinger: number) => {
      const own = { ...structuredClone(state), troops: undefined, worldMarches: [], troopTiers: { slinger: { 1: slinger }, clubman: {}, dinorider: {} } };
      const r: any = reconcileEconomy(undefined, own, [], RIVAL, clock.now, { authoritative: true });
      const command = { type: 'gather_start', expeditionId: 'r1', targetId: NODE, huntTroops: { slinger }, itemIds: [], travelSec: 20, acceptShieldLoss: true };
      const started = executeEconomyCommand(r.ledger, RIVAL, command as never, {}, clock.now, sanitizeDinoWorld(undefined, T0), nodes);
      assert.ok((started.response as any).ok, JSON.stringify(started.response));
      rival = started.ledger;
    },
    march: () => state.worldMarches[0],
    job: () => ledger!.world!.gathers![0] as GatherJobDTO | undefined,
    launch: async () => {
      game.launchWorldGatherManaged(info, { xPct: nodes[NODE].xPct, yPct: nodes[NODE].yPct }, TRAVEL / SEC, 100, [], { slinger: 60, clubman: 0, dinorider: 0 }, 60, null);
      await settled();
      assert.equal(state.worldMarches.length, 1);
    },
    recall: async (nowMs: number) => { clock.now = nowMs; game.recallWorldMarch(state.worldMarches[0].id); await settled(); },
    tick: async (nowMs: number) => { clock.now = nowMs; game.processWorldMapTick(nowMs); await settled(); },
    answer: async () => { waiting.splice(0).forEach((f) => f()); await settled(); },
  };
}

test('Auf dem Hinweg zurückgerufen: Der Trupp dreht um, wo er ist, und läuft wirklich nach Hause', async () => {
  const p = play();
  await p.launch();
  await p.recall(T0 + 15 * SEC);
  const { id, phase, startedAt, phaseEndsAt, carriedAmount, returnFromWx, returnFromWy } = p.march();
  assert.deepEqual([phase, startedAt, phaseEndsAt, carriedAmount], ['marching_back', T0 + 15 * SEC, T0 + 30 * SEC, 0]);
  const quarter = (to: number) => 600 + (to * 12 - 600) / 4;
  assert.deepEqual([returnFromWx, returnFromWy], [quarter(p.node.xPct), quarter(p.node.yPct)], 'nach einem Viertel des Wegs');
  assert.deepEqual([p.ended, p.node.pending], [[id], undefined], 'für andere ist der Marsch weg');
  // Früher lief er nach einer Sekunde wieder zur Stelle
  await p.tick(T0 + 16 * SEC);
  p.sync();
  await p.tick(T0 + 30 * SEC - 1);
  assert.deepEqual([p.march().phase, p.march().phaseEndsAt, p.march().returnFromWx], ['marching_back', T0 + 30 * SEC, returnFromWx]);
  await p.tick(T0 + 30 * SEC);
  assert.deepEqual([p.state.worldMarches, p.job(), p.state.inventory], [[], undefined, {}]);
  assert.equal(p.state.resources.stone, 1000);
  assert.deepEqual(p.sent, ['gather_start', 'gather_recall', 'gather_collect']);
});

test('Beim Sammeln zurückgerufen: Er kommt von der Stelle mit dem zurück, was er schon hat', async () => {
  const p = play();
  await p.launch();
  await p.tick(T0 + TRAVEL);
  await p.tick(T0 + TRAVEL + SEC);
  assert.deepEqual([p.march().phase, p.march().targetAmount], ['gathering', 340]);
  const half = p.march().startedAt + (p.march().phaseEndsAt - p.march().startedAt) / 2;
  await p.recall(half);
  const { phase, startedAt, phaseEndsAt, carriedAmount, returnFromWx } = p.march();
  assert.deepEqual([phase, startedAt, phaseEndsAt, carriedAmount, returnFromWx], ['marching_back', half, half + TRAVEL, 170, undefined]);
  assert.deepEqual([p.node.remaining, p.node.holder], [170, undefined]);
  await p.tick(half + TRAVEL);
  assert.deepEqual([p.state.worldMarches, p.state.resources.stone], [[], 1170]);
});

test('Langsame Leitung: Ein zweiter Tipp schickt keinen zweiten Befehl, und bis zur Antwort läuft der Marsch weiter', async () => {
  const p = play();
  await p.launch();
  p.net.slow = true;
  await p.recall(T0 + 10 * SEC);
  await p.recall(T0 + 11 * SEC);
  await p.tick(T0 + 12 * SEC);
  assert.deepEqual([p.sent, p.march().phase], [['gather_start', 'gather_recall'], 'marching_out']);
  await p.answer();
  assert.deepEqual([p.march().phase, p.march().phaseEndsAt], ['marching_back', T0 + 20 * SEC]);
});

test('Antwort verloren: Beim nächsten Abgleich kehrt der Trupp auch im Browser um', async () => {
  const p = play();
  await p.launch();
  p.net.lost = true;
  await p.recall(T0 + 15 * SEC);
  assert.equal(p.march().phase, 'marching_out');
  p.clock.now = T0 + 20 * SEC;
  p.sync();
  await p.tick(T0 + 20 * SEC);
  assert.deepEqual([p.march().phase, p.march().phaseEndsAt], ['marching_back', T0 + 30 * SEC]);
  assert.equal(p.march().returnFromWx, 600 + (p.node.xPct * 12 - 600) / 4);
});

test('Nicht zurückgerufen: Der Trupp kommt an, sammelt alles und läuft von der Stelle heim', async () => {
  const p = play();
  await p.launch();
  await p.tick(T0 + TRAVEL);
  await p.tick(T0 + TRAVEL + SEC);
  const end = p.march().phaseEndsAt;
  await p.tick(end);
  assert.deepEqual([p.march().phase, p.march().carriedAmount, p.march().returnFromWx, p.march().phaseEndsAt], ['marching_back', 340, undefined, end + TRAVEL]);
  await p.tick(end + TRAVEL);
  assert.deepEqual([p.state.worldMarches, p.state.resources.stone, p.sent], [[], 1340, ['gather_start', 'gather_collect']]);
});

test('Fenster der Sammelstelle: Der angezeigte Zuschlag ist genau der, den der Server gutschreibt, auch mit Begleiter', () => {
  const companions = sanitizeCompanions({ pets: { boar: { unlocked: true, level: 30, stars: 5 } } });
  const boar = companionBonus('boar', companions.pets.boar);
  const heroes = { krag: { unlocked: true, level: 1, stars: 1, skills: { pvp: [1, 1, 1], pve: [1, 1, 1] } }, zara: { unlocked: true, level: 1, stars: 1 } };
  const tiers = { slinger: { 1: 60, 7: 40 }, clubman: {}, dinorider: {} };
  const info = { id: NODE, name: 'Steinbruch', resource: 'stone', level: 7, capacity: 340, xPct: 40, yPct: 40, workersNeeded: 3 };
  const free: any = { slinger: 60, clubman: 0, dinorider: 0 };
  const env: Record<string, unknown> = {
    state: { heroes, completedTechs: [], buildings: {} }, HEROES_LIST: [{ id: 'krag' }, { id: 'zara' }], gatherYieldBonus, computeGatherCarryCapacity: Battle.computeGatherCarryCapacity,
    getWorldNodeInfo: () => info, getWorldNodeState: () => ({ remaining: 340 }), getNodePos: () => ({ coordX: 480, coordY: 480 }), getActiveMarchForNode: () => null,
    getEnemyNodeOccupant: () => null, TROOP_TIER_MAP: {}, TROOP_TIER_DEFS: [{}], ensureTroopTiers: () => tiers, getMaxUnlockedTroopTier: () => 1,
    getAvailableTroopCount: (tk: string) => free[tk], getDeployedHeroIds: () => new Set(), getHeroPower: () => 1, getWorldMarchTravelSec: () => 60, getWorldGatherDurationSec: () => 100,
    computeGatherSquadPower: () => ({ total: 1 }), WORLD_GRID_COLS: 1200, WORLD_GRID_ROWS: 1200, currentBonus: () => boar,
  };
  const summary = new Function(...Object.keys(env), `${fn('getGatherYieldBonus')}${fn('getWorldNodeUnitAndResourceSummary')} return getWorldNodeUnitAndResourceSummary('${NODE}');`)(...Object.values(env));
  // 40 von 100 Schleuderern passen zur Stufe 7: 0,4 × 29 %, dazu 12 % von Krag und das Wildschwein
  const bonus = 0.4 * 0.29 + 0.12 + boar.gather! / 100;
  assert.deepEqual([summary.expectedYield, summary.yieldBonusPct, summary.bonusYield], [340, Math.round(bonus * 100), Math.round(340 * bonus)]);

  const nodes = sanitizeNodeWorld(undefined);
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100, pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, inventory: {}, vipPoints: 0,
    heroes, troopTiers: tiers, stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
  } as never, [], UID, T0, { authoritative: true });
  const command = { type: 'gather_start', expeditionId: 'g1', targetId: NODE, huntTroops: free, itemIds: ['krag', 'zara'], travelSec: 60, companionId: 'boar' };
  r.ledger.companions = companions;
  const started = executeEconomyCommand(r.ledger, UID, command as never, {}, T0, sanitizeDinoWorld(undefined, T0), nodes);
  resolveNodeArrivals(nodes, T0 + 60 * SEC, [], () => 0.5, { get: () => started.ledger, put: () => {} });
  assert.equal(started.ledger.world!.gathers![0].amount, summary.expectedYield + summary.bonusYield);
  // Das große Fenster mit der Truppwahl rechnet mit demselben Zuschlag, für den gewählten Trupp
  assert.match(fn('renderWorldNodeSheet'), /const yieldBonus = getGatherYieldBonus\(info, gatherDraft\.heroIds, gatherDraft\.troops\);/);
  assert.doesNotMatch(source, /tierBonusPct/, 'die alte Rechnung ohne Gutschrift ist weg');
});

test('Angegriffen an der Stelle: Verwundete, Trupp und Bericht kommen vom Server, der Browser rechnet nichts mehr dazu', async () => {
  for (const [rivals, won, lost] of [[250, false, 22], [40, true, 8]] as const) {
    const p = play();
    await p.launch();
    await p.tick(T0 + TRAVEL);
    await p.tick(T0 + TRAVEL + SEC);
    const before = p.march().squadPower;
    p.attack(rivals);
    const at = T0 + TRAVEL + 21 * SEC;
    p.clock.now = at;
    p.sync();
    await p.tick(at);
    assert.equal(p.job()!.contest!.won, won);
    assert.equal(p.job()!.contest!.lost.slinger, lost);
    // Der Marsch zeigt sofort, wer noch dabei ist, abgezogen wird beim nächsten Abgleich
    assert.deepEqual([p.march().troops, p.march().squadPower], [{ slinger: 60 - lost, clubman: 0, dinorider: 0 }, p.job()!.squadPower]);
    assert.ok(p.march().squadPower < before);
    assert.equal(p.march().phase, won ? 'gathering' : 'marching_back');
    p.clock.now = at + 5 * SEC;
    p.sync();
    await p.tick(at + 5 * SEC);
    assert.deepEqual([p.state.troops.slinger, p.state.troopTiers.slinger[1], p.state.injuredTroops.slinger], [60 - lost, 60 - lost, lost]);
    // Auch ohne freies Bett stirbt hier niemand, und mit dem Vulkan hat das nichts zu tun
    assert.deepEqual([p.state.fallenTroops?.slinger ?? 0, p.state.volcanoInjuredTroops?.slinger ?? 0], [0, 0]);
    assert.deepEqual([p.state.combatStats.battlesWon, p.state.combatStats.battlesLost], won ? [1, 0] : [0, 1]);
    assert.equal(p.mailbox.fetched, 1, 'der Bericht liegt schon im Postfach');
    p.sync();
    await p.tick(at + 6 * SEC);
    assert.deepEqual([p.state.troops.slinger, p.mailbox.fetched], [60 - lost, 1], 'nur einmal');
  }
});

test('Sammelstelle: Name und Beschreibung stehen in der Sprache des Spielers und heißen wie im Bericht des Servers', () => {
  const state = { resource: 'stone', level: 7, name: 'Alter deutscher Name', xPct: 10, yPct: 20, capacity: 300 };
  const info = new Function('getWorldNodeDef', 'getWorldNodeState', 'buildNodeMetadataForSpot', `${fn('getWorldNodeInfo')} return getWorldNodeInfo;`)(
    () => ({ id: 'node_7', name: 'Alt', desc: 'Alt', resource: 'wood', level: 1 }), () => state, Battle.buildNodeMetadataForSpot,
  );
  try {
    setLanguage('en');
    assert.deepEqual([info('node_7').name, info('node_7').desc], ['Magmacore Basalt Cliff', 'Solid basalt and razor-sharp volcanic stone.']);
    setLanguage('de');
    assert.equal(info('node_7').name, nodeNameDe('stone', 7));
    assert.deepEqual([info('node_7').resource, info('node_7').level, info('node_7').capacity], ['stone', 7, 300]);
  } finally {
    setLanguage('de');
  }
});
