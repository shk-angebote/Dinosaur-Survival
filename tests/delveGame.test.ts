/** Kammern der Dino-Höhlen im Spiel: Abgleich, Fenster, Losschicken und Heimholen, geprüft mit den Funktionen aus src/game/gameRuntime.js. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as CaveMarkup from '../src/game/caveMarkup.ts';
import * as CaveView from '../src/game/caveView.ts';
import * as ChamberMarkup from '../src/game/chamberMarkup.ts';
import * as ChamberView from '../src/game/chamberView.ts';
import * as DelveMarches from '../src/game/delveMarches.ts';
import * as Squads from '../src/game/worldHuntAndCombat.js';
import type { CavesDTO, DelveJobDTO } from '../src/shared/apiTypes.ts';
import { CAVE_SPOTS, cavePoint } from '../src/shared/caveSpots.ts';
import { CAVE_ENTRY, DELVE, clearedChambers, planDelve } from '../src/shared/dinoCaves.ts';
import { getHeroDisplayShortName } from '../src/shared/i18n.ts';
import { lossFactor } from '../src/shared/researchTree.ts';
import { skillLossFactor, skillMarchCut } from '../src/shared/heroSkills.ts';
import { NO_COMPANION, fn, line, source } from './fixtures/gameRuntime.ts';

const MIN = 60_000;
const WEEK = Date.UTC(2027, 0, 1, 19);
const T0 = WEEK + 24 * 60 * MIN;
const HOME = T0 + 5 * MIN;
const WEST = CAVE_SPOTS.find((s) => s.id === 'cave_west')!;

const job = (over: Partial<DelveJobDTO> = {}): DelveJobDTO => ({
  id: 'delve_1', caveId: 'cave_west', fight: WEEK, from: 6, to: 8, reached: 8, victory: true, heroIds: ['rexar'],
  troops: { slinger: 1200, clubman: 60, dinorider: 40 }, wounded: { slinger: 550, clubman: 30, dinorider: 10 },
  startedAt: T0, arriveAt: T0 + MIN, leavesAt: T0 + 4 * MIN, returnAt: HOME, ...over,
});
const cavesOf = (over: Partial<CavesDTO> = {}, owner = 'A'): CavesDTO => ({
  asOf: T0, fight: null, week: WEEK, nextStartsAt: WEEK + 7 * 24 * 60 * MIN, previousOwners: [owner], easy: false,
  caves: CAVE_SPOTS.map((s) => ({
    ...s, holder: null, power: 54_379, soldiers: 0, capacity: 20_000, standings: [],
    owner: s.id === 'cave_west' ? { allianceId: owner, tag: 'GLU', name: 'Ember', ms: MIN } : null,
  })),
  ...over,
});

/** So viel Seite, wie die Fenster brauchen: leere Behälter werden zu eigenen Elementen, alles andere bleibt Text. */
class Box {
  textContent = '';
  boxes: Box[] = [];
  classList = { add() {}, remove() {} };
  #html = '';
  constructor(readonly name = '') {}
  get innerHTML(): string { return this.#html + this.boxes.map((b) => b.innerHTML).join('\n'); }
  set innerHTML(html: string) {
    this.boxes = [...html.matchAll(/<div class="([\w-]+)"><\/div>/g)].map(([, name]) => new Box(name));
    this.#html = this.boxes.length ? '' : html;
  }
  get firstChild(): unknown { return this.#html || this.boxes[0] || null; }
  querySelector(css: string): Box | null { return this.boxes.find((b) => `.${b.name}` === css) ?? null; }
  querySelectorAll(css: string): Box[] { return this.boxes.filter((b) => `.${b.name}` === css); }
}

const FUNCTIONS = [
  'mirrorWorld', 'processWorldMapTick', 'collectDelve', 'launchDelve', 'handleDelveClick', 'describeCommandError',
  'updateCaves', 'refreshPvp', 'getOpenCaves', 'getCaveView', 'openCaveSheet', 'renderCaveSheet', 'openDelveSheet', 'renderDelveSheet',
  'renderSheet', 'closeSheet', 'setHtmlIfChanged', 'initHuntDraft', 'cleanHuntDraft', 'getHeroShortName', 'huntPickerHtml', 'getDraftTroopRoom',
  'getDeployedHeroIds', 'getAvailableTroopCount', 'resolveMarchTargetWorldCoords',
];
const CODE = `
  let openSheet = null, buildCommandBusy = false, huntDraft = null, pvpFetchedAt = 0, pvpIncoming = [], pvpMinBonfire;
  const pendingNotices = [];
  ${['let openCaveIds = ', 'let delveCollectBusy = ', 'let delveCollectRetryAt = ', 'const isAttackMarch = '].map(line).join('')}
  ${FUNCTIONS.map(fn).join('')}
  return { ${FUNCTIONS.join(', ')}, isAttackMarch, pendingNotices, sheet: () => openSheet, draft: () => huntDraft };`;

/** Ein Spieler der Allianz A mit 1.300 Soldaten und drei Helden. Nachgestellt sind Server, Uhr und alles, was mit den Kammern nichts zu tun hat. */
function play(over: { caves?: CavesDTO; access?: string[] } = {}) {
  const clock = { now: T0 };
  const calls: { command: any; reply: (resp: any) => Promise<void> }[] = [];
  const log: string[] = [];
  const bag: Record<string, number> = {};
  const shown: string[] = [];
  const marches: any[] = [];
  const settled = () => new Promise((done) => setImmediate(done));
  const state: any = {
    worldMarches: [], buildings: { bonfire: { level: 8 } }, stamina: 100, completedTechs: [], troops: { slinger: 1200, clubman: 60, dinorider: 40 },
    heroes: { rexar: { unlocked: true, level: 5 }, brak: { unlocked: true, level: 4 }, zara: { unlocked: true, level: 3 } },
  };
  const mpWorld: any = { caves: over.caves ?? cavesOf() };
  const server = { openCaves: over.access };
  const ids: Record<string, Box> = {};
  const document = { getElementById: (id: string) => (ids[id] ??= new Box(id)) };
  const DinoMultiplayer = {
    completeMarch: (id: string) => void log.push(`Marsch ${id} beendet`),
    requestEconomySync: () => void log.push('Abgleich'),
    broadcastMarch: (m: any) => void marches.push(m),
    fetchPvp: async () => ({ ok: true, own: [], incoming: [], garrisons: [], ...server }),
  };
  const nothing = () => {};
  const env: Record<string, unknown> = {
    ...NO_COMPANION, draftUse: () => 'hunt', ...CaveMarkup, ...CaveView, ...ChamberMarkup, ...ChamberView, ...DelveMarches, clearedChambers, lossFactor, skillLossFactor, skillMarchCut, cavePoint, DELVE,
    state, mpWorld, document, window: { DinoMultiplayer }, gameNow: () => clock.now,
    runServerCommand: (command: any, onResponse: (resp: any) => void) =>
      new Promise((resolve) => calls.push({ command, reply: async (resp) => { onResponse?.(resp); resolve(resp); await settled(); } })),
    applyServerEconomy: (resp: any) => game.mirrorWorld(resp),
    addInventoryItem: (id: string, n: number, reason: unknown) => {
      assert.equal(reason, false, 'gebucht hat schon der Server');
      bag[id] = (bag[id] ?? 0) + n;
    },
    getInventoryItemDisplayName: (id: string) => ({ pvePaint: 'PvE-Malerei', pvpPaint: 'PvP-Malerei', goldenBones: 'Goldene Knochen' })[id] ?? id,
    saveState: nothing, renderAll: nothing, emitSnapshot: nothing, renderPvpWarning: nothing, tickStaminaRegen: nothing, pumpHuntCollects: nothing, SoundFX: { play: nothing },
    refreshPvpSoon: () => void log.push('Zugang neu fragen'), caveSquadKey: () => '', pvpBattleJustEnded: () => false,
    syncPvpMarches: (list: any[]) => list, pvpReported: new Set(), pvpWarned: new Set(),
    showFogNotice: (text: string) => void shown.push(text), isInFog: () => false, getMyAllianceLive: () => ({ allianceId: 'A' }),
    fmtDuration: (sec: number) => `${sec} s`, fmtClock: (sec: number) => `Uhr ${Math.ceil(sec)}`, fmtNum: String, fmtInt: String, tapGuard: { hold: () => false },
    getHomePos: () => ({ xPct: 10, yPct: 20 }), getWorldMarchTravelSec: (to: any) => (to.xPct === cavePoint('cave_west')!.xPct ? 60 : -1),
    getMaxWorldMarches: () => 3, getInfirmaryFreeBeds: () => 900, getDraftMarchLimit: () => 5000, fitTroops: (troops: any) => troops,
    getConstructionBound: () => ({ heroIds: [], troops: {} }), calcAvailableTroopCount: (Squads as any).calcAvailableTroopCount, calcDeployedHeroIds: (Squads as any).calcDeployedHeroIds,
    getHeroDisplayShortName,
    HEROES_LIST: [{ id: 'rexar', name: 'Rexar', role: 'Nahkampf' }, { id: 'brak', name: 'Brak', role: 'Tank' }, { id: 'zara', name: 'Zara', role: 'Fernkampf' }],
    TROOP_DEFS: Object.fromEntries(['slinger', 'clubman', 'dinorider'].map((id) => [id, { id, name: id, role: '', powerPerUnit: 1 }])),
    getTroopAveragePower: () => 1, getHeroPower: (_: unknown, h: any) => h.level, computeHuntSquadPower: (heroes: string[], t: any) => ({ total: 100_000 * heroes.length + 100 * (t.slinger + t.clubman + t.dinorider) }),
    WORLD_NODES: [], WORLD_DINOS: [], WORLD_GRID_COLS: 1200, WORLD_GRID_ROWS: 1200, soldierCount: (t: any) => t.slinger + t.clubman + t.dinorider,
  };
  const game: any = new Function(...Object.keys(env), CODE)(...Object.values(env));
  const world = { stamina: 75, staminaRegenAt: 0, marketClaimAt: 0, gathers: [] };
  const body = () => ids.sheetBody?.innerHTML ?? '';
  return {
    state, mpWorld, calls, log, bag, shown, marches, server, clock, game,
    sync: (delves: DelveJobDTO[], chambers = {}) => game.mirrorWorld({ world: { ...world, delves, chambers } }),
    reply: (resp: any, delves: DelveJobDTO[] = []) => ({ ...resp, world: { ...world, delves, chambers: {} } }),
    tick: (nowMs: number) => { clock.now = nowMs; game.processWorldMapTick(nowMs); },
    title: () => ids.sheetTitle?.textContent,
    body,
    /** Tippt auf den Knopf mit dieser Aufschrift. */
    tap: (label: string) => {
      const attrs = [...body().matchAll(/<button([^>]*)>([^<]*)</g)].find(([, a, text]) => text === label || a.includes(`aria-label="${label}"`))?.[1];
      assert.ok(attrs && !attrs.includes(' disabled'), `${label}: ${attrs}`);
      const data = [...attrs.matchAll(/data-([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key.replace(/-(\w)/g, (_, c) => c.toUpperCase()), value]);
      const closest = (css: string) => (css.split(', ').some((c) => attrs.includes(c.slice(1, -1))) ? { dataset: Object.fromEntries(data) } : null);
      assert.equal(game.handleDelveClick({ closest }), true, label);
    },
    parts: () => ids.sheetBody.boxes.map((b) => b.name),
    ids: () => state.worldMarches.map((m: any) => m.id),
  };
}
const collected = (over: Partial<DelveJobDTO> = {}, items: Record<string, number> = { pvePaint: 18, pvpPaint: 8 }) => ({ ok: true, delveCollected: { ...job(over), items } });

/* ---------- Abgleich ---------- */

test('Abgleich: Trupps und geräumte Kammern kommen vom Server, alle anderen Märsche bleiben', () => {
  const p = play();
  p.state.worldMarches = [{ id: 'g1', kind: 'gather' }];
  p.sync([job()], { cave_west: { fight: WEEK, cleared: 5 } });
  assert.deepEqual(p.ids(), ['delve_1', 'g1']);
  assert.equal(p.state.worldMarches[0].phase, 'marching_out');
  assert.deepEqual(p.state.caveChambers, { cave_west: { fight: WEEK, cleared: 5 } });
  p.sync([]);
  assert.deepEqual(p.ids(), ['g1']);
  assert.deepEqual(p.state.caveChambers, {});
});

/* ---------- Heimholen ---------- */

test('Unterwegs läuft nur die Uhr, erst nach der Rückkehr wird abgeholt', () => {
  const p = play();
  p.sync([job()]);
  const phases = [T0, T0 + MIN, T0 + 4 * MIN, HOME - 1].map((nowMs) => { p.tick(nowMs); return p.state.worldMarches[0].phase; });
  assert.deepEqual(phases, ['marching_out', 'exploring', 'marching_back', 'marching_back']);
  assert.equal(p.calls.length, 0);
  p.tick(HOME);
  assert.deepEqual(p.calls.map((c) => c.command), [{ type: 'delve_collect', expeditionId: 'delve_1' }]);
});

test('Heimkehr: Beute genau einmal in den Rucksack, Meldung, und die Verwundeten bucht gleich der nächste Abgleich', async () => {
  const p = play();
  p.sync([job()]);
  p.tick(HOME);
  p.tick(HOME + 1000);
  assert.equal(p.calls.length, 1, 'eine Anfrage, auch wenn die Antwort dauert');
  await p.calls[0].reply(p.reply(collected()));
  assert.deepEqual(p.bag, { pvePaint: 18, pvpPaint: 8 });
  assert.deepEqual(p.ids(), []);
  assert.deepEqual(p.game.pendingNotices, [{
    key: 'delve_1', kind: 'cave', ms: 8000, title: 'Dino-Höhle West: Kammern 6 bis 8 geräumt', detail: '18×\u00A0PvE-Malerei, 8×\u00A0PvP-Malerei, 590 Verwundete',
  }]);
  assert.deepEqual(p.log, ['Marsch delve_1 beendet', 'Abgleich']);
  p.tick(HOME + 2000);
  assert.equal(p.calls.length, 1);
});

test('Zu tief geschickt: keine Beute, aber eine Meldung', async () => {
  const p = play();
  p.sync([job({ victory: false, reached: 7 })]);
  p.tick(HOME);
  await p.calls[0].reply(p.reply(collected({ victory: false, reached: 7 }, {})));
  assert.deepEqual(p.bag, {});
  assert.deepEqual(p.game.pendingNotices.map((n: any) => [n.title, n.detail]), [['Dino-Höhle West: Kammer 7 war zu stark', 'Ohne Beute zurück, 590 Verwundete']]);
});

test('Server nicht erreichbar: Der Trupp bleibt stehen, nach fünf Sekunden kommt der nächste Versuch', async () => {
  const p = play();
  p.sync([job()]);
  p.tick(HOME);
  await p.calls[0].reply({ ok: false, backendUnavailable: true });
  assert.deepEqual([p.ids(), p.game.pendingNotices, p.bag, p.log], [['delve_1'], [], {}, []]);
  p.tick(HOME + 4999);
  assert.equal(p.calls.length, 1);
  p.tick(HOME + 5000);
  assert.equal(p.calls.length, 2);
  await p.calls[1].reply(p.reply(collected()));
  assert.deepEqual([p.ids(), p.game.pendingNotices.length, p.bag.pvePaint], [[], 1, 18]);
});

test('Der Server kennt den Zug nicht mehr: Die Karte verschwindet ohne Meldung', async () => {
  const p = play();
  p.sync([job()]);
  p.tick(HOME);
  await p.calls[0].reply({ ok: false, code: 'no_delve', error: 'Diesen Trupp gibt es nicht.' });
  assert.deepEqual([p.ids(), p.game.pendingNotices, p.bag], [[], [], {}]);
});

test('Zwei Höhlen: Kommen beide Trupps gleichzeitig heim, werden beide nacheinander abgeholt', async () => {
  const p = play();
  const north = job({ id: 'delve_2', caveId: 'cave_north' });
  p.sync([job(), north]);
  p.tick(HOME);
  await p.calls[0].reply(p.reply(collected(), [north]));
  p.tick(HOME + 1000);
  assert.deepEqual(p.calls.map((c) => c.command.expeditionId), ['delve_1', 'delve_2']);
  await p.calls[1].reply(p.reply(collected({ id: 'delve_2', caveId: 'cave_north' })));
  assert.deepEqual([p.ids(), p.game.pendingNotices.map((n: any) => n.key)], [[], ['delve_1', 'delve_2']]);
});

/* ---------- Fenster der Höhle ---------- */

test('Fenster: Kammern und „Trupp wählen“ gibt es nur, wenn der Server den Zugang bestätigt', async () => {
  const p = play({ access: ['cave_west'] });
  p.game.openCaveSheet('cave_west');
  assert.equal(p.title(), 'Dino-Höhle West');
  assert.doesNotMatch(p.body(), /cave-chambers|data-delve-open/, 'noch nicht gefragt');
  assert.ok(!p.body().includes(CAVE_ENTRY.joinedLate), 'noch nicht gefragt ist nicht „zu spät“');
  await p.game.refreshPvp();
  p.game.renderSheet();
  assert.match(p.body(), /0 von 10 geräumt[\s\S]*Als Nächstes: Kammer 1<[\s\S]*data-delve-open="cave_west"/);

  p.server.openCaves = [];
  await p.game.refreshPvp();
  p.game.renderSheet();
  assert.doesNotMatch(p.body(), /cave-chambers|data-delve-open/);
  assert.ok(p.body().includes(CAVE_ENTRY.joinedLate));
});

test('Fenster: Stand der Woche und der eigene Trupp mit Restzeit', async () => {
  const p = play({ access: ['cave_west'] });
  await p.game.refreshPvp();
  p.sync([], { cave_west: { fight: WEEK, cleared: 5 } });
  p.game.openCaveSheet('cave_west');
  assert.match(p.body(), /5 von 10 geräumt[\s\S]*Als Nächstes: Kammer 6</);
  p.sync([job()], { cave_west: { fight: WEEK, cleared: 5 } });
  p.tick(T0 + MIN);
  p.game.renderSheet();
  assert.match(p.body(), /Erkundet Kammer 6 \(Ziel: Kammer 8\)[\s\S]*Uhr 180</);
  assert.doesNotMatch(p.body(), /data-delve-open/);
  p.sync([], { cave_west: { fight: WEEK - 7 * 24 * 60 * MIN, cleared: 5 } });
  p.game.renderSheet();
  assert.match(p.body(), /0 von 10 geräumt/, 'der Stand der Vorwoche zählt nicht');
  p.sync([job({ caveId: 'cave_north' })]);
  p.game.renderSheet();
  assert.match(p.body(), /data-delve-open="cave_west"/, 'ein Trupp in einer anderen Höhle stört nicht');
});

test('Testschalter CAVE_EASY: Die Kammern im Fenster sind so schwach wie auf dem Server', async () => {
  const p = play({ access: ['cave_west'], caves: cavesOf({ easy: true }) });
  await p.game.refreshPvp();
  p.game.openCaveSheet('cave_west');
  assert.match(p.body(), /Kampfkraft 544</);
  p.tap('Trupp wählen');
  assert.match(p.body(), /<td>544<\/td>/);
});

test('Nach jedem Kampf fragt das Spiel neu, wer hinein darf, und zeigt bis dahin nichts Falsches', async () => {
  const p = play({ access: [], caves: cavesOf({}, 'B') });
  await p.game.refreshPvp();
  p.game.updateCaves(p.mpWorld.caves);
  p.game.updateCaves(cavesOf({ asOf: T0 + 1 }, 'B'));
  assert.deepEqual(p.log, [], 'nichts entschieden, also nicht nachfragen');
  p.game.updateCaves(cavesOf({ week: WEEK + 7 * 24 * 60 * MIN }));
  assert.deepEqual(p.log, ['Zugang neu fragen']);
  p.game.openCaveSheet('cave_west');
  assert.match(p.body(), /Gehört eurer Allianz/);
  assert.ok(!p.body().includes(CAVE_ENTRY.joinedLate), 'die alte Antwort galt für die alten Besitzer');
});

/* ---------- Trupp wählen und losschicken ---------- */

const ready = async (over: Parameters<typeof play>[0] = {}) => {
  const p = play({ access: ['cave_west'], ...over });
  await p.game.refreshPvp();
  p.sync([], { cave_west: { fight: WEEK, cleared: 5 } });
  p.game.openCaveSheet('cave_west');
  p.tap('Trupp wählen');
  return p;
};
const SEND = 'Losschicken (25 Ausdauer)';

test('Trupp wählen: stärkste Helden und alle Soldaten, Tiefe folgt dem Trupp, bis der Spieler sie selbst wählt', async () => {
  const p = await ready();
  assert.equal(p.title(), 'Dino-Höhle West');
  assert.deepEqual(p.parts(), ['delve-part', 'delve-part', 'delve-part', 'delve-part']);
  assert.deepEqual(p.game.draft(), { dinoId: 'cave_west', heroIds: ['rexar', 'brak', 'zara'], troops: { slinger: 1200, clubman: 60, dinorider: 40 } });
  // Kampfkraft 430.000: Kammer 6 (345.215) ist sicher, Kammer 7 (500.698) nicht
  assert.match(p.body(), /bis Kammer 6<[\s\S]*freie Betten: 900[\s\S]*180 s[\s\S]*Helden wählen[\s\S]*Trupp-Kampfkraft[\s\S]*430\.000/);
  p.tap('Eine Kammer mehr');
  p.tap('Eine Kammer mehr');
  assert.match(p.body(), /bis Kammer 8<[\s\S]*300 s/, 'zweimal Weg und drei Kammern');
  p.game.draft().heroIds = [];
  p.game.renderSheet();
  assert.match(p.body(), /bis Kammer 8<[\s\S]*130\.000/, 'gewählte Tiefe bleibt');
  p.tap('Eine Kammer weniger');
  p.tap('Eine Kammer weniger');
  assert.match(p.body(), /bis Kammer 6</);
  assert.throws(() => p.tap('Eine Kammer weniger'), /disabled/, 'die nächste Kammer ist das wenigste');
});

test('Trupp wählen: Die Vorschau rechnet wie der Server, mit denen, die noch stehen, und mit der Forschung', async () => {
  for (const completedTechs of [[], ['war_losses_1', 'war_losses_2', 'war_losses_3']]) {
    const p = await ready();
    Object.assign(p.state, { completedTechs });
    p.tap('Eine Kammer mehr');
    p.tap('Eine Kammer mehr');
    const powerOf = (t: { slinger: number; clubman: number; dinorider: number }) => 300_000 + 100 * (t.slinger + t.clubman + t.dinorider);
    const { standing } = planDelve({ from: 6, to: 8, troops: p.state.troops, powerOf, lossFactor: lossFactor(completedTechs) * skillLossFactor(['rexar', 'brak', 'zara'], p.state.heroes as never, 'pve'), easy: false })[2];
    const wounded = 1300 - standing.slinger - standing.clubman - standing.dinorider;
    assert.match(p.body(), new RegExp(`<dt>Verwundete</dt><dd>${wounded} `), `${completedTechs.length} Stufen: ${wounded}`);
  }
});

test('Trupp wählen: Wer inzwischen anderswo unterwegs ist, fällt aus der Auswahl', async () => {
  const p = await ready();
  p.sync([job({ caveId: 'cave_north', troops: { slinger: 1000, clubman: 0, dinorider: 40 } })], { cave_west: { fight: WEEK, cleared: 5 } });
  p.game.renderSheet();
  assert.deepEqual(p.game.draft(), { dinoId: 'cave_west', heroIds: ['brak', 'zara'], troops: { slinger: 200, clubman: 60, dinorider: 0 } });
});

test('Trupp wählen: Was fehlt, steht statt des Knopfs da', async () => {
  const p = await ready();
  const problem = () => { p.game.renderSheet(); return /<p class="wm-fire-problem">([^<]*)</.exec(p.body())?.[1] ?? null; };
  assert.equal(problem(), null);
  p.state.stamina = 24.9;
  assert.equal(problem(), 'Dir fehlt Ausdauer: Du hast 24 von 25.');
  p.state.stamina = 25;
  assert.equal(problem(), null);
  p.game.draft().troops = { slinger: 0, clubman: 0, dinorider: 0 };
  assert.equal(problem(), 'Wähle mindestens einen Soldaten.');
  p.state.troops = { slinger: 0, clubman: 0, dinorider: 0 };
  assert.equal(problem(), 'Gerade ist kein Soldat frei.');
  p.state.worldMarches = [1, 2, 3].map((id) => ({ id, kind: 'gather', heroes: [], troops: {} }));
  assert.equal(problem(), 'Alle Marschwarteschlangen belegt');
});

test('Losschicken: genau das, was im Fenster steht, und nur einmal; der Marsch kommt aus der Antwort des Servers', async () => {
  const p = await ready();
  p.tap('Eine Kammer mehr');
  p.tap(SEND);
  p.tap(SEND);
  assert.equal(p.calls.length, 1, 'doppelt getippt');
  const { expeditionId, ...command } = p.calls[0].command;
  assert.match(expeditionId, /^delve_\d+_\d+$/);
  assert.deepEqual(command, { type: 'delve_start', targetId: 'cave_west', depth: 7, itemIds: ['rexar', 'brak', 'zara'], huntTroops: { slinger: 1200, clubman: 60, dinorider: 40 } });
  await p.calls[0].reply(p.reply({ ok: true }, [job({ id: expeditionId })]));
  assert.deepEqual(p.ids(), [expeditionId]);
  assert.equal(p.game.sheet(), null, 'Fenster zu, die Marschkarte ist zu sehen');
  assert.deepEqual(p.marches, [{
    marchId: expeditionId, kind: 'hunt', fromX: 10, fromY: 20, toX: cavePoint('cave_west')!.xPct, toY: cavePoint('cave_west')!.yPct, targetLabel: 'Dino-Höhle West', durationMs: MIN,
  }]);
  assert.deepEqual(p.shown, []);
  assert.equal(p.game.getAvailableTroopCount('slinger'), 0, 'die Soldaten sind unterwegs');
  assert.ok(p.game.getDeployedHeroIds().has('rexar'));
});

test('Losschicken: Bei einer Absage steht der Grund da, die Auswahl bleibt offen und ein neuer Versuch geht', async () => {
  const p = await ready();
  p.tap(SEND);
  const before = p.body();
  p.game.draft().heroIds = [];
  p.game.renderSheet();
  assert.equal(p.body(), before, 'während der Anfrage bleibt das Fenster, wie es war');
  await p.calls[0].reply({ ok: false, code: 'joined_late', error: CAVE_ENTRY.joinedLate });
  assert.deepEqual([p.shown, p.game.sheet().type, p.ids(), p.marches], [[CAVE_ENTRY.joinedLate], 'delve', [], []]);
  p.tap(SEND);
  assert.equal(p.calls.length, 2);
});

test('Trupp wählen, während sich etwas ändert: zurück zum Fenster der Höhle, abgeschaltet wird es geschlossen', async () => {
  const cases: [string, (p: Awaited<ReturnType<typeof ready>>) => unknown, string | null][] = [
    ['Der nächste Kampf beginnt', (p) => p.game.updateCaves(cavesOf({ fight: { startsAt: T0, endsAt: T0 + 30 * MIN } })), 'cave'],
    ['Aus der Allianz ausgetreten', (p) => { p.server.openCaves = []; return p.game.refreshPvp(); }, 'cave'],
    ['Auf einem anderen Gerät losgeschickt', (p) => p.sync([job()], { cave_west: { fight: WEEK, cleared: 5 } }), 'cave'],
    ['Alles geräumt', (p) => p.sync([], { cave_west: { fight: WEEK, cleared: 10 } }), 'cave'],
    ['Höhlen abgeschaltet', (p) => p.game.updateCaves(null), null],
    ['Nichts', () => {}, 'delve'],
  ];
  for (const [what, change, type] of cases) {
    const p = await ready();
    await change(p);
    p.game.renderSheet();
    assert.equal(p.game.sheet()?.type ?? null, type, what);
    if (type === 'cave') assert.doesNotMatch(p.body(), /data-delve-(depth|send)/, what);
  }
});

/* ---------- Karte ---------- */

test('Weltkarte: Höhlentrupps ziehen zur Höhle und sind wie Jagd und Überfall gezeichnet', () => {
  const p = play();
  p.sync([job()]);
  const { wx, wy } = p.game.resolveMarchTargetWorldCoords(p.state.worldMarches[0]);
  assert.ok(Math.abs(wx - WEST.x) < 1 && Math.abs(wy - WEST.y) < 1, `${wx}, ${wy}`);
  assert.deepEqual([{ kind: 'delve' }, { kind: 'hunt' }, { kind: 'pvp' }, { kind: 'settlement', action: 'attack' }].map(p.game.isAttackMarch), [true, true, true, true]);
  assert.deepEqual([{ kind: 'gather' }, { kind: 'volcano' }, { kind: 'nest' }, { kind: 'settlement', action: 'reinforce' }].map(p.game.isAttackMarch), [false, false, false, false]);
});

test('Verwundete aus den Kammern liegen im Krankenzelt, aber nicht bei den Vulkan-Verwundeten', () => {
  const book = (id: string) => {
    const state: any = { troopTiers: { slinger: { 1: 60, 2: 40 }, clubman: {}, dinorider: {} }, troops: { slinger: 100, clubman: 0, dinorider: 0 } };
    const toasts: string[] = [];
    const names = { slinger: 1, clubman: 1, dinorider: 1 };
    const run = new Function('state', 'TROOP_DEFS', 'ensureTroopTiers', 'getInfirmaryFreeBeds', 'showToast', 'fmtNum', `${fn('applyServerCasualties')}; return applyServerCasualties;`);
    run(state, names, () => {}, () => 0, (text: string) => toasts.push(text), String)([{ id, mode: 'infirmary', byTier: { slinger: { 1: 7, 2: 5 } } }]);
    return [state.troops.slinger, state.injuredTroops.slinger, state.volcanoInjuredTroops.slinger, state.fallenTroops.slinger, toasts[0]];
  };
  assert.deepEqual(book('delve:1798837200000:cave_west'), [88, 12, 0, 0, 'Kampfverluste: 12 Verwundete im Krankenzelt, 0 Gefallene.']);
  assert.deepEqual(book('pvp_1_2:d'), [88, 12, 0, 0, 'Kampfverluste: 12 Verwundete im Krankenzelt, 0 Gefallene.']);
  assert.deepEqual(book('volcano_1').slice(0, 4), [88, 12, 12, 0]);
});

test('Klicks, Weltmeldungen, Marschkarte und Meldung sind im Spiel angeschlossen', () => {
  const uses = (what: string, code: RegExp) => assert.ok(code.test(source), what);
  uses('Antippen im Fenster', /getElementById\('sheetBody'\)\.addEventListener\('click', \(e\) => \{\s+if \(handleDelveClick\(e\.target\)\) return;/);
  uses('Neuer Stand der Höhlen', /mpWorld\.fireRain = fireRain \|\| null;\s+updateCaves\(caves \|\| null\);/);
  uses('Marschkarte mit Tempo-Items', /if \(m\.kind === 'delve'\) return delveMarchHtml\(m, now, fmtClock\(rem\), renderBoostButtons\(m\.id\)\);/);
  uses('Meldung mit eigenem Symbol', /kind === 'fire' \|\| kind === 'cave'\) \{\s+iconSvg = gameIcon\(kind\);/);
  assert.equal(source.match(/= isAttackMarch\(march\);/g)?.length, 3, 'Linie, 3D-Trupp und kleine Karte');
  assert.equal(source.split('huntPickerHtml()').length - 1, 3, 'eine Truppwahl für Jagd und Kammern');
});
