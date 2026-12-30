/** Dinos und Sammelstellen behalten ihre Kennung, wenn der Server sie woanders neu setzt. Der eigene Trupp auf dem Heimweg gehört dann nicht mehr dorthin. */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as Battle from '../src/game/worldHuntAndCombat.js';
import { getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { HUNT_HOPELESS_RATIO, HUNT_SAFE_RATIO } from '../src/shared/huntRules.ts';
import { fn } from './fixtures/gameRuntime.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const MIN = 60_000;
const FUNCTIONS = [
  'getWorldDinoState', 'getDinoPos', 'getActiveMarchForDino', 'getActiveMarchForNode', 'applyRemoteDynamicSpawns', 'openWorldDinoSheet', 'renderWorldDinoSheet', 'closeSheet',
];
const CODE = `let openSheet = null;\n${FUNCTIONS.map(fn).join('')}\nreturn { ${FUNCTIONS.join(', ')}, openNode: (id) => { openSheet = { type: 'worldNode', id }; }, sheet: () => openSheet };`;

/** Ein Stegosaurus bei [240, 360] und ein Steinbruch bei [600, 120], beide vom Server. */
function play() {
  const clock = { now: T0 };
  const state: any = {
    worldMarches: [], stamina: 100, buildings: { marketplace: { level: 1 } },
    worldDinos: { dino_1: { xPct: 20, yPct: 30, speciesId: 'stegosaurus', level: 10, respawnAt: 0, spawnVersion: 1, updatedAt: T0 } },
    worldNodes: { stone_1: { xPct: 50, yPct: 10, resource: 'stone', level: 3, name: 'Steinbruch', capacity: 900, remaining: 900, respawnAt: 0, spawnVersion: 1, updatedAt: T0 } },
  };
  const page: Record<string, any> = { sheetTitle: {}, sheetSub: {}, sheetBody: {}, detailBackdrop: { classList: { add: () => {}, remove: () => {} } } };
  const nothing = () => {};
  const env: Record<string, unknown> = {
    state, window: {}, document: { getElementById: (id: string) => page[id] }, gameNow: () => clock.now, isServerManaged: () => true,
    getWorldDinoDef: () => ({ id: 'dino_1', xPct: 20, yPct: 30, speciesId: 'stegosaurus', defaultLevel: 10 }), getWorldNodeDef: () => ({ id: 'stone_1' }),
    getWorldNodeState: () => state.worldNodes.stone_1, buildNodeMetadataForSpot: () => ({ name: 'Neue Stelle', capacity: 500 }), RESOURCE_LABELS: { stone: 'Stein', wood: 'Holz' },
    getDinoSpecies: (Battle as any).getDinoSpecies, getDinoCombatPower, getBestiaryEntry: () => ({ huntedCount: 0 }), getDinoIconSVG: () => '', initWorldStaticGrid: nothing,
    WORLD_GRID_COLS: 1200, WORLD_GRID_ROWS: 1200, MAX_LEVEL: 30, DINO_HUNT_STAMINA_COST: 25, HUNT_SAFE_RATIO, HUNT_HOPELESS_RATIO, huntDraft: { heroIds: [], troops: {} },
    initHuntDraft: nothing, renderSheet: () => game.renderWorldDinoSheet('dino_1'), cleanHuntDraft: nothing, huntPickerHtml: () => 'Truppauswahl', soldierCount: () => 100,
    computeHuntSquadPower: () => ({ total: 9_999_999 }), getWorldMarchTravelSec: () => 60, getMaxWorldMarches: () => 3, tickStaminaRegen: nothing, huntWarningHtml: () => '',
    getVipBonuses: () => ({}), dropHintLine: () => '', huntDrop: nothing, fmtNum: String, fmtClock: String, fmtDuration: String,
  };
  const game: any = new Function(...Object.keys(env), CODE)(...Object.values(env));
  return {
    clock, state, game, page,
    fromServer: (more: object) => game.applyRemoteDynamicSpawns([{ updatedAt: clock.now, spawnVersion: 2, ...more }]),
    window: () => (game.renderWorldDinoSheet('dino_1'), `${page.sheetTitle.textContent} ${page.sheetSub.textContent} ${page.sheetBody.innerHTML}`),
  };
}

const hunt = (more: object = {}) => ({
  id: 'h1', kind: 'hunt', dinoId: 'dino_1', speciesId: 'stegosaurus', dinoLevel: 10, targetX: 20, targetY: 30, phase: 'marching_out', startedAt: T0, phaseEndsAt: T0 + MIN, ...more,
});
const wayHome = (victory: boolean) => ({ phase: 'marching_back', startedAt: T0 + MIN, phaseEndsAt: T0 + 2 * MIN, targetX: 20.000000000000004, outcome: { victory } });
const NEXT_DINO = { id: 'dino_1', kind: 'dino', xPct: 70, yPct: 80, speciesId: 'velociraptor', level: 4, busy: false };

test('Nach dem Sieg: Das offene Fenster bleibt beim besiegten Dino und schließt sich, sobald der Server den nächsten setzt', () => {
  const p = play();
  p.state.worldMarches.push(hunt());
  p.game.openWorldDinoSheet('dino_1');
  assert.match(p.window(), /Stegosaurus\S* · St\. 10 .*Hinmarsch/s);

  p.clock.now = T0 + MIN;
  Object.assign(p.state.worldMarches[0], wayHome(true));
  assert.match(p.window(), /Stegosaurus\S* · St\. 10 .*Sieg!/s);
  assert.doesNotMatch(p.window(), /data-hunt-launch/, 'erlegt, kein zweiter Trupp');

  p.fromServer(NEXT_DINO);
  assert.equal(p.game.sheet(), null, 'das Fenster zeigt nicht plötzlich einen anderen Dino');
});

test('Der nächste Dino mit derselben Kennung ist sofort jagbar, auch wenn der eigene Trupp noch heimläuft', () => {
  const p = play();
  p.state.worldMarches.push(hunt(wayHome(true)));
  p.fromServer(NEXT_DINO);
  assert.equal(p.game.getActiveMarchForDino('dino_1'), null, 'sonst steht auf der Karte „Rückmarsch“ bei einem Dino, bei dem nie jemand war');
  p.game.openWorldDinoSheet('dino_1');
  assert.match(p.window(), /Velociraptor\S* · St\. 4 .*X: 840, Y: 960.*data-hunt-launch/s);
  assert.doesNotMatch(p.window(), /Sieg!|kehrt/);
});

test('Nach einer Niederlage oder einem Rückruf ist derselbe Dino gleich wieder frei', () => {
  for (const more of [wayHome(false), { ...wayHome(false), outcome: null }]) {
    const p = play();
    p.state.worldMarches.push(hunt(more));
    assert.equal(p.game.getActiveMarchForDino('dino_1'), null);
    assert.match(p.window(), /Stegosaurus\S* · St\. 10 .*data-hunt-launch/s);
  }
});

test('Sammelstelle: belegt bis zum Ende des Sammelns, auf dem Heimweg wieder frei', () => {
  const p = play();
  const march = { id: 'g1', kind: 'gather', nodeId: 'stone_1', phase: 'marching_out' };
  p.state.worldMarches.push(march);
  for (const phase of ['marching_out', 'occupying', 'gathering']) {
    march.phase = phase;
    assert.equal(p.game.getActiveMarchForNode('stone_1'), march, phase);
  }
  march.phase = 'marching_back';
  assert.equal(p.game.getActiveMarchForNode('stone_1'), null);
  p.game.openNode('stone_1');
  p.fromServer({ id: 'stone_1', kind: 'node', xPct: 5, yPct: 5, resource: 'wood', level: 1, capacity: 500, remaining: 500 });
  assert.equal(p.game.sheet(), null, 'leer gesammelt und neu gesetzt: das Fenster gehört zur alten Stelle');
});
