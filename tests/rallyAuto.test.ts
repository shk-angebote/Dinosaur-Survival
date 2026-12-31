/** Autobeitritt zu Rallyes: Einstellungen, Auswahl des Trupps und wer wann mitgeht. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { alreadyAfterBoss, autoSquad, countAutoSquads, planAutoJoins, type AutoCandidate } from '../src/server/rallyAuto.ts';
import { sanitizeLedger } from '../src/server/economyAuthority.ts';
import { RALLY_AUTO_DEFAULT, RALLY_AUTO_DELAY_MS, RALLY_AUTO_MS, rallyAutoKind, sanitizeRallyAuto } from '../src/shared/rallyAuto.ts';
import { createInitialHeroState } from '../src/shared/heroRules.ts';
import { marchCapacity } from '../src/shared/marchSize.ts';
import type { RallyDTO } from '../src/shared/rallyEngine.ts';

const NOW = 1_800_000_000_000;
const NONE = { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } };
const hero = (level: number) => ({ ...createInitialHeroState(), unlocked: true, level });
const ledger = (auto: object = {}, extra: object = {}) => ({
  troops: { tiers: { slinger: { 1: 100 }, clubman: { 1: 100 }, dinorider: { 1: 100 } }, jobs: {} }, vip: { points: 0 }, buildings: {}, inputs: { completedTechs: [] },
  heroes: { mira: hero(5), torv: hero(9), sera: hero(1), brak: hero(3), zara: createInitialHeroState() },
  rallyAuto: { ...RALLY_AUTO_DEFAULT, until: NOW + 1000, heroes: false, keepPct: 0, ...auto }, ...extra,
}) as any;
const rally = (extra: object = {}): RallyDTO => ({
  rallyId: 'r1', allianceId: 'a', leaderId: 'chef', status: 'gathering', createdAt: NOW - RALLY_AUTO_DELAY_MS, gatherEndsAt: NOW + 100_000, maxTroopCapacity: 20_000, currentTroopCount: 100,
  target: { targetId: 'b', targetName: 'Boss', type: 'dino_boss', icon: 'raptor', level: 1, power: 1, x: 0, y: 0 },
  participants: [{ playerId: 'chef', name: 'Chef', troops: { slinger: 100, rider: 0, clubber: 0 }, totalTroops: 100, power: 1000, joinedAt: NOW - 50_000, claimed: false }], ...extra,
}) as any;
const cand = (uid: string, l = ledger(), extra: object = {}): AutoCandidate => ({ uid, ledger: l, reserved: NONE, travelMs: 10_000, usedQueues: 0, maxQueues: 3, autoSquads: 0, ...extra });
const names = (r: RallyDTO, list: AutoCandidate[], now = NOW) => planAutoJoins(r, list, now).map((j) => j.uid);
const total = (t: { slinger: number; rider: number; clubber: number }) => t.slinger + t.rider + t.clubber;

test('Einstellungen: Unsinn wird zum Grundwert, die Zahl der Trupps bleibt zwischen 1 und 6', () => {
  assert.deepEqual(sanitizeRallyAuto(null), RALLY_AUTO_DEFAULT);
  assert.deepEqual(sanitizeRallyAuto({ until: 'x', boss: 1, dodo: false, maxSquads: 99, heroes: 'ja', keepPct: 33 }), { until: 0, boss: true, dodo: false, maxSquads: 6, heroes: true, keepPct: 25 });
  assert.equal(sanitizeRallyAuto({ maxSquads: -3 }).maxSquads, 1);
  assert.equal(sanitizeRallyAuto({ keepPct: 0 }).keepPct, 0);
});

test('Vulkan, Nester und Höhlen nie automatisch', () => {
  assert.deepEqual(['dino_boss', 'titan', 'dodo', 'volcano', 'nest'].map((type) => rallyAutoKind({ type } as any)), ['boss', 'boss', 'dodo', null, null]);
  assert.deepEqual(names(rally({ target: { type: 'volcano', power: 1 } }), [cand('a')]), []);
});

test('Befehl rally_auto: das Ende setzt der Server, ausschalten behält die Einstellungen', () => {
  const run = (l: any, rallyAuto: unknown): any => executeEconomyCommand(l, 'u1', { type: 'rally_auto', rallyAuto } as any, {} as any, NOW);
  const base = { ...ledger(), resources: { meat: 0, wood: 0, stone: 0, fur: 0 }, ember: 50, morale: 50, atMs: NOW, pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, rallyAuto: undefined };
  const on = run(base, { on: true, boss: true, dodo: false, maxSquads: 2, heroes: false, keepPct: 50, until: NOW * 2 });
  assert.equal(on.response.ok, true);
  assert.deepEqual(on.response.rallyAuto, { until: NOW + RALLY_AUTO_MS, boss: true, dodo: false, maxSquads: 2, heroes: false, keepPct: 50 });
  assert.deepEqual(sanitizeLedger(on.ledger)?.rallyAuto, on.ledger.rallyAuto);
  const off = run(on.ledger, { ...on.ledger.rallyAuto, on: false });
  assert.deepEqual(off.ledger.rallyAuto, { ...on.ledger.rallyAuto, until: 0 });
  assert.equal(run(base, { on: true, boss: false, dodo: false }).response.code, 'no_kind');
});

test('Trupp: der gewählte Anteil bleibt je Truppenart zu Hause, Gebundene zählen nicht als frei', () => {
  const troops = (auto: object, reserved: any = NONE, room = 9999) => autoSquad(ledger(auto), reserved, rally(), room, NOW)?.troops;
  assert.deepEqual(troops({}), { slinger: 100, rider: 100, clubber: 100 });
  assert.deepEqual(troops({ keepPct: 25 }), { slinger: 75, rider: 75, clubber: 75 });
  assert.deepEqual(troops({ keepPct: 50 }, { heroIds: [], troops: { slinger: 30, clubman: 60, dinorider: 0 } }), { slinger: 20, rider: 50, clubber: 0 });
  assert.deepEqual(troops({}, NONE, 120), { slinger: 0, rider: 100, clubber: 20 });
  assert.equal(troops({ keepPct: 50 }, { heroIds: [], troops: { slinger: 60, clubman: 60, dinorider: 60 } }), undefined);
});

test('Trupp: die drei stärksten freien Helden gehen mit und bestimmen die Größe', () => {
  const l = ledger({ heroes: true }, { troops: { tiers: { slinger: { 1: 9000 }, clubman: {}, dinorider: {} }, jobs: {} } });
  const squad = autoSquad(l, NONE, rally(), 99_999, NOW)!;
  assert.equal(squad.heroIds.length, 3);
  assert.equal(squad.heroIds.includes('zara'), false, 'nicht freigeschaltet');
  assert.equal(total(squad.troops), marchCapacity(squad.heroIds, l.heroes, () => false, 0));
  const without = autoSquad(l, { ...NONE, heroIds: [squad.heroIds[0]] }, rally(), 99_999, NOW)!;
  assert.equal(without.heroIds.includes(squad.heroIds[0]), false, 'schon unterwegs');
  assert.deepEqual(autoSquad(ledger({}, { troops: l.troops }), NONE, rally(), 99_999, NOW)!.heroIds, []);
});

test('Wer nicht darf, bleibt zu Hause', () => {
  assert.deepEqual(names(rally(), [cand('ja')]), ['ja']);
  for (const [why, c] of Object.entries({
    abgelaufen: cand('x', ledger({ until: NOW })), 'nie eingeschaltet': cand('x', ledger({}, { rallyAuto: undefined })), 'Art abgewählt': cand('x', ledger({ boss: false })),
    'kein Marschplatz': cand('x', ledger(), { usedQueues: 3 }), 'genug Trupps': cand('x', ledger(), { autoSquads: 1 }), 'zu weit weg': cand('x', ledger(), { travelMs: 100_000 }), 'schon dabei': cand('chef'),
  })) assert.deepEqual(names(rally(), [c]), [], why);
});

test('In den ersten 20 Sekunden und nach der Sammelzeit tritt niemand automatisch bei', () => {
  assert.deepEqual(names(rally(), [cand('a')], NOW - 1), []);
  assert.deepEqual(names(rally({ gatherEndsAt: NOW }), [cand('a', ledger(), { travelMs: 0 })]), []);
  assert.deepEqual(names(rally({ status: 'marching' }), [cand('a')]), []);
});

test('Boss: nur wenn alle zusammen stark genug sind, dann aber alle', () => {
  const one = autoSquad(ledger(), NONE, rally(), 9999, NOW)!.power;
  const at = (power: number) => rally({ target: { ...rally().target, power } });
  const both = [cand('a'), cand('b')];
  const need = (1000 + 2 * one) / 1.05;
  assert.deepEqual(names(at(Math.floor(need)), both), ['a', 'b']);
  assert.deepEqual(names(at(Math.ceil(need) + 1), both), []);
  assert.deepEqual(names(at(Math.floor(need)), [cand('a')]), []);
  // Wer zu spät kommt, kämpft nicht mit und zählt deshalb nicht
  const late = at(Math.floor(need));
  late.participants.push({ ...late.participants[0], playerId: 'spät', power: 1e9, joinedAt: NOW, travelMs: 200_000 });
  assert.deepEqual(names(late, [cand('a')]), []);
  // Beim Dodo zählt jeder Schaden
  assert.deepEqual(names(rally({ target: { type: 'dodo', power: 1e12 } }), [cand('a')]), ['a']);
});

test('Die Rallye wird nie überfüllt, die Stärksten haben Vorrang', () => {
  const big = cand('stark', ledger({}, { troops: { tiers: { slinger: { 5: 300 }, clubman: {}, dinorider: {} }, jobs: {} } }));
  const joins = planAutoJoins(rally({ maxTroopCapacity: 500 }), [cand('a'), big, cand('b')], NOW);
  assert.deepEqual(joins.map((j) => [j.uid, total(j.squad.troops)]), [['stark', 300], ['a', 100]]);
});

test('Automatische Trupps zählen, bis sie zu Hause sind', () => {
  const p = (extra: object) => ({ participants: [{ playerId: 'a', ...extra }] }) as any;
  assert.equal(countAutoSquads([p({ auto: true }), p({ auto: true, claimed: true }), p({}), p({ auto: true })], 'a'), 2);
});

test('Kein zweiter Trupp gegen denselben Boss, nach dem Kampf aber wieder', () => {
  const other = (extra: object = {}) => rally({ rallyId: 'r2', bossSpawn: 3, participants: [{ ...rally().participants[0], playerId: 'a' }], ...extra });
  const now = rally({ bossSpawn: 3 });
  assert.equal(alreadyAfterBoss([now, other()], now, 'a'), true);
  assert.equal(alreadyAfterBoss([now, other({ status: 'marching' })], now, 'a'), true);
  assert.equal(alreadyAfterBoss([now, other({ status: 'resolved' })], now, 'a'), false);
  assert.equal(alreadyAfterBoss([now, other({ bossSpawn: 2 })], now, 'a'), false, 'der vorige Boss an dieser Stelle');
  assert.equal(alreadyAfterBoss([now, other()], now, 'b'), false);
});

test('Server: beide Wege treten über dieselbe Funktion bei, der Zeitgeber läuft', () => {
  const src = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.equal(src.split('addToRally(').length, 4);
  assert.match(src, /setInterval\(\(\) => autoJoinRallies\(Date\.now\(\)\), 3000\)/);
  assert.match(src, /'rally_auto',/);
  assert.match(src, /getMaxMarchQueuesForBonfire\(.*\) \+ getVipRule\(.*\)\.extraMarchSlot/, 'der VIP-Marschplatz zählt mit');
  assert.match(src, /kind === 'boss' && alreadyAfterBoss\(/);
});
