/** Rallyes in server.ts: Wer die Daten bekommt und dass der Server die Rückkehr selbst bucht. Die Regeln dazu prüfen rallyReturns.test.ts und rallyAccess.test.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../server.ts', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const uses = (what: string, pattern: RegExp) => assert.match(src, pattern, what);
/** Der Teil einer Schnittstelle bis zur nächsten. */
const route = (path: string) => {
  const from = src.indexOf(`app.post('${path}'`);
  assert.ok(from > 0, path);
  return src.slice(from, src.indexOf('\n  app.', from + 10));
};

test('Rallye-Daten gehen nur an die eigene Allianz', () => {
  uses('ein Weg für alle', /function publishRally\(rally: RallyDTO\) \{\n\s+worldStore\.saveRally\(rally\);\n\s+sendToAllianceMembers\(rally\.allianceId, \{ type: 'rally:update', payload: rally \}\);\n\s+\}/);
  assert.equal(src.split("type: 'rally:update'").length, 2, 'nirgends sonst wird eine Rallye verschickt');
});

test('Auswerten und Abholen nur für Mitglieder und Teilnehmer', () => {
  for (const path of ['/api/v1/rallies/resolve', '/api/v1/rallies/claim']) {
    assert.match(route(path), /if \(!canSeeRally\(rally, identity\.uid, worldStore\.getAllianceByUid\(identity\.uid\)\?\.allianceId\)\) \{\n\s+res\.status\(403\)/, path);
  }
});

test('Der Server holt jeden Trupp selbst heim, der Zeitgeber braucht dafür keinen Spieler', () => {
  uses('gebucht, gemeldet und erst danach der Bericht', /function settleRallyReturns\(rally: RallyDTO, nowMs: number\): RallyDTO \{\n\s+const settled = ECONOMY_AUTHORITY \? settleReturns\([^\n]+\) : null;\n\s+if \(!settled\) return rally;\n\s+publishRally\(settled\.rally\);\n\s+for \(const \{ uid, mail \} of settled\.mails\) mailboxes\.deliver\(uid, mail\);/);
  const timer = src.slice(src.indexOf('function updateBossesAndBroadcast('), src.indexOf('function settleDinosAndBroadcast('));
  assert.match(timer, /for \(const rally of \[\.\.\.worldStore\.rallies\.values\(\)\]\) settleRallyReturns\(rally, nowMs\);\n\s+\}\n/, 'nach allen Kämpfen dieser Runde');
  assert.match(route('/api/v1/rallies/claim'), /settleRallyReturns\(rally, nowMs\)/, 'Abholen geht denselben Weg');
  assert.match(route('/api/v1/rallies/claim'), /serverBooked: true, reported: true/, 'der Browser bucht und berichtet dann nichts mehr');
});

test('Der Abgleich nennt die Rallyes, in denen noch eigene Soldaten stecken', () => {
  assert.match(route('/api/v1/economy/sync'), /res\.json\(\{ \.\.\.result\.response, rallies: boundRallies\(worldStore\.rallies\.values\(\), identity\.uid\), /);
});

test('Vulkan-Rallye: Beute und Verstärkung stehen im Ergebnis', () => {
  const resolve = src.slice(src.indexOf('function resolveVolcanoRally('), src.indexOf("app.post('/api/v1/world/nest/attack'"));
  assert.match(resolve, /const loot = bookVolcanoLoot\(ledger, rally\.rallyId, nowMs, true\);/);
  assert.match(resolve, /outcomes\[p\.playerId\] = \{ \.\.\.outcomes\[p\.playerId\], loot: \{ \.\.\.loot\.resources, fur: 0 \}, items: loot\.items \};/);
  assert.match(resolve, /\.\.\.\(settled\?\.reinforce \? \{ reinforced: true \} : \{\}\)/);
});
