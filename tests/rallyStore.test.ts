import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRallies, newRallyId, putRally, MAX_RALLIES } from '../src/server/rallyStore.ts';
import { renameUid } from '../src/server/renameUid.ts';

function rally(id: string, createdAt = 1000, leader = 'a'): any {
  return {
    rallyId: id, serverId: 's', allianceId: 'al', leaderId: leader, leaderName: 'L', target: { hpMax: 5 }, status: 'gathering',
    createdAt, gatherEndsAt: createdAt + 100, marchDurationMs: 1, returnDurationMs: 1, maxTroopCapacity: 10, currentTroopCount: 2,
    participants: [{ playerId: leader, troops: { slingers: 1 } }, { playerId: 'b', troops: { slingers: 1 } }], battleResult: null,
  };
}

test('Speichern und Laden: Rallies überstehen den Umweg über JSON', () => {
  const map = new Map();
  putRally(map, rally('r1'));
  const back = loadRallies(JSON.parse(JSON.stringify(Array.from(map.values()))));
  assert.deepEqual(back.get('r1'), rally('r1'));
});

test('Laden: kaputte Einträge und alte Weltdateien ohne Feld werden verkraftet', () => {
  assert.equal(loadRallies(undefined).size, 0);
  assert.equal(loadRallies('x').size, 0);
  const broken = [null, 5, {}, { ...rally('x'), participants: 'nein' }, { ...rally('y'), createdAt: 'gestern' },
    { ...rally('z'), participants: [{ troops: {} }] }, { ...rally('w'), target: null }];
  assert.equal(loadRallies(broken).size, 0);
  assert.equal(loadRallies([...broken, rally('ok')]).size, 1);
});

test('Obergrenze: die ältesten fallen weg, auch beim Laden', () => {
  const map = new Map();
  for (let i = 0; i < MAX_RALLIES + 3; i++) putRally(map, rally('r' + i, i));
  assert.equal(map.size, MAX_RALLIES);
  assert.equal(map.has('r2'), false);
  assert.equal(map.has('r3'), true);
  const shuffled = Array.from({ length: MAX_RALLIES + 3 }, (_, i) => rally('r' + i, i)).reverse();
  const loaded = loadRallies(shuffled);
  assert.equal(loaded.size, MAX_RALLIES);
  assert.equal(loaded.has('r2'), false, 'die ältesten nach Erstellzeit, nicht nach Reihenfolge in der Datei');
});

test('Neue Kennung: immer eine freie, damit keine laufende Rally überschrieben wird', () => {
  const map = new Map();
  const id = newRallyId(map, 1000, () => 0.5);
  putRally(map, rally(id));
  const rolls = [0.5, 0.5, 0.25];
  const next = newRallyId(map, 1000, () => rolls.shift()!);
  assert.notEqual(next, id);
  assert.match(next, /^rally_[a-z0-9]+_[a-z0-9]+$/);
  assert.equal(rolls.length, 0);
});

test('Aktualisieren ersetzt den Eintrag', () => {
  const map = new Map();
  putRally(map, rally('r1'));
  putRally(map, { ...rally('r1'), status: 'resolved' });
  assert.equal(map.size, 1);
  assert.equal(map.get('r1')!.status, 'resolved');
});

test('Gast wird Konto: Anführer, Teilnahme und Beute ziehen mit', () => {
  const map = new Map();
  const r = rally('r1', 1, 'gast');
  r.battleResult = { participantOutcomes: { gast: { loot: { meat: 5 } }, b: { loot: { meat: 1 } } } };
  putRally(map, r);
  putRally(map, rally('r2', 2, 'c'));
  renameUid(map, 'gast', 'konto');
  const out = map.get('r1')!;
  assert.equal(out.leaderId, 'konto');
  assert.deepEqual(out.participants.map((p: any) => p.playerId), ['konto', 'b']);
  assert.deepEqual(Object.keys(out.battleResult!.participantOutcomes).sort(), ['b', 'konto']);
  assert.equal((out.battleResult!.participantOutcomes as any).konto.loot.meat, 5);
  assert.equal(map.get('r2')!.leaderId, 'c');
});
