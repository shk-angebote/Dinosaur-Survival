import test from 'node:test';
import assert from 'node:assert/strict';
import { awardCaves, caveGuardianPower, caveLimit, caveRefusal, caveWindow, testCaveWindow, type CaveClaim } from '../src/shared/caveBattle.ts';
import { CAVE_AREAS, CAVE_SPOTS, isCaveId } from '../src/shared/caveSpots.ts';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { SECOND_ZONE_AFTER_DAYS, zoneStatus } from '../src/shared/worldZones.ts';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const WEEK = 7 * DAY;
const FRIDAY = Date.UTC(2027, 0, 1, 19); // 20 Uhr deutscher Winterzeit
const always = () => true;
const fight = (startsAt: number) => ({ startsAt, endsAt: startsAt + 30 * MIN });

test('Vier Höhlen: Kennung, Name und Mitte passen zu den Flächen auf der Karte', () => {
  assert.deepEqual(CAVE_SPOTS, [
    { id: 'cave_north', name: 'Dino-Höhle Nord', x: 600, y: 240 },
    { id: 'cave_south', name: 'Dino-Höhle Süd', x: 600, y: 960 },
    { id: 'cave_west', name: 'Dino-Höhle West', x: 240, y: 600 },
    { id: 'cave_east', name: 'Dino-Höhle Ost', x: 960, y: 600 },
  ]);
  CAVE_AREAS.forEach((a, i) => assert.deepEqual([(a.x1 + a.x2) / 2, (a.y1 + a.y2) / 2], [CAVE_SPOTS[i].x, CAVE_SPOTS[i].y]));
  assert.ok(isCaveId('cave_west'));
  for (const id of ['volcano', 'nest_1', 'cave_', 'toString', '__proto__', undefined, 5]) assert.equal(isCaveId(id), false, String(id));
});

test('Kampf: jeden Freitag von 19:00 bis 19:30 Uhr Weltzeit, auf die Millisekunde', () => {
  assert.equal(new Date(FRIDAY).getUTCDay(), 5);
  assert.deepEqual(caveWindow(FRIDAY - 1, always), fight(FRIDAY));
  assert.deepEqual(caveWindow(FRIDAY, always), fight(FRIDAY));
  assert.deepEqual(caveWindow(FRIDAY + 30 * MIN - 1, always), fight(FRIDAY));
  assert.deepEqual(caveWindow(FRIDAY + 30 * MIN, always), fight(FRIDAY + WEEK));
  assert.deepEqual(caveWindow(FRIDAY - 6 * DAY, always), fight(FRIDAY));
});

test('Der erste Kampf ist am ersten Freitag, an dem das 2. Gebiet offen ist', () => {
  const world = (opensAt: number) => (t: number) => zoneStatus(opensAt - SECOND_ZONE_AFTER_DAYS * DAY, t).phase >= 2;
  const today = Date.UTC(2026, 11, 25, 12);
  assert.equal(caveWindow(today, world(Date.UTC(2026, 11, 30, 17, 25)))!.startsAt, FRIDAY, 'Welt 1');
  assert.equal(caveWindow(today, world(Date.UTC(2027, 0, 2, 20)))!.startsAt, FRIDAY + WEEK, 'Welt 2');
  assert.equal(caveWindow(today, world(FRIDAY))!.startsAt, FRIDAY, 'öffnet genau zum Beginn');
  assert.equal(caveWindow(today, world(FRIDAY + 1))!.startsAt, FRIDAY + WEEK, 'öffnet während des Kampfs');
  assert.equal(caveWindow(FRIDAY + 5 * MIN, world(FRIDAY + 1))!.startsAt, FRIDAY + WEEK, 'kein halber Kampf');
  // Frisch gestartete Welt: Das Gebiet öffnet erst in 14 Tagen
  assert.equal(caveWindow(FRIDAY + 1, world(FRIDAY + 1 + 14 * DAY))!.startsAt, FRIDAY + 3 * WEEK);
  assert.equal(caveWindow(today, () => false), null);
});

test('Testkampf: 10 Minuten ab dem Serverstart, danach gilt wieder der Freitag', () => {
  const start = Date.UTC(2026, 11, 28, 9, 17);
  assert.deepEqual(testCaveWindow(start, start), { startsAt: start, endsAt: start + 10 * MIN });
  assert.deepEqual(testCaveWindow(start, start + 10 * MIN - 1), { startsAt: start, endsAt: start + 10 * MIN });
  assert.equal(testCaveWindow(start, start + 10 * MIN), null);
});

test('Wächter: so stark wie ein Raptor der Stufe 5, mit dem Testschalter ein Hundertstel', () => {
  const raptor = getDinoCombatPower(DINO_SPECIES.find((s) => s.id === 'velociraptor'), 5);
  assert.equal(raptor, 343_063);
  assert.equal(caveGuardianPower(false), raptor);
  assert.equal(caveGuardianPower(true), 3431);
});

test('Grenze: eine Höhle, mit einer aus der Vorwoche zwei, nie mehr', () => {
  assert.equal(caveLimit([], 'A'), 1);
  assert.equal(caveLimit(['B'], 'A'), 1);
  assert.equal(caveLimit(['B', 'A'], 'A'), 2);
  assert.equal(caveLimit(['A', 'A'], 'A'), 2);
});

const claim = (caveId: string, allianceId: string, min: number, inside = false): CaveClaim => ({ caveId, allianceId, ms: min * MIN, inside });
const owners = (claims: CaveClaim[], previous: string[] = []) =>
  Object.fromEntries([...awardCaves(claims, (id) => caveLimit(previous, id))].map(([cave, c]) => [cave, c.allianceId]));

test('Auswertung: Die längste Zeit gewinnt, 0 Sekunden zählen nicht', () => {
  assert.deepEqual(owners([claim('cave_west', 'B', 3), claim('cave_west', 'A', 8), claim('cave_west', 'C', 7)]), { cave_west: 'A' });
  assert.deepEqual(owners([claim('cave_west', 'A', 0, true)]), {});
  assert.deepEqual(owners([]), {});
  const west = awardCaves([claim('cave_west', 'A', 8)], () => 1).get('cave_west');
  assert.equal(west?.ms, 8 * MIN);
});

test('Auswertung: Wer an mehr Höhlen vorn liegt als erlaubt, bekommt die längsten; der Rest geht weiter', () => {
  const claims = [
    claim('cave_north', 'A', 5), claim('cave_west', 'A', 10), claim('cave_south', 'A', 7),
    claim('cave_north', 'B', 3), claim('cave_north', 'C', 2), claim('cave_south', 'B', 4),
  ];
  // Erste Woche: A darf eine (West). B liegt danach an Süd länger vorn als an Nord, Nord geht an C.
  assert.deepEqual(owners(claims), { cave_west: 'A', cave_south: 'B', cave_north: 'C' });
  // Mit einer Höhle aus der Vorwoche darf A zwei, nie drei
  assert.deepEqual(owners(claims, ['A']), { cave_west: 'A', cave_south: 'A', cave_north: 'B' });
  // Gibt es keine weitere Allianz, bleibt die Höhle frei
  assert.deepEqual(owners([claim('cave_north', 'A', 5), claim('cave_west', 'A', 10)]), { cave_west: 'A' });
});

test('Auswertung: Bei Gleichstand gewinnt, wer am Ende drin sitzt, egal in welcher Reihenfolge gezählt wird', () => {
  const tie = [claim('cave_east', 'A', 15), claim('cave_east', 'B', 15, true)];
  assert.deepEqual(owners(tie), { cave_east: 'B' });
  assert.deepEqual(owners([...tie].reverse()), { cave_east: 'B' });
  // Gleich lange Zeiten an zwei Höhlen: immer dasselbe Ergebnis
  const two = [claim('cave_south', 'A', 9), claim('cave_north', 'A', 9)];
  assert.deepEqual(owners(two), owners([...two].reverse()));
});

test('Mitmachen: Allianz, Signalfeuer 6 und die Grenze der Allianz, in dieser Reihenfolge', () => {
  const who = { allianceId: 'A', bonfire: 6, held: 0, own: false, previousOwners: [] as string[] };
  const code = (over: Partial<Parameters<typeof caveRefusal>[0]>) => caveRefusal({ ...who, ...over })?.code ?? 'ok';
  assert.equal(code({}), 'ok');
  assert.equal(code({ allianceId: null, bonfire: 1 }), 'no_alliance');
  assert.equal(code({ allianceId: undefined }), 'no_alliance');
  assert.equal(code({ bonfire: 5, held: 1 }), 'bonfire');
  assert.equal(code({ held: 1 }), 'cave_limit');
  assert.equal(code({ held: 1, own: true }), 'ok', 'die eigene Höhle verstärken geht immer');
  assert.equal(code({ held: 1, previousOwners: ['B'] }), 'cave_limit');
  assert.equal(code({ held: 1, previousOwners: ['A'] }), 'ok');
  assert.equal(code({ held: 2, previousOwners: ['A'] }), 'cave_limit');
  assert.match(caveRefusal({ ...who, held: 1 })!.error, /sitzt schon in einer Dino-Höhle\./);
  assert.match(caveRefusal({ ...who, held: 2, previousOwners: ['A'] })!.error, /sitzt schon in zwei Dino-Höhlen\./);
});
