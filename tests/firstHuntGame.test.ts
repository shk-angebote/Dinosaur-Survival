/** Die erste Jagd im Spiel: Welchen Dino das Einsteiger-Ziel öffnet, wann es geschafft ist und wann das Jagdfenster warnt. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { huntWarningHtml } from '../src/game/huntWarning.ts';
import * as Battle from '../src/game/worldHuntAndCombat.js';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { pickHuntTarget } from '../src/shared/huntRules.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { fitTroops } from '../src/shared/marchSize.ts';
import { MISSIONS } from '../src/shared/missionRules.ts';
import { TROOP_RULES, type TroopType } from '../src/shared/troopRules.ts';
import { isPointOpen } from '../src/shared/worldZones.ts';
import { NO_COMPANION, fn, source } from './fixtures/gameRuntime.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const TROOPS: TroopType[] = ['slinger', 'clubman', 'dinorider'];
const FUNCTIONS = [
  'getWorldDinoState', 'getDinoPos', 'isInFog', 'computeHuntSquadPower', 'initHuntDraft', 'cleanHuntDraft',
  'getBestiaryEntry', 'recordBestiaryHunt', 'recordBestiaryDiscovery', 'countHuntsWon', 'findMissionDino', 'openMissionDino',
];
const CODE = `let huntDraft = null;\n${FUNCTIONS.map(fn).join('')}\nreturn { ${FUNCTIONS.join(', ')} };`;

/** Ein Dorf links oben im Startgebiet. Je Dino: Art, Stufe, Feld auf der Karte (von 1200) und Besonderheiten. */
function play(troops: Partial<Record<TroopType, number>>, list: [string, number, number, number, object?][]) {
  const dinos = list.map(([speciesId, level, gx, gy, more], i) => ({ id: `dino_${i + 1}`, speciesId, defaultLevel: level, xPct: gx / 12, yPct: gy / 12, more }));
  const state: any = {
    troops: { slinger: 0, clubman: 0, dinorider: 0, ...troops }, heroes: {}, worldMarches: [], bestiary: {},
    worldDinos: Object.fromEntries(dinos.map((d) => [d.id, { xPct: d.xPct, yPct: d.yPct, speciesId: d.speciesId, level: d.defaultLevel, respawnAt: 0, ...d.more }])),
  };
  const seen: unknown[] = [];
  const env: Record<string, unknown> = {
    ...NO_COMPANION, state, gameNow: () => T0, WORLD_DINOS: dinos, WORLD_GRID_COLS: 1200, WORLD_GRID_ROWS: 1200, DINO_SPECIES, getDinoCombatPower, pickHuntTarget, fitTroops,
    isPointOpen, worldZones: { phase: 1 }, calcHuntSquadPower: (Battle as any).calcHuntSquadPower, getDinoSpecies: (Battle as any).getDinoSpecies,
    getWorldDinoDef: (id: string) => dinos.find((d) => d.id === id), HEROES_LIST: [], getHeroPower: () => 0, getTroopBonusPct: () => 0,
    TROOP_DEFS: Object.fromEntries(TROOPS.map((id) => [id, { id, powerPerUnit: TROOP_RULES[id].powerPerUnit }])),
    getDeployedHeroIds: () => new Set(), getAvailableTroopCount: (tk: TroopType) => state.troops[tk], getDraftMarchLimit: () => 100,
    getWorldMarchTravelSec: (pos: any) => (Battle as any).calcWorldMarchTravelSec({ targetPos: pos, homePos: { xPct: 5, yPct: 5 } }),
    switchTab: (tab: string) => seen.push(tab), centerWorldMapOn: (x: number, y: number) => seen.push([Math.round(x * 12), Math.round(y * 12)]),
    openWorldDinoSheet: (id: string) => seen.push(id), SoundFX: { play: () => {} }, setTimeout: (f: () => void) => f(), WORLD_CAM_DEFAULT_ZOOM: 1,
  };
  const game: any = new Function(...Object.keys(env), CODE)(...Object.values(env));
  return { state, game, open: () => { seen.length = 0; game.openMissionDino(); return [...seen]; } };
}

test('Das Ziel öffnet das Fenster des nächsten Dinos, den zehn Dinoreiter sicher besiegen', () => {
  const p = play({ dinorider: 10 }, [
    ['velociraptor', 3, 80, 80], ['compsognathus', 1, 150, 400], ['compsognathus', 1, 150, 150], ['compsognathus', 2, 90, 90],
  ]);
  assert.deepEqual(p.open(), ['worldmap', [150, 150], 'dino_3']);
});

test('Es zählen nur so viele Soldaten, wie auf einen Marsch passen', () => {
  // 1000 Dinoreiter besiegen Stufe 2 ohne Verluste, die 100 auf dem Marsch nicht
  const p = play({ dinorider: 1000 }, [['compsognathus', 2, 80, 80], ['compsognathus', 1, 150, 150]]);
  assert.equal(p.game.findMissionDino(), 'dino_2');
});

test('Besetzte, erlegte und im Nebel stehende Dinos werden übergangen', () => {
  const p = play({ dinorider: 10 }, [
    ['compsognathus', 1, 80, 80, { busy: true }], ['compsognathus', 1, 90, 90, { respawnAt: T0 + 1000 }], ['compsognathus', 1, 400, 400], ['compsognathus', 1, 120, 700],
  ]);
  assert.equal(p.game.findMissionDino(), 'dino_4');
});

test('Reichen die Soldaten für keinen Dino, öffnet sich der schwächste, auch ganz ohne Soldaten', () => {
  const list: Parameters<typeof play>[1] = [['velociraptor', 3, 80, 80], ['compsognathus', 1, 150, 400]];
  assert.equal(play({ slinger: 10 }, list).game.findMissionDino(), 'dino_2');
  assert.equal(play({}, list).game.findMissionDino(), 'dino_2');
});

test('Ist der Jagdtrupp schon unterwegs, öffnet sich sein Ziel. Ohne freien Dino öffnet sich nur die Karte', () => {
  const p = play({ dinorider: 10 }, [['compsognathus', 1, 80, 80], ['velociraptor', 3, 300, 100, { busy: true }]]);
  p.state.worldMarches = [{ kind: 'gather', nodeId: 'node_1' }, { kind: 'hunt', dinoId: 'dino_2' }];
  assert.deepEqual(p.open(), ['worldmap', [300, 100], 'dino_2']);
  assert.deepEqual(play({ dinorider: 10 }, [['compsognathus', 1, 80, 80, { busy: true }]]).open(), ['worldmap']);
});

test('Für das Ziel zählen nur Siege', () => {
  const { game } = play({}, []);
  assert.equal(game.countHuntsWon(), 0);
  game.recordBestiaryDiscovery('compsognathus');
  assert.equal(game.countHuntsWon(), 0, 'verlorene Jagd: Art entdeckt, aber nicht erjagt');
  game.recordBestiaryHunt('compsognathus', 1);
  game.recordBestiaryHunt('velociraptor', 3);
  assert.equal(game.countHuntsWon(), 2);
  assert.ok(source.includes('huntsWon: countHuntsWon(),'), 'so bekommt es die Führung');
});

const fmtNum = (n: number) => new Function(`${fn('fmtNum')} return fmtNum(${n});`)();
/** Die Warnung als Zeilen, so wie sie zu lesen ist. */
const warning = (squad: number, dino: number) => (huntWarningHtml(squad, dino, fmtNum).match(/>[^<>]*[^<>\s][^<>]*</g) ?? []).map((t) => t.slice(1, -1).trim()).filter((t) => t.length > 1);

test('Das Jagdfenster warnt, sobald der Sieg nicht mehr sicher ist', () => {
  assert.deepEqual(warning(420, 300), []);
  assert.deepEqual(warning(300, 300), []);
  const defeat = 'Bei einer Niederlage verlierst du bis zu ein Viertel deiner Soldaten, mindestens einen.';
  assert.deepEqual(warning(299, 300), ['Dieser Dino ist stärker als dein Trupp.', 'Dir fehlen 1 Kampfkraft.', defeat]);
  assert.deepEqual(warning(140, 300), ['Dieser Dino ist 2-mal so stark wie dein Trupp.', 'Dir fehlen 160 Kampfkraft.', defeat]);
  assert.deepEqual(warning(14, 1_502_000)[0], 'Dieser Dino ist 107,3k-mal so stark wie dein Trupp.');
  assert.deepEqual(warning(0, 300)[0], 'Dieser Dino ist 300-mal so stark wie dein Trupp.');
});

test('Warnung und Ziel gibt es in allen 8 Sprachen', () => {
  const texts = [...warning(299, 300), ...warning(140, 300), ...warning(14, 1_502_000), MISSIONS.find((m) => m.id === 'first_hunt')!.text];
  for (const lang of ['en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) {
    for (const text of texts) assert.notEqual(tm(text, lang), text, `${lang}: ${text}`);
  }
});

test('Das Jagdfenster zeigt die Warnung mit den Werten des gewählten Trupps, sobald Soldaten gewählt sind', () => {
  assert.ok(fn('renderWorldDinoSheet').includes("${totalSelectedSoldiers > 0 ? huntWarningHtml(squadInfo.total, dinoPower, fmtNum) : ''}"));
});
