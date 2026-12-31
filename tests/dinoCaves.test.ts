/** Kammern der Dino-Höhlen: Bewohner, Beute und die Rechnung Kammer für Kammer. Beute wie im Entwurf, Stärken seit 0.32.0 passend zu den großen Märschen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CHAMBER_COUNT, chamberAt, chamberLoot, chamberPower, clearedChambers, delveChance, delveLoot, delveWounded, planDelve,
} from '../src/shared/dinoCaves.ts';
import { CAVE_SPOTS } from '../src/shared/caveSpots.ts';
import { getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { AMETHYST_LARGE_XP } from '../src/shared/gearRules.ts';
import { NEW_INVENTORY_ITEM_DEFS } from '../src/shared/giftCodeStore.ts';

const ALL = Array.from({ length: 10 }, (_, i) => i + 1);

test('Zehn Kammern mit denselben Dinos und Stärken wie auf der Karte, 5 und 10 sind Schatzkammern', () => {
  assert.equal(CHAMBER_COUNT, 10);
  const table = [
    ['velociraptor', 3, 90], ['velociraptor', 4, 206], ['velociraptor', 5, 343], ['dilophosaurus', 6, 570], ['dilophosaurus', 8, 1175],
    ['stegosaurus', 9, 1702], ['stegosaurus', 11, 2898], ['triceratops', 13, 4881], ['triceratops', 16, 8643], ['ankylosaurus', 19, 14893],
  ];
  for (const n of ALL) {
    const { species, level, treasure } = chamberAt(n);
    assert.deepEqual([species.id, level, Math.round(chamberPower(n) / 1000)], table[n - 1]);
    assert.equal(chamberPower(n), getDinoCombatPower(species, level));
    assert.ok(level >= species.levelRange[0] && level <= species.levelRange[1], `Kammer ${n}: Diese Stufe gibt es auf der Karte`);
    assert.equal(treasure, n === 5 || n === 10);
  }
});

test('Testschalter CAVE_EASY: ein Hundertstel der Stärke, wie bei den Wächtern', () => {
  assert.deepEqual([chamberPower(1, true), chamberPower(10, true)], [900, Math.round(chamberPower(10) / 100)]);
});

test('Beute jeder Kammer', () => {
  const [A, K, B, L, G, E, P, Q, H, M25, M50] = [
    'amethystLarge', 'gearChest', 'hero_shard_rare', 'hero_shard_epic', 'hero_shard_legendary', 'pvePaint', 'pvpPaint',
    'speedup15m', 'speedup_general_1h', 'march_boost_25', 'march_boost_50',
  ];
  const table: Record<string, Record<string, number>[]> = {
    cave_north: [{ [A]: 2 }, { [A]: 2 }, { [A]: 3 }, { [A]: 3 }, { [K]: 4 }, { [A]: 5 }, { [K]: 4 }, { [A]: 8 }, { [K]: 6 }, { [K]: 10 }],
    cave_south: [{ [B]: 5 }, { [B]: 5 }, { [B]: 5 }, { [B]: 5 }, { [L]: 3 }, { [L]: 4 }, { [L]: 5 }, { [G]: 1 }, { [G]: 1 }, { [G]: 3 }],
    cave_west: [{ [E]: 5 }, { [P]: 5 }, { [E]: 6 }, { [P]: 6 }, { [E]: 6, [P]: 6 }, { [E]: 8 }, { [P]: 8 }, { [E]: 10 }, { [P]: 10 }, { [E]: 15, [P]: 15 }],
    cave_east: [{ [Q]: 2 }, { [Q]: 2 }, { [H]: 1 }, { [H]: 1 }, { [H]: 1 }, { [M25]: 1 }, { [H]: 1 }, { [M50]: 1 }, { [H]: 2 }, { [H]: 3 }],
  };
  assert.deepEqual(Object.keys(table), CAVE_SPOTS.map((s) => s.id));
  for (const [caveId, rows] of Object.entries(table)) {
    for (const n of ALL) {
      const bones = n === 5 ? { goldenBones: 1 } : n === 10 ? { goldenBones: 2 } : {};
      assert.deepEqual(chamberLoot(caveId, n), { ...rows[n - 1], ...bones }, `${caveId}, Kammer ${n}`);
    }
  }
});

test('Beute eines Zugs und einer ganzen Woche: die Summen aus dem Entwurf', () => {
  assert.deepEqual(delveLoot('cave_west', 6, 7), { pvePaint: 8, pvpPaint: 8 });
  assert.deepEqual(delveLoot('cave_north', 5, 5), { gearChest: 4, goldenBones: 1 });
  const week = (caveId: string, to: number) => {
    const loot = delveLoot(caveId, 1, to);
    return (id: string) => loot[id] ?? 0;
  };
  const sums = [3, 6, 8, 10].map((to) => {
    const [n, s, w, e] = CAVE_SPOTS.map((c) => week(c.id, to));
    return {
      xp: n('amethystLarge') * AMETHYST_LARGE_XP, chests: n('gearChest'),
      shards: [s('hero_shard_rare'), s('hero_shard_epic'), s('hero_shard_legendary')],
      paint: w('pvePaint') + w('pvpPaint'),
      hours: e('speedup15m') / 4 + e('speedup_general_1h'), boosts: e('march_boost_25') + e('march_boost_50'),
      bones: n('goldenBones'),
    };
  });
  assert.deepEqual(sums, [
    { xp: 700, chests: 0, shards: [15, 0, 0], paint: 16, hours: 2, boosts: 0, bones: 0 },
    { xp: 1500, chests: 4, shards: [20, 7, 0], paint: 42, hours: 4, boosts: 1, bones: 1 },
    { xp: 2300, chests: 8, shards: [20, 12, 1], paint: 60, hours: 5, boosts: 2, bones: 1 },
    { xp: 2300, chests: 24, shards: [20, 12, 5], paint: 100, hours: 10, boosts: 2, bones: 3 },
  ]);
});

test('Jeder Gegenstand der Beute ist im Rucksack bekannt', () => {
  const game = readFileSync(new URL('../src/game/gameRuntime.js', import.meta.url), 'utf8');
  const bag = game.slice(game.indexOf('const INVENTORY_ITEMS = ['));
  const known = (id: string) => NEW_INVENTORY_ITEM_DEFS.some((d) => d.id === id) || bag.includes(`id: '${id}'`);
  const ids = new Set(CAVE_SPOTS.flatMap((c) => Object.keys(delveLoot(c.id, 1, 10))));
  assert.equal(ids.size, 12);
  for (const id of ids) assert.ok(known(id), id);
});

test('Chance: gleich stark ist sicher, halb so stark aussichtslos, dazwischen gleichmäßig', () => {
  assert.deepEqual([0, 0.4, 0.5, 0.75, 1, 1.2, 9].map(delveChance), [0, 0, 0, 0.5, 1, 1, 1]);
  assert.ok(Math.abs(delveChance(0.6) - 0.2) < 1e-9);
});

/** Trupp mit festem Heldenanteil; der Anteil der Truppen schrumpft mit den Soldaten, die noch stehen. */
const squad = (hero: number, troop: number, soldiers = 1_000_000) => ({
  troops: { slinger: soldiers, clubman: 0, dinorider: 0 },
  powerOf: (t: { slinger: number }) => hero + (troop * t.slinger) / soldiers,
  lossFactor: 1,
});
const percent = (chance: number) => Math.round(chance * 100);

/** Volle Märsche nach zwei Ausbildungsrunden aller drei Kasernen, der Heldenanteil wie bei den Beispielen aus dem Entwurf. */
test('So weit kommen die Beispiel-Trupps', () => {
  const samples: [string, number, number, number, number | null][] = [
    ['Signalfeuer 6', 216_000 * 0.05, 216_000 * 0.95, 2, 14],
    ['Signalfeuer 10', 882_000 * 0.12, 882_000 * 0.88, 4, 50],
    ['Signalfeuer 15', 3_980_000 * 0.18, 3_980_000 * 0.82, 7, 63],
    ['Signalfeuer 20', 10_200_000 * 0.24, 10_200_000 * 0.76, 9, 31],
    ['voll ausgebaut', 32_000_000 * 0.36, 32_000_000 * 0.64, 10, null],
  ];
  for (const [name, hero, troop, safe, next] of samples) {
    const steps = planDelve({ from: 1, to: 10, ...squad(hero, troop) });
    const risky = steps.findIndex((s) => s.chance < 1);
    assert.deepEqual([risky < 0 ? 10 : risky, risky < 0 ? null : percent(steps[risky].chance)], [safe, next], name);
  }
});

test('Beispiel aus dem Fenster: Kammer 6 und 7 mit 4.400 Soldaten', () => {
  const steps = planDelve({ from: 6, to: 7, ...squad(383_000, 1_712_000, 4400) });
  assert.deepEqual(steps.map((s) => [s.chamber, Math.round(s.power / 1000), percent(s.chance)]), [[6, 1702, 100], [7, 2898, 40]]);
  assert.equal(Math.round((4400 - steps[1].standing.slinger) / 10) * 10, 1050, 'etwa 1.050 Verwundete');
});

test('Verwundete fehlen in der nächsten Kammer, die Helden kämpfen mit voller Kraft weiter', () => {
  const steps = planDelve({ from: 1, to: 3, ...squad(110_000, 110_000, 10_000) });
  assert.equal(steps[0].squadPower, 220_000);
  assert.equal(steps[0].standing.slinger, 10_000, 'Kammer 1: deutlich stärker, niemand verwundet');
  assert.equal(steps[1].squadPower, 220_000);
  const hurt = Math.floor(10_000 * (1.35 - 220_000 / chamberPower(2)) * 0.32);
  assert.ok(hurt > 800 && hurt < 1000, String(hurt));
  assert.equal(steps[1].standing.slinger, 10_000 - hurt);
  assert.equal(steps[2].squadPower, 110_000 + 11 * (10_000 - hurt));
  assert.ok(steps[2].standing.slinger < 10_000 - hurt);
});

test('Verwundete: ab dem 1,35-Fachen keine, bei gleicher Stärke jeder neunte, nie mehr als 22 %', () => {
  const lost = (ratio: number, lossFactor = 1) => {
    const [step] = planDelve({ from: 4, to: 4, ...squad(ratio * chamberPower(4), 0, 10_000), lossFactor });
    return 10_000 - step.standing.slinger;
  };
  assert.deepEqual([lost(2), lost(1.35), lost(1), lost(0.6), lost(0.51)], [0, 0, 1120, 2200, 2200]);
  assert.equal(lost(1, 0.7), 784, 'Forschung Schildwall: 30 % weniger');
});

test('Verwundete des ganzen Zugs: beim Sieg wer liegen blieb, beim Scheitern mindestens jeder Vierte', () => {
  const troops = { slinger: 1000, clubman: 10, dinorider: 3 };
  const standing = { slinger: 900, clubman: 10, dinorider: 3 };
  assert.deepEqual(delveWounded(troops, standing, true, 1), { slinger: 100, clubman: 0, dinorider: 0 });
  assert.deepEqual(delveWounded(troops, standing, false, 1), { slinger: 250, clubman: 2, dinorider: 0 });
  assert.deepEqual(delveWounded(troops, { ...standing, slinger: 600 }, false, 1), { slinger: 400, clubman: 2, dinorider: 0 }, 'vorher lagen schon mehr');
  assert.deepEqual(delveWounded(troops, troops, false, 0.7), { slinger: 175, clubman: 1, dinorider: 0 }, 'Forschung Schildwall');
});

test('Jede Truppenart für sich, und die Rechnung kennt den Bewohner für den Rollenvorteil', () => {
  const seen: string[] = [];
  const [step] = planDelve({
    from: 4, to: 6, troops: { slinger: 100, clubman: 0, dinorider: 1 }, lossFactor: 1,
    powerOf: (_troops, species) => { seen.push(species.counterRole); return 570_000; },
  });
  assert.deepEqual(step.standing, { slinger: 89, clubman: 0, dinorider: 1 });
  assert.deepEqual(seen, ['Fernkampf', 'Fernkampf', 'Fernkampf']);
  const roles = ALL.map((n) => chamberAt(n).species.counterRole);
  assert.deepEqual([...new Set(roles)], ['Tank', 'Fernkampf', 'Nahkampf']);
});

test('Leichter Testmodus: dieselbe Rechnung gegen ein Hundertstel der Stärke', () => {
  const [step] = planDelve({ from: 1, to: 1, ...squad(0, 900, 40), easy: true });
  assert.deepEqual([step.power, step.squadPower, step.chance], [900, 900, 1]);
});

test('Kammerstand: gilt nur für diese Höhle und nur bis zum nächsten Kampf', () => {
  const FIGHT = Date.UTC(2027, 0, 1, 19);
  const progress = { cave_west: { fight: FIGHT, cleared: 4 } };
  assert.equal(clearedChambers(progress, 'cave_west', FIGHT), 4);
  assert.equal(clearedChambers(progress, 'cave_west', FIGHT + 7 * 24 * 60 * 60_000), 0, 'neue Woche: wieder bewohnt');
  assert.equal(clearedChambers(progress, 'cave_east', FIGHT), 0);
  assert.equal(clearedChambers(undefined, 'cave_west', FIGHT), 0);
});
