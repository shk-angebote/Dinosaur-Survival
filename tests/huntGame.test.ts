/** Dinojagd im Spiel: Losschicken, Zurückrufen, Kampf und Heimkehr. Die Funktionen aus src/game/gameRuntime.js sprechen hier mit dem echten Server-Buch. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Battle from '../src/game/worldHuntAndCombat.js';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO, HuntJobDTO } from '../src/shared/apiTypes.ts';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { HUNT_HOPELESS_RATIO, HUNT_SAFE_RATIO, huntWinChance, resolveHunt } from '../src/shared/huntRules.ts';
import { companionReport } from '../src/shared/companionReport.ts';
import { fn, line } from './fixtures/gameRuntime.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_hunt1';
const SEC = 1000;
const TRAVEL = 60 * SEC;
const TROOPS = ['slinger', 'clubman', 'dinorider'] as const;
const each = (value: (tk: string) => unknown) => Object.fromEntries(TROOPS.map((tk) => [tk, value(tk)]));

const FUNCTIONS = [
  'launchDinoHuntManaged', 'recallWorldMarch', 'turnMarchAround', 'turnHuntAround', 'recallServerHunt', 'processWorldMapTick', 'resolveDinoHuntCombat',
  'buildDinoBattleLog', 'getBattleLogById', 'pumpHuntCollects', 'ensureTroopTiers', 'applyTroopCorrections', 'applyServerCasualties',
];
const CODE = `
  let buildCommandBusy = false;
  ${['let recallingHuntId = ', 'let huntCollectBusy = ', 'let huntCollectRetryAt = '].map(line).join('')}
  ${FUNCTIONS.map(fn).join('')}
  return { ${FUNCTIONS.join(', ')} };`;

/** Ein Spieler mit 450 Dinoreitern vor einem Compsognathus der Stufe 3: ein knapper Sieg mit Verlusten. */
function play({ beds = 1000 } = {}) {
  const clock = { now: T0 };
  const dinos = sanitizeDinoWorld(undefined, T0);
  dinos.dino_1.level = 3;
  const sent: string[] = [];
  const ended: string[] = [];
  const waiting: (() => void)[] = [];
  const net = { slow: false, lost: false };
  const state: any = {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 } },
    economyInputs: { ...structuredClone(NEUTRAL_INPUTS), completedTechs: ['set_march_1', 'set_march_2', 'set_march_3', 'set_march_4', 'set_march_5', 'set_host'] },
    sapphires: 10, inventory: {}, vipPoints: 0, heroes: { zara: { unlocked: true, level: 1, stars: 1 } },
    troops: { slinger: 0, clubman: 0, dinorider: 450 }, troopTiers: { slinger: {}, clubman: {}, dinorider: { 1: 450 } },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0, worldMarches: [],
  };
  let ledger: EconomyLedgerDTO | undefined;
  let last: any;
  const sync = () => {
    const r: any = reconcileEconomy(ledger, structuredClone(state), [], UID, clock.now, { authoritative: true });
    assert.ok(r.ok);
    ledger = r.ledger;
    last = r.response;
    game.applyTroopCorrections(last.troopCorrections);
    game.applyServerCasualties(last.casualties);
  };
  const species = DINO_SPECIES.find((s) => s.id === dinos.dino_1.speciesId)!;
  const dinoState = { level: dinos.dino_1.level, busy: false, respawnAt: 0 };
  const nothing = () => {};
  const env: Record<string, unknown> = {
    state, companionReport, gameNow: () => clock.now, isServerManaged: () => true, generateDinoBattleLog: (Battle as any).generateDinoBattleLog, getDinoCombatPower, huntWinChance,
    // Der Server entscheidet sofort; bei langsamer Leitung kommt nur die Antwort später an
    runServerCommand: (command: any, onResponse: (resp: any) => void) => new Promise((resolve) => {
      sent.push(command.type);
      sync();
      const r = executeEconomyCommand(ledger!, UID, command.type === 'hunt_start' ? { ...command, travelSec: TRAVEL / SEC } : command, {}, clock.now, dinos);
      ledger = r.ledger;
      const reply: any = net.lost ? { ok: false, backendUnavailable: true } : structuredClone(r.response);
      const answer = () => { onResponse?.(reply); resolve(reply); };
      if (net.slow) waiting.push(answer);
      else answer();
    }),
    window: { DinoMultiplayer: { broadcastMarch: nothing, completeMarch: (id: string) => void ended.push(id), requestEconomySync: () => sync() } },
    addInventoryItem: (id: string, n: number, reason: unknown) => {
      assert.equal(reason, false, 'gebucht hat schon der Server');
      state.inventory[id] = (state.inventory[id] ?? 0) + n;
    },
    getDinoPos: () => ({ xPct: 40, yPct: 60, wx: 480, wy: 720 }), getWorldMarchTravelSec: () => TRAVEL / SEC, getHomePos: () => ({ xPct: 50, yPct: 50, wx: 600, wy: 600 }),
    getWorldDinoDef: () => ({ id: 'dino_1' }), getWorldDinoState: () => dinoState, getDinoSpecies: () => species,
    getInfirmaryFreeBeds: () => Math.max(0, beds - TROOPS.reduce((n, tk) => n + (state.injuredTroops?.[tk] ?? 0), 0)),
    TROOP_DEFS: each((id) => ({ id })), HEROES_LIST: [{ id: 'zara', name: 'Zara', role: 'Fernkampf', rarity: 'epic' }], RARITY_META: { epic: {} }, HERO_SKILLS_MAP: {},
    createInitialTroopTiers: () => assert.fail(), getMaxUnlockedTroopTier: () => 1, recordBestiaryHunt: () => false, recordBestiaryDiscovery: () => false,
    relocateWorldDino: () => assert.fail('das macht der Server'), creditResources: () => assert.fail('das macht der Server'),
    applyServerEconomy: nothing, saveState: nothing, renderAll: nothing, closeSheet: nothing, emitSnapshot: nothing, showToast: nothing, SoundFX: { play: nothing },
    handleLiveDinoBattleTriggered: nothing, describeCommandError: () => '', getInventoryItemDisplayName: String, fmtNum: String, fmtInt: String,
    RESOURCE_LABELS: {}, INVENTORY_ITEMS: [], WORLD_NODES: [], WORLD_DINOS: [], WORLD_GRID_COLS: 1200, WORLD_GRID_ROWS: 1200,
    openSheet: null, activeTab: 'worldmap', tickStaminaRegen: nothing,
  };
  const game: any = new Function(...Object.keys(env), CODE)(...Object.values(env));
  const settled = () => new Promise((done) => setImmediate(done));
  sync();
  return {
    state, sent, ended, net, clock, dinos, sync,
    last: () => last,
    job: () => structuredClone(ledger!.world!.hunts[0]) as HuntJobDTO | undefined,
    tier: () => ledger!.troops!.tiers.dinorider[1],
    march: () => state.worldMarches[0],
    hurt: () => [state.injuredTroops?.dinorider ?? 0, state.fallenTroops?.dinorider ?? 0],
    launch: async (heroes: string[] = []) => {
      game.launchDinoHuntManaged({ id: 'dino_1' }, dinoState, species, heroes, { slinger: 0, clubman: 0, dinorider: 450 }, 450);
      await settled();
      return structuredClone(ledger!.world!.hunts[0]) as HuntJobDTO;
    },
    recall: async (nowMs: number) => { clock.now = nowMs; game.recallWorldMarch(state.worldMarches[0].id); await settled(); },
    tick: async (nowMs: number) => { clock.now = nowMs; game.processWorldMapTick(nowMs); await settled(); },
    answer: async () => { waiting.splice(0).forEach((f) => f()); await settled(); },
  };
}

test('Knapper Sieg: Verluste stehen gleich im Bericht, abgezogen werden sie bei der Heimkehr, einmal und auf beiden Seiten gleich', async () => {
  const p = play({ beds: 10 });
  const job = await p.launch();
  const lost = job.losses.dinorider;
  assert.ok(job.victory && lost > 10, JSON.stringify(job));

  await p.tick(job.arriveAt);
  const [report] = p.state.huntLogs;
  assert.deepEqual([report.victory, report.troopsLost, report.lostTotal, report.totalSent], [true, job.losses, lost, 450]);
  assert.deepEqual([report.resources, report.items, report.xp], [job.resources, job.items, job.xp], 'genau die Beute, die der Server gutschreibt');
  // Auf dem Heimweg sind noch alle dabei: So zählt auch der Server
  p.sync();
  assert.deepEqual([p.state.troops.dinorider, p.march().troops.dinorider, p.tier(), p.hurt()], [450, 450, 450, [0, 0]]);

  await p.tick(job.returnAt);
  assert.equal(p.state.worldMarches.length, 0);
  assert.deepEqual([p.state.troops.dinorider, p.state.troopTiers.dinorider[1], p.tier()], [450 - lost, 450 - lost, 450 - lost]);
  assert.deepEqual(p.hurt(), [10, lost - 10], 'freie Betten zuerst, der Rest auf den Friedhof');
  assert.equal(p.state.volcanoInjuredTroops?.dinorider ?? 0, 0, 'keine Verwundeten vom Vulkan');
  assert.deepEqual(p.state.inventory, { ...job.items, heroXp: job.xp });

  await p.tick(job.returnAt + SEC);
  p.sync();
  assert.deepEqual([p.last().casualties, p.last().troopCorrections ?? {}], [undefined, {}]);
  assert.equal(p.state.troops.dinorider, 450 - lost);
  assert.deepEqual(p.sent, ['hunt_start', 'hunt_collect']);
});

test('Zurückgerufen: Der Trupp kehrt um, ohne Kampf, Beute und Verluste, und ist nach der Heimkehr gleich wieder einsatzbereit', async () => {
  const p = play();
  const job = await p.launch(['zara']);
  await p.recall(T0 + 20 * SEC);
  const { id, phase, startedAt, phaseEndsAt, returnAt, outcome, returnFromWx, returnFromWy } = p.march();
  assert.deepEqual([phase, startedAt, phaseEndsAt, returnAt, outcome], ['marching_back', T0 + 20 * SEC, T0 + 40 * SEC, T0 + 40 * SEC, null]);
  assert.deepEqual([returnFromWx, returnFromWy], [560, 640], 'er dreht um, wo er ist: nach einem Drittel des Wegs');
  assert.deepEqual([p.ended, p.dinos.dino_1.engagedBy], [[id], undefined], 'für andere ist der Marsch weg und der Dino frei');

  await p.tick(T0 + 40 * SEC - 1);
  assert.equal(p.state.worldMarches.length, 1);
  await p.tick(T0 + 40 * SEC);
  assert.deepEqual([p.state.worldMarches, p.job(), p.state.huntLogs ?? [], p.state.inventory], [[], undefined, [], {}]);
  assert.deepEqual([p.state.troops.dinorider, p.tier(), p.hurt()], [450, 450, [0, 0]]);
  // Früher fragte das Spiel bis zur geplanten Rückkehr jede Sekunde vergeblich nach
  await p.tick(job.returnAt);
  assert.deepEqual(p.sent, ['hunt_start', 'hunt_recall', 'hunt_collect']);
  await p.launch(['zara']);
  assert.equal(p.state.worldMarches.length, 1, 'der Server nimmt die nächste Jagd an');
});

test('Rückruf im letzten Moment: Bis der Server geantwortet hat, gibt es keinen Kampf und keinen zweiten Befehl', async () => {
  const p = play();
  const job = await p.launch();
  p.net.slow = true;
  await p.recall(job.arriveAt - 100);
  await p.recall(job.arriveAt - 50);
  assert.deepEqual(p.sent, ['hunt_start', 'hunt_recall']);
  await p.tick(job.arriveAt + 200);
  assert.deepEqual([p.march().phase, p.state.huntLogs], ['marching_out', undefined]);
  await p.answer();
  assert.equal(p.march().phase, 'marching_back');
  await p.tick(job.arriveAt + 300);
  assert.equal(p.state.huntLogs, undefined);
});

test('Zu spät zurückgerufen: Die Jagd läuft weiter', async () => {
  const p = play();
  const job = await p.launch();
  await p.recall(job.arriveAt);
  assert.equal(p.march().phase, 'marching_out');
  await p.tick(job.arriveAt);
  assert.deepEqual([p.march().phase, p.state.huntLogs.length], ['marching_back', 1]);
  assert.deepEqual(p.ended, []);
});

test('Antwort auf den Rückruf ging verloren: Beim nächsten Versuch kehrt der Trupp auch im Browser um', async () => {
  const p = play();
  await p.launch();
  p.net.lost = true;
  await p.recall(T0 + 20 * SEC);
  assert.equal(p.march().phase, 'marching_out');
  p.net.lost = false;
  await p.recall(T0 + 30 * SEC);
  assert.deepEqual([p.march().phase, p.march().phaseEndsAt, p.ended.length], ['marching_back', T0 + 40 * SEC, 1]);
});

test('Trupp im Browser schon daheim, beim Server noch nicht: Nachgefragt wird alle fünf Sekunden, nicht dauernd', async () => {
  const p = play();
  const job = await p.launch();
  // So hinterließ es ein Rückruf vor 0.12.3, von dem der Server nichts wusste
  Object.assign(p.march(), { phase: 'marching_back', startedAt: T0, phaseEndsAt: T0 + 10 * SEC });
  for (let s = 10; s < 25; s++) await p.tick(T0 + s * SEC);
  assert.equal(p.sent.filter((type) => type === 'hunt_collect').length, 3);
  await p.tick(job.returnAt);
  assert.equal(p.job(), undefined);
  assert.equal(p.state.pendingHuntCollects.length, 0);
});

test('Jagd von vor der Umstellung: Ihre Verluste zieht noch der Browser ab', async () => {
  const p = play();
  const job = await p.launch();
  const march = p.march();
  delete march.serverCombat.losses;
  march.serverCombat.troopsLost = { slinger: 0, clubman: 0, dinorider: 30 };
  await p.tick(job.arriveAt);
  assert.deepEqual([p.state.troops.dinorider, march.troops.dinorider, p.hurt()], [420, 420, [30, 0]]);
});

test('Jagdfenster: „0 Verluste“ steht nur da, wenn wirklich niemand verloren geht', () => {
  const label = new Function('ratio', 'totalSelectedSoldiers', 'HUNT_SAFE_RATIO', 'HUNT_HOPELESS_RATIO', `${line('  const verdict =')} return verdict.label;`);
  const comp = DINO_SPECIES[0];
  const troops = { slinger: 0, clubman: 0, dinorider: 1000 };
  const lost = (ratio: number) => resolveHunt(comp, 1, getDinoCombatPower(comp, 1) * ratio, troops, () => 0).troopsLost.dinorider;
  const seen = [1, 1.29, 1.3, 1.34, 1.35, 2].map((ratio) => [ratio, label(ratio, 1000, HUNT_SAFE_RATIO, HUNT_HOPELESS_RATIO).includes('0 Verluste')]);
  assert.deepEqual(seen, [1, 1.29, 1.3, 1.34, 1.35, 2].map((ratio) => [ratio, lost(ratio) === 0]));
  assert.ok(lost(1.3) > 0 && lost(1.35) === 0, 'die Grenze der Kampfregel');
});
