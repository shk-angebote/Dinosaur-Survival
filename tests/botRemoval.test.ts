import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';

const newStore = () => new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'rm-'))));
const village = (uid: string, name: string) => ({ uid, tribeName: name, bonfireLevel: 3, power: 10, tileX: 100, tileY: 100, chunkKey: '0_0', updatedAt: 1, resetVersion: 'x' }) as any;
const member = (uid: string, name: string, rank: number) => ({ uid, tribeName: name, rank, joinedAt: 1, power: 1, contributionXp: 0, bonfireLevel: 3 });

test('Bot-Dörfer entfernen: Dorf, Buch, Spielstand, Angriffe und Sammelstelle sind weg, echte Spieler bleiben', () => {
  const s = newStore();
  s.upsertSettlement(village('bot1', '[Bot] A'));
  s.upsertSettlement(village('real', 'Echter Spieler'));
  s.economyLedgers.set('bot1', { atMs: 1 } as any);
  s.economyLedgers.set('real', { atMs: 1 } as any);
  s.pvpAttacks.set('x', { attackId: 'x', attackerUid: 'bot1', defenderUid: 'real' } as any);
  s.pvpAttacks.set('y', { attackId: 'y', attackerUid: 'real', defenderUid: 'real2' } as any);
  s.nodeWorld['n1'] = { id: 'n1', holder: { uid: 'bot1', marchId: 'm', gatherEndsAt: 5 }, pending: [{ uid: 'bot1', marchId: 'm2', arriveAt: 1 }, { uid: 'real', marchId: 'm3', arriveAt: 2 }] } as any;
  const r = s.removePlayers(new Set(['bot1']));
  assert.deepEqual(r.removed, ['bot1']);
  assert.ok(!s.settlements.has('bot1') && s.settlements.has('real'));
  assert.ok(!s.economyLedgers.has('bot1') && s.economyLedgers.has('real'));
  assert.ok(!s.pvpAttacks.has('x') && s.pvpAttacks.has('y'));
  const n: any = s.nodeWorld['n1'];
  assert.equal(n.holder, undefined);
  assert.deepEqual(n.pending.map((p: any) => p.uid), ['real']);
});

test('Allianz: reine Bot-Allianz verschwindet, gemischte bleibt mit neuem Anführer', () => {
  const s = newStore();
  s.upsertSettlement(village('b1', '[Bot] A'));
  s.upsertSettlement(village('b2', '[Bot] B'));
  s.upsertSettlement(village('r1', 'Echt'));
  s.upsertAlliance({ allianceId: 'only', name: 'Bot-Bund BTA', tag: 'BTA', leaderUid: 'b1', leaderTribeName: '[Bot] A', createdAt: 1, members: [member('b1', '[Bot] A', 5), member('b2', '[Bot] B', 1)], skills: {} } as any);
  s.upsertAlliance({ allianceId: 'mixed', name: 'Bot-Bund BTB', tag: 'BTB', leaderUid: 'b2', leaderTribeName: '[Bot] B', createdAt: 1, members: [member('b2', '[Bot] B', 5), member('r1', 'Echt', 2)], skills: {} } as any);
  const r = s.removePlayers(new Set(['b1', 'b2']));
  assert.deepEqual(r.removedAllianceIds, ['only']);
  assert.ok(!s.alliances.has('only'));
  const mixed = s.alliances.get('mixed')!;
  assert.deepEqual(mixed.members.map((m) => m.uid), ['r1']);
  assert.equal(mixed.members[0].rank, 5);
  assert.equal(mixed.leaderUid, 'r1');
});

test('Unbekannte Kennungen werden übergangen', () => {
  const s = newStore();
  assert.deepEqual(s.removePlayers(new Set(['gibt-es-nicht'])).removed, []);
});
