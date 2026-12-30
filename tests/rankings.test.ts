import test from 'node:test';
import assert from 'node:assert/strict';
import { buildingsPower, gearShare, heroShare, playerPower, researchPower } from '../src/shared/powerRules.ts';
import { buildRankings, type RankingPlayer } from '../src/server/rankings.ts';
import { companionPower, sanitizeCompanions } from '../src/shared/companionRules.ts';
import { gearItemPower } from '../src/shared/combatPower.ts';
import { getVipRule } from '../src/shared/vipRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const skills = { pvp: [1, 1, 1], pve: [1, 1, 1] };
const hero = (level: number, extra: Record<string, unknown> = {}) =>
  ({ unlocked: true, level, stars: 1, starTier: 0, shards: 0, skills, ...extra });

const ledger = (over: Record<string, unknown> = {}): EconomyLedgerDTO =>
  ({ buildings: {}, ...over }) as unknown as EconomyLedgerDTO;

test('Kampfkraft rechnet wie die KK-Anzeige: Gebaeude, Barrikade, Truppenstufen, Forschung', () => {
  const buildings = { bonfire: { level: 3, workers: 0 }, lumber: { level: 2, workers: 1 }, barricade: { level: 2, workers: 0 } };
  const p = playerPower(
    ledger({
      buildings,
      troops: { tiers: { slinger: { 1: 10, 2: 10 }, clubman: {}, dinorider: {} } },
      research: { active: null, completed: ['flint', 'axes'] },
    })
  );
  const vip = 1 + getVipRule(0).troopPowerPct / 100;
  assert.equal(p.buildings, buildingsPower(buildings)); // Zahlen: tests/buildingPower.test.ts
  assert.equal(p.troops, Math.round((10 * 14 + 10 * 19) * vip));
  assert.equal(p.research, researchPower(['flint', 'axes']));
  assert.equal(p.total, p.buildings + p.troops + p.research);
});

test('Helden zaehlen samt Ausruestung, gesperrte nicht', () => {
  const item = { rarity: 'rare', level: 3 } as never;
  const p = playerPower(
    ledger({
      heroes: {
        rexar: hero(1, { equipped: { waffe: 'g1', ruestung: null, helm: null, amulett: null } }),
        mira: { ...hero(9), unlocked: false },
      },
      gear: { g1: item },
    })
  );
  assert.equal(p.heroes, heroShare(460)); // Zahlen: tests/heroResearchPower.test.ts
  assert.equal(p.heroGear, gearShare(gearItemPower(item)));
  assert.equal(p.total, p.heroes + p.heroGear);
});

test('Kampfkraft ist mindestens 100', () => {
  assert.equal(playerPower(ledger()).total, 100);
});

const player = (uid: string, over: Record<string, unknown>): RankingPlayer => ({ uid, name: `Stamm ${uid}`, ledger: ledger(over) });

const players = [
  player('a', {
    buildings: { bonfire: { level: 5, workers: 0 } },
    heroes: { rexar: hero(10) },
    exploration: { highestCleared: 2, idleSince: 0, battles: 2, wins: 2 },
  }),
  player('b', {
    buildings: { bonfire: { level: 9, workers: 0 } },
    heroes: { mira: hero(10), torv: hero(10), brak: hero(10) },
    exploration: { highestCleared: 7, idleSince: 0, battles: 7, wins: 7 },
  }),
  player('c', { buildings: { bonfire: { level: 1, workers: 0 } } }),
];

test('Listen sind absteigend sortiert und nennen den eigenen Platz', () => {
  const r = buildRankings({ players, alliances: [], viewerUid: 'c' });
  assert.deepEqual(r.bonfire.top.map((e) => e.id), ['b', 'a', 'c']);
  assert.deepEqual(r.exploration.top.map((e) => [e.id, e.value]), [['b', 7], ['a', 2]]);
  assert.equal(r.bonfire.own?.rank, 3);
  assert.equal(r.exploration.own, null);
  assert.equal(r.power.top.length, 3);
});

test('staerkster Held und gesamte Heldenkraft sind verschiedene Listen', () => {
  const r = buildRankings({ players, alliances: [], viewerUid: 'a' });
  assert.equal(r.hero.top[0].id, 'a');
  assert.equal(r.hero.top[0].heroId, 'rexar');
  assert.equal(r.heroTotal.top[0].id, 'b');
  assert.ok(r.heroTotal.top[0].value > r.hero.top[0].value);
  assert.equal(r.hero.top.some((e) => e.id === 'c'), false);
});

test('Begleiterkraft: stärkster einzelner und alle zusammen sind verschiedene Listen', () => {
  const pets = (own: Record<string, object>) => ({ companions: sanitizeCompanions({ pets: Object.fromEntries(Object.entries(own).map(([id, p]) => [id, { unlocked: true, ...p }])) }) });
  const owners = [
    player('eins', pets({ wolf: { level: 20, stars: 2 } })),
    player('viele', pets({ boar: { level: 15 }, wolf: { level: 15 }, raptor: { level: 15 }, bear: { level: 15 } })),
    player('keine', { companions: sanitizeCompanions({ pets: { mammoth: { unlocked: false, level: 30, fragments: 40 } } }) }),
    player('ohne', {}),
  ];
  const r = buildRankings({ players: owners, alliances: [], viewerUid: 'viele' });
  assert.deepEqual(r.companion.top.map((e) => [e.id, e.companionId]), [['eins', 'wolf'], ['viele', 'bear']]);
  assert.deepEqual(r.companionTotal.top.map((e) => e.id), ['viele', 'eins']);
  assert.equal(r.companion.top[0].value, companionPower('wolf', owners[0].ledger.companions!.pets.wolf));
  assert.equal(r.companionTotal.top[0].value, playerPower(owners[1].ledger).companions);
  assert.equal(playerPower(owners[1].ledger).total, r.companionTotal.top[0].value, 'zählt zur Gesamt-KK');
  assert.equal(r.companionTotal.own?.rank, 1);
  assert.equal(r.companion.own?.rank, 2);
});

test('Allianz-Kampfkraft ist die Summe der Mitglieder, eigene Allianz wird markiert', () => {
  const r = buildRankings({
    players,
    alliances: [
      { id: 'x', name: 'Klein', tag: 'KL', memberUids: ['c'] },
      { id: 'y', name: 'Gross', tag: 'GR', memberUids: ['a', 'b', 'unbekannt'] },
    ],
    viewerUid: 'c',
  });
  const sum = playerPower(players[0].ledger).total + playerPower(players[1].ledger).total;
  assert.deepEqual(r.alliance.top.map((e) => [e.id, e.value]), [['y', sum], ['x', playerPower(players[2].ledger).total]]);
  assert.equal(r.alliance.own?.id, 'x');
  assert.equal(r.power.top.find((e) => e.id === 'a')?.tag, 'GR');
});

test('nur die besten 50, der eigene Platz bleibt trotzdem sichtbar', () => {
  const many = Array.from({ length: 60 }, (_, i) =>
    player(`p${String(i).padStart(2, '0')}`, { buildings: { bonfire: { level: 60 - i, workers: 0 } } })
  );
  const r = buildRankings({ players: many, alliances: [], viewerUid: 'p55' });
  assert.equal(r.bonfire.top.length, 50);
  assert.equal(r.bonfire.own?.rank, 56);
});

test('nur der eigene Eintrag ist als eigener markiert', () => {
  const r = buildRankings({ players, alliances: [], viewerUid: 'a' });
  assert.equal(r.power.own?.self, true);
  assert.equal(r.power.top.filter((e) => e.self).length, 1);
});
