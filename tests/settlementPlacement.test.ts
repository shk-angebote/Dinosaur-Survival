import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTeleportTarget, inForeignTerritory, randomSpawnSpot, settlementPosition } from '../src/server/settlementPlacement.ts';
import { getStaticWorldTileState, validateSettlementPlacement2x2 } from '../src/shared/gameEngine.ts';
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
  assert.equal(getStaticWorldTileState(300, 300), 0);
  const spot = randomSpawnSpot({
    uid: UID,
    settlements: [village('x', 300, 300)],
    alliances: [ally(['x'], [400, 400], [[415, 400]])],
    avoid: [{ gx: 800, gy: 300, minDist: 12 }],
    rand: tiles([300, 300], [400, 400], [420, 400], [797, 297], [320, 800]),
  });
  assert.deepEqual(spot, { tileX: 320, tileY: 800 });
});

test('Fremdes Allianzgebiet: jede berührte Kachel zählt, eigenes Gebiet ist erlaubt', () => {
  const alliances = [ally(['mitglied'], [400, 400], [[415, 400]])];
  // Gebiet des Hauptsitzes: 393..407; das Dorf ist 6x6 groß
  assert.ok(inForeignTerritory(alliances, UID, 407, 407));
  assert.ok(inForeignTerritory(alliances, UID, 388, 400));
  assert.equal(inForeignTerritory(alliances, UID, 387, 400), null);
  assert.ok(inForeignTerritory(alliances, UID, 422, 400)); // Totem
  assert.equal(inForeignTerritory(alliances, UID, 423, 400), null);
  assert.equal(inForeignTerritory(alliances, 'mitglied', 400, 400), null);
});

test('Gemeldete Position des Browsers zählt nicht: bestehendes Dorf bleibt, neues bekommt Zufall', () => {
  const input = { uid: UID, settlements: [], alliances: [], avoid: [], rand: rnd(7) };
  assert.deepEqual(settlementPosition({ ...input, existing: village(UID, 500, 200), reset: false }), { tileX: 500, tileY: 200 });
  const fresh = settlementPosition({ ...input, existing: undefined, reset: false, rand: rnd(7) });
  const again = settlementPosition({ ...input, existing: village(UID, 500, 200), reset: true, rand: rnd(7) });
  assert.deepEqual(fresh, randomSpawnSpot({ ...input, rand: rnd(7) }));
  assert.deepEqual(again, fresh);
});

test('Teleport-Ziel: frei und eigenes Gebiet ja; belegt, gesperrt, fremdes Gebiet nein', () => {
  const input = { uid: UID, settlements: [village('x', 300, 300)], alliances: [ally(['mitglied'], [400, 400])] };
  const at = (uid: string, tileX: number, tileY: number) => checkTeleportTarget({ ...input, uid, tileX, tileY }) as any;
  assert.equal(at(UID, 320, 800).ok, true);
  assert.equal(at(UID, 302, 302).code, 'occupied');
  assert.equal(at(UID, 600, 600).code, 'occupied');
  assert.equal(at(UID, 1198, 10).code, 'occupied');
  assert.equal(at(UID, Number.NaN, 10).code, 'occupied');
  assert.equal(at(UID, 397, 397).code, 'territory');
  assert.equal(at('mitglied', 397, 397).ok, true);
});
