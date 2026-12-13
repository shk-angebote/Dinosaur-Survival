import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALLIANCE_EMBLEM_SYMBOLS, emblemSvgMarkup, sanitizeEmblemSymbol } from '../src/shared/allianceConfig.ts';
import { buildRankings } from '../src/server/rankings.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';

test('nur bekannte Symbole, sonst das Standardsymbol', () => {
  assert.ok(ALLIANCE_EMBLEM_SYMBOLS.length >= 8);
  assert.equal(new Set(ALLIANCE_EMBLEM_SYMBOLS.map((s) => s.id)).size, ALLIANCE_EMBLEM_SYMBOLS.length);
  assert.equal(sanitizeEmblemSymbol('volcano'), 'volcano');
  for (const bad of [undefined, null, 7, 'toString', '<svg>']) assert.equal(sanitizeEmblemSymbol(bad), 'flame');
  assert.match(emblemSvgMarkup('"><x'), /^<svg [^<]*><path d="[^"]+"\/><\/svg>$/);
});

test('Symbol und Farbe stehen in der Allianz-Uebersicht', () => {
  const s = new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'emblem-'))));
  const summary = s.toAllianceSummary({
    allianceId: 'a1', name: 'Bund', tag: 'BND', leaderUid: 'u1', leaderTribeName: 'A', createdAt: 1,
    emblemColor: '#dc2626', emblemSymbol: 'claw', members: [], skills: {},
  } as never);
  assert.equal(summary.emblemSymbol, 'claw');
  assert.equal(summary.emblemColor, '#dc2626');
});

test('die Allianz-Rangliste liefert das Wappen mit', () => {
  const r = buildRankings({
    players: [{ uid: 'u1', name: 'A', ledger: { buildings: {} } as never }],
    alliances: [{ id: 'a1', name: 'Bund', tag: 'BND', memberUids: ['u1'], emblemSymbol: 'skull', emblemColor: '#16a34a' }],
    viewerUid: 'u1',
  });
  assert.deepEqual(r.alliance.top[0].emblem, { symbol: 'skull', color: '#16a34a' });
});
