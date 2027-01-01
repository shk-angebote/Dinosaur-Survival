import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkRename, cleanName } from '../src/shared/renameRules.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { saveForClient } from '../src/server/saveOverlay.ts';

const T0 = 1_800_000_000_000;
const ledger = (sapphires: number, tokens: number): any => (reconcileEconomy(undefined, {
  resources: { meat: 100, wood: 100, stone: 50, fur: 20 }, ember: 80, morale: 100,
  pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: 2, workers: 0 } }, completedTechs: [], fireMode: 'normal',
  economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires, inventory: { nameToken: tokens },
}, [], 'u', T0, { authoritative: true }) as any).ledger;
const run = (l: any, payment: unknown) => executeEconomyCommand(l, 'u', { type: 'rename', payment } as any, {} as any, T0 + 1000);

test('Umbenennen kostet auf dem Server genau ein Token oder 500 Saphire', () => {
  assert.equal(run(ledger(0, 1), 'token').ledger.inventory!.nameToken, 0);
  const paid = run(ledger(700, 0), 'sapphires');
  assert.equal(paid.ledger.sapphires, 200);
  assert.equal((paid.response as any).sapphiresSpent, 500);
});

test('ohne Token, mit zu wenig Saphiren oder ohne gültige Zahlungsart wird abgelehnt', () => {
  assert.equal(run(ledger(900, 0), 'token').response.ok, false);
  assert.equal(run(ledger(499, 1), 'sapphires').response.ok, false);
  assert.equal(run(ledger(900, 1), 'geschenkt').response.ok, false);
});

test('kostenlos nur, solange das Dorf den zugeteilten Namen trägt', () => {
  assert.equal(checkRename('Feuerklan', 'Glutstamm 123', 'free').ok, true);
  assert.equal(checkRename('Feuerklan', 'Nordklan', 'free').ok, false);
  assert.equal(checkRename('Feuerklan', 'Nordklan', 'token').ok, true);
});

test('Namen werden bereinigt, zu kurze, gleiche und fehlende abgelehnt', () => {
  assert.equal(cleanName('  Feuer \n  klan\u0000 '), 'Feuer klan');
  assert.equal(cleanName('x'.repeat(40)).length, 28);
  for (const bad of ['', ' a ', 5, null]) assert.equal(checkRename(bad, 'Nordklan', 'token').ok, false);
  assert.equal(checkRename(' Nordklan ', 'Nordklan', 'token').ok, false);
  assert.equal(checkRename('Feuerklan', undefined, 'token').ok, false);
});

test('der gemeldete Name eines bestehenden Dorfs zählt nirgends', () => {
  const src = fs.readFileSync('server.ts', 'utf8').replaceAll('\r\n', '\n');
  for (const path of ['/api/v1/world/settlement', '/api/v1/player/save']) {
    const from = src.indexOf(`app.post('${path}'`);
    assert.match(src.slice(from, src.indexOf('\n  app.', from + 10)), /const tribeName = worldStore\.settlements\.get\([a-zA-Z.]+\)\?\.tribeName \|\| cleanName\(body\.tribeName\)/, path);
  }
  const save: any = { uid: 'u', schemaVersion: 1, tribeName: 'Alt', state: {}, updatedAt: 1 };
  assert.equal(saveForClient('u', save, undefined, { tribeName: 'Neu', tileX: 1, tileY: 1 })!.tribeName, 'Neu');
});

test('Online-Anzeige: ohne Verbindung ist niemand online', () => {
  const src = fs.readFileSync('server.ts', 'utf8');
  const fn = src.slice(src.indexOf('function getOnlineCount()'), src.indexOf('function broadcast('));
  assert.match(fn, /return count;/);
  assert.doesNotMatch(fn, /Math\.max/);
});
