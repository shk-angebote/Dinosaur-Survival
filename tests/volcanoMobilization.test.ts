import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fitTroops, troopSliderMax } from '../src/shared/marchSize.ts';
import { fn } from './fixtures/gameRuntime.ts';

/** Mobilmachung zum Vulkan (28.12.2026): Das Fenster zeigte alle Soldaten im Dorf, los ging nur ein Bruchteil davon. */
type Troops = Record<'slinger' | 'clubman' | 'dinorider', number>;
const sum = (t: Troops) => t.slinger + t.clubman + t.dinorider;

function village(opts: { troops: Troops; heroIds?: string[]; limit?: number; slots?: number; marching?: unknown }) {
  const heroes = Object.fromEntries(['rexar', 'aurelia', 'krag'].map((id) => [id, { unlocked: true }]));
  const code = ['getVolcanoMobilizationSnapshot', 'ensureVolcanoMobilizationState', 'syncVolcanoDraftToState', 'hydrateVolcanoDraftFromState', 'fillVolcanoDraftAllTroops', 'adjustVolcanoDraftTroop', 'setVolcanoDraftTroopMax'].map(fn).join('\n');
  const limitCalls: string[][] = [];
  const env = {
    state: { troops: opts.troops, heroes, volcanoMobilization: undefined },
    volcanoDraft: { heroIds: [...(opts.heroIds ?? [])], troops: { slinger: 0, clubman: 0, dinorider: 0 } },
    TROOP_DEFS: { slinger: {}, clubman: {}, dinorider: {} },
    HEROES_LIST: Object.keys(heroes).map((id) => ({ id, name: id.toUpperCase() })),
    openSheet: null,
    SoundFX: { play: () => {} },
    fitTroops,
    getVolcanoState: () => ({ phase: 'battle' }),
    getVolcanoDraftLimit: (_v: unknown, ids: string[]) => { limitCalls.push(ids); return opts.limit ?? 4165; },
    getVolcanoHeroSlots: () => opts.slots ?? 3,
    getAvailableTroopCount: (t: keyof Troops) => opts.troops[t],
    getVolcanoGarrisonSnapshot: () => null,
    getTotalInjuredTroops: () => 0,
    getActiveMarchForVolcano: () => opts.marching ?? null,
    getDeployedHeroIds: () => new Set(),
    getAutoPickedVolcanoHeroes: () => ['rexar', 'aurelia', 'krag'],
    computeGatherSquadPower: (ids: string[], t: Troops) => ({ total: ids.length * 1000 + sum(t) }),
    saveState: () => {}, renderSheet: () => {}, emitSnapshot: () => {},
  };
  const api = new Function(...Object.keys(env), `${code}
    return { snapshot: getVolcanoMobilizationSnapshot, fill: fillVolcanoDraftAllTroops, adjust: adjustVolcanoDraftTroop, max: setVolcanoDraftTroopMax };`)(...Object.values(env));
  return { ...api, state: env.state, limitCalls } as {
    snapshot(): { assignedTotal: number; assignableTotal: number; assignedTroops: Troops; squadPower: number; assignedHeroNames: string[]; status: string };
    fill(): void; adjust(t: string, d: number): void; max(t: string): void;
    state: { volcanoMobilization?: { troops: Troops } }; limitCalls: string[][];
  };
}
const many: Troops = { slinger: 5000, clubman: 6750, dinorider: 6000 };

test('„Alle zuweisen“ nimmt nur so viele Soldaten, wie die Helden führen, und zeigt deren Kampfkraft', () => {
  const v = village({ troops: many });
  v.fill();
  const s = v.snapshot();
  assert.equal(s.assignedTotal, 4165);
  assert.equal(s.assignableTotal, 4165, 'im Fenster steht „4.165 / 4.165“, der Knopf ist fertig');
  assert.deepEqual(s.assignedTroops, { slinger: 0, clubman: 0, dinorider: 4165 }, 'die stärksten zuerst, wie in jedem Trupp');
  assert.equal(s.squadPower, 3 * 1000 + 4165);
  assert.equal(sum(v.state.volcanoMobilization!.troops), 4165, 'auch gemerkt wird nur der echte Trupp');
  assert.deepEqual(v.limitCalls.at(-1), ['rexar', 'aurelia', 'krag'], 'die Grenze gilt für die gewählten Helden');
});

test('Weniger wegnehmen wirkt sofort, statt an einer versteckten Zahl zu ziehen', () => {
  const v = village({ troops: many });
  v.fill();
  v.adjust('dinorider', -100);
  assert.equal(v.snapshot().assignedTroops.dinorider, 4065);
  v.max('slinger');
  assert.equal(v.snapshot().assignedTotal, 4165);
});

test('Ein alter, zu großer Trupp aus dem Spielstand wird richtig angezeigt', () => {
  const v = village({ troops: many, limit: 300, slots: 1 });
  Object.assign(v.state, { volcanoMobilization: { configured: true, heroIds: ['rexar', 'krag'], troops: { ...many } } });
  const s = v.snapshot();
  assert.equal(s.assignedTotal, 300);
  assert.deepEqual(s.assignedHeroNames, ['REXAR'], 'in der eigenen Besatzung ist nur noch ein Platz frei');
  assert.equal(s.squadPower, 1300);
});

test('Ein kleiner Trupp bleibt, wie er gewählt ist', () => {
  const v = village({ troops: { slinger: 40, clubman: 30, dinorider: 20 } });
  v.fill();
  assert.deepEqual(v.snapshot().assignedTroops, { slinger: 40, clubman: 30, dinorider: 20 });
  assert.equal(v.snapshot().assignableTotal, 90);
});

test('Schieberegler: geht bis zu dem, was noch in den Trupp passt', () => {
  assert.equal(troopSliderMax(5000, 0, 0, 4165), 4165);
  assert.equal(troopSliderMax(5000, 1000, 4000, 4165), 1165, 'eigene Auswahl plus die 165 freien Plätze');
  assert.equal(troopSliderMax(5000, 4165, 4165, 4165), 4165);
  assert.equal(troopSliderMax(40, 10, 4165, 4165), 10, 'voller Trupp: nur noch weniger');
  assert.equal(troopSliderMax(40, 10, 20, 4165), 40);
  assert.equal(troopSliderMax(0, 0, 0, 4165), 0);
  const v = village({ troops: many });
  v.adjust('slinger', troopSliderMax(many.slinger, 0, 0, 4165));
  assert.deepEqual(v.snapshot().assignedTroops, { slinger: 4165, clubman: 0, dinorider: 0 }, 'in einem Zug statt 4165-mal tippen');
});

test('Beide Vulkan-Fenster haben den Schieberegler', () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  assert.match(read('src/components/VolcanoStatusWidget.tsx'), /<VolcanoTroopSlider/);
  const runtime = read('src/game/gameRuntime.js');
  assert.match(runtime, /type="range"[^>]*data-volcano-troop-range=/);
  assert.equal(runtime.split("closest('[data-volcano-troop-range]')").length - 1, 2, 'beim Ziehen und beim Loslassen');
});
