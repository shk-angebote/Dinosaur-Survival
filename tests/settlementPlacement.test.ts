import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_NEAR_MAX, BOT_NEAR_MIN, checkTeleportTarget, inForeignTerritory, randomSpawnSpot, relocateFromFog, settlementPosition } from '../src/server/settlementPlacement.ts';
import { getStaticWorldTileState, validateSettlementPlacement2x2 } from '../src/shared/gameEngine.ts';
import { zoneOfArea } from '../src/shared/worldZones.ts';
import type { AllianceDTO, WorldSettlementDTO } from '../src/shared/apiTypes.ts';

const UID = 'guest_neu';
const ally = (members: string[], hq?: [number, number], totems: Array<[number, number]> = []) =>
  ({
    allianceId: 'a1',
    name: 'Probeclan',
    members: members.map((uid) => ({ uid })),
    ...(hq ? { hq: { tileX: hq[0], tileY: hq[1] } } : {}),
    totems: totems.map(([tileX, tileY], i) => ({ totemId: `t${i}`, tileX, tileY })),
  }) as unknown as AllianceDTO;
const village = (uid: string, tileX: number, tileY: number) => ({ uid, tileX, tileY, tribeName: uid }) as WorldSettlementDTO;
const rnd = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Zufall, der nacheinander genau diese Kacheln anbietet. */
const tiles = (...list: Array<[number, number]>) => {
  const values = list.flatMap(([x, y]) => [(x - 30 + 0.5) / 1135, (y - 30 + 0.5) / 1135]);
  return () => values.shift() ?? 0.5;
};

test('Neuer Spieler: zufälliger freier Platz, jeder Zufallsstart woanders', () => {
  const a = randomSpawnSpot({ uid: UID, settlements: [], alliances: [], avoid: [], rand: rnd(7) });
  const b = randomSpawnSpot({ uid: UID, settlements: [], alliances: [], avoid: [], rand: rnd(9999) });
  assert.notDeepEqual(a, b);
  for (const s of [a, b]) assert.equal(validateSettlementPlacement2x2(new Uint8Array(0), [], UID, s.tileX, s.tileY).valid, true);
});

test('Neuer Spieler landet nicht auf Dörfern, in Allianzgebieten oder auf Dinos', () => {
  assert.equal(getStaticWorldTileState(100, 300), 0);
  const spot = randomSpawnSpot({
    uid: UID,
    settlements: [village('x', 100, 300)],
    alliances: [ally(['x'], [100, 400], [[115, 400]])],
    avoid: [{ gx: 800, gy: 100, minDist: 12 }],
    // zuerst ein Platz im Nebel, dann Dorf, Hauptsitz, Totem, Dino, zuletzt ein freier
    rand: tiles([300, 300], [100, 300], [100, 400], [120, 400], [797, 97], [120, 800]),
  });
  assert.deepEqual(spot, { tileX: 120, tileY: 800 });
});

test('Fremdes Allianzgebiet: jede berührte Kachel zählt, eigenes Gebiet ist erlaubt', () => {
  const alliances = [ally(['mitglied'], [400, 400], [[415, 400]])];
  // Gebiet des Hauptsitzes (35×35): 383..417; Totem (25×25) bei 415: 403..427; das Dorf ist 6x6 groß
  assert.ok(inForeignTerritory(alliances, UID, 417, 417));
  assert.ok(inForeignTerritory(alliances, UID, 378, 400));
  assert.equal(inForeignTerritory(alliances, UID, 377, 400), null);
  assert.ok(inForeignTerritory(alliances, UID, 427, 400)); // Totem
  assert.equal(inForeignTerritory(alliances, UID, 428, 400), null);
  assert.equal(inForeignTerritory(alliances, 'mitglied', 400, 400), null);
});

test('Gemeldete Position des Browsers zählt nicht: bestehendes Dorf bleibt, neues bekommt Zufall', () => {
  const input = { uid: UID, settlements: [], alliances: [], avoid: [], rand: rnd(7), phase: 1 as const };
  assert.deepEqual(settlementPosition({ ...input, existing: village(UID, 500, 100), reset: false }), { tileX: 500, tileY: 100 });
  const fresh = settlementPosition({ ...input, existing: undefined, reset: false, rand: rnd(7) });
  const again = settlementPosition({ ...input, existing: village(UID, 500, 200), reset: true, rand: rnd(7) });
  assert.deepEqual(fresh, randomSpawnSpot({ ...input, rand: rnd(7) }));
  assert.deepEqual(again, fresh);
});

test('Teleport-Ziel: frei und eigenes Gebiet ja; belegt, gesperrt, fremdes Gebiet nein', () => {
  const input = { uid: UID, settlements: [village('x', 300, 300)], alliances: [ally(['mitglied'], [400, 400])], phase: 3 as const };
  const at = (uid: string, tileX: number, tileY: number) => checkTeleportTarget({ ...input, uid, tileX, tileY }) as any;
  assert.equal(at(UID, 320, 800).ok, true);
  assert.equal(at(UID, 302, 302).code, 'occupied');
  assert.equal(at(UID, 600, 600).code, 'occupied');
  assert.equal(at(UID, 1198, 10).code, 'occupied');
  assert.equal(at(UID, Number.NaN, 10).code, 'occupied');
  assert.equal(at(UID, 397, 397).code, 'territory');
  assert.equal(at('mitglied', 397, 397).ok, true);
});

test('Neue Dörfer entstehen immer im Startgebiet', () => {
  const rand = rnd(123);
  for (let i = 0; i < 200; i++) {
    const spot = randomSpawnSpot({ uid: UID, settlements: [], alliances: [], avoid: [], rand });
    assert.equal(zoneOfArea(spot.tileX, spot.tileY, 6), 'start');
  }
});

test('Teleport in den Nebel wird abgelehnt, nach der Freischaltung erlaubt', () => {
  const at = (phase: 1 | 2 | 3, tileX: number, tileY: number) =>
    checkTeleportTarget({ uid: UID, settlements: [], alliances: [], phase, tileX, tileY }) as any;
  assert.equal(at(1, 100, 500).ok, true);
  assert.equal(at(1, 240, 800).code, 'locked'); // 2. Gebiet
  assert.equal(at(2, 240, 800).ok, true);
  assert.equal(at(2, 350, 600).code, 'locked'); // Kampfbereich (bis 250 Felder von der Mitte)
  assert.equal(at(3, 350, 600).ok, true);
});

test('Dörfer im Nebel werden ins Startgebiet versetzt, andere bleiben, nichts überschneidet sich', () => {
  const start = village('bleibt', 100, 500);
  const fog = village('nebel1', 240, 950);
  const core = village('nebel2', 752, 476);
  const moved = relocateFromFog({ settlements: [start, fog, core], alliances: [], avoid: [], rand: rnd(7), phase: 1 });
  assert.deepEqual(moved.map((m) => m.uid), ['nebel1', 'nebel2']);
  assert.equal(moved[0].tribeName, 'nebel1', 'alles außer dem Platz bleibt');
  const all = [start, ...moved];
  for (const s of all) assert.equal(validateSettlementPlacement2x2(new Uint8Array(0), all, s.uid, s.tileX, s.tileY).valid, true);
  for (const m of moved) assert.equal(zoneOfArea(m.tileX, m.tileY, 6), 'start');
  // In Phase 2 ist das 2. Gebiet offen: nur das Dorf weiter innen zieht um
  assert.deepEqual(relocateFromFog({ settlements: [start, fog, core], alliances: [], avoid: [], rand: rnd(7), phase: 2 }).map((m) => m.uid), ['nebel2']);
});

test('Ein Dorf, das beim Anmelden noch im Nebel steht, bekommt einen Platz im Startgebiet', () => {
  const spot = settlementPosition({ uid: UID, settlements: [], alliances: [], avoid: [], rand: rnd(7), phase: 1, existing: village(UID, 240, 950), reset: false });
  assert.equal(zoneOfArea(spot.tileX, spot.tileY, 6), 'start');
});

test('Test-Bots einer Allianz bekommen einen freien Platz in der Nähe des Anführers', () => {
  const near = { tileX: 300, tileY: 150 };
  const placed: WorldSettlementDTO[] = [village('chef', near.tileX, near.tileY)];
  const rand = rnd(11);
  for (let i = 0; i < 10; i++) {
    const spot = randomSpawnSpot({ uid: `bot${i}`, settlements: placed, alliances: [], avoid: [], rand, near });
    const away = Math.hypot(spot.tileX - near.tileX, spot.tileY - near.tileY);
    assert.ok(away >= BOT_NEAR_MIN - 1 && away <= BOT_NEAR_MAX + 1, `Abstand ${away}`);
    assert.equal(zoneOfArea(spot.tileX, spot.tileY, 2), 'start');
    placed.push(village(`bot${i}`, spot.tileX, spot.tileY));
  }
  // Ein bestehendes Dorf zieht dadurch nicht um
  const stay = settlementPosition({ uid: 'bot0', settlements: placed, alliances: [], avoid: [], rand, near, phase: 1, existing: village('bot0', 900, 150), reset: false });
  assert.deepEqual(stay, { tileX: 900, tileY: 150 });
});
