/** Zurücksetzen eines Dorfs durch die Verwaltung: Was verschwindet, was bleibt, und dass alte Geräte abgewiesen werden. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { MailboxFiles } from '../src/server/mailboxFiles.ts';
import { resetWorldChecked } from '../src/server/panelApi.ts';
import { SqliteWorldPersistence } from '../src/server/sqlitePersistence.ts';
import { RESET_BACKUP_DIR, listResetBackups, loadResetMarks, resetWholeWorld, restoreWholeWorld, unseenReset, writeResetBackup } from '../src/server/villageReset.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { CLEAN_START_RESET_VERSION } from '../src/shared/apiTypes.ts';
import { addKnownReset, RESET_MARK } from '../src/shared/villageReset.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const ME = 'konto1';
const troops = { slinger: 5, clubman: 0, dinorider: 0 };

function open(raw: string | null = null) {
  const io = { saved: '' };
  const store = new PersistentWorldStore({ load: () => (raw ? { raw, source: 'main' } : null), save: (s: string) => { io.saved = s; }, snapshotNow: () => {} } as never);
  return { store, io };
}
function settle(store: PersistentWorldStore, uid: string, tileX: number) {
  store.setEconomyLedger(uid, { buildings: { bonfire: { level: 9, workers: 0 } }, resources: {} } as never);
  store.upsertSettlement({ uid, tribeName: uid, bonfireLevel: 9, power: 100, tileX, tileY: 300, chunkKey: '1_1', updatedAt: T0, resetVersion: CLEAN_START_RESET_VERSION });
  store.upsertPlayerSave({ uid, schemaVersion: 1, tribeName: uid, state: { resetVersion: CLEAN_START_RESET_VERSION }, updatedAt: T0 });
}
const has = (store: PersistentWorldStore, uid: string) => [store.settlements.has(uid), Boolean(store.getEconomyLedger(uid)), Boolean(store.getPlayerSave(uid))];

test('Das Dorf ist weg, der zweite Charakter und die anderen Spieler bleiben', () => {
  const { store } = open();
  for (const [uid, x] of [[ME, 200], [`${ME}_c2`, 240], ['x', 280]] as const) settle(store, uid, x);
  store.characters.set(ME, [{ slot: 2, createdAt: T0 }]);
  store.resetVillage(ME, T0);
  assert.deepEqual([has(store, ME), has(store, `${ME}_c2`), has(store, 'x')], [[false, false, false], [true, true, true], [true, true, true]]);
  assert.equal(store.characters.get(ME)?.length, 1, 'Charakter 2 ist weiter angelegt');
  assert.match(store.resetMarks[ME], RESET_MARK);
  // Umgekehrt: Charakter 2 zurücksetzen lässt Charakter 1 und den Platz in Ruhe
  settle(store, ME, 200);
  store.resetVillage(`${ME}_c2`, T0);
  assert.deepEqual([has(store, ME)[0], has(store, `${ME}_c2`)[0], store.characters.get(ME)?.length], [true, false, 1]);
});

test('Rallyes und Handel der anderen laufen ohne den Spieler weiter', () => {
  const { store } = open();
  settle(store, ME, 200);
  const p = (playerId: string) => ({ playerId, troops, totalTroops: 5, reserved: true });
  store.rallies.set('eigene', { rallyId: 'eigene', leaderId: ME, participants: [p(ME)], currentTroopCount: 5 } as never);
  store.rallies.set('sammelt', { rallyId: 'sammelt', leaderId: 'x', participants: [p('x'), p(ME)], currentTroopCount: 10, battleResult: null } as never);
  store.rallies.set('gekämpft', { rallyId: 'gekämpft', leaderId: 'x', participants: [p('x'), p(ME)], currentTroopCount: 10, battleResult: {} } as never);
  store.trades.set('offen', { tradeId: 'offen', fromUid: 'x', toUid: ME, status: 'pending', updatedAt: 1 } as never);
  store.trades.set('fertig', { tradeId: 'fertig', fromUid: 'x', toUid: ME, status: 'completed', updatedAt: 1 } as never);
  const r = store.resetVillage(ME, T0);
  assert.equal(store.rallies.has('eigene'), false);
  assert.deepEqual([store.rallies.get('sammelt')!.participants.map((x) => x.playerId), store.rallies.get('sammelt')!.currentTroopCount], [['x'], 5]);
  assert.deepEqual(store.rallies.get('gekämpft')!.participants.map((x) => Boolean(x.claimed)), [false, true], 'keine Heimkehr ins neue Dorf');
  assert.deepEqual([r.changedRallies, r.cancelledTrades.map((t) => t.tradeId)], [['sammelt', 'gekämpft'], ['offen']]);
  assert.deepEqual([store.trades.get('offen')?.status, store.trades.get('fertig')?.status], ['cancelled', 'completed']);
});

test('Die Kennung übersteht einen Neustart und wandert mit ins Google-Konto', () => {
  const { store, io } = open();
  settle(store, 'guest_a', 200);
  store.resetVillage('guest_a', T0);
  const mark = store.resetMarks.guest_a;
  store.flushSync();
  const again = open(io.saved).store;
  assert.equal(again.resetMarks.guest_a, mark);
  again.migrateGuestToVerifiedUid('guest_a', 'google1');
  assert.deepEqual(again.resetMarks, { google1: mark });
});

test('Abgewiesen wird nur, wer das Dorf hatte und die Kennung nicht nennt', () => {
  const [a, b] = ['a'.repeat(24), 'b'.repeat(24)];
  const marks = loadResetMarks({ u1: a, u2: 'kaputt', u3: 5 });
  assert.deepEqual(marks, { u1: a });
  assert.deepEqual([unseenReset(marks, 'u1', undefined), unseenReset(marks, 'u1', b), unseenReset(marks, 'u1', `${b},${a}`), unseenReset(marks, 'x', undefined), unseenReset(marks, 'constructor', undefined)], [a, a, null, null, null]);
  assert.equal(addKnownReset(addKnownReset(`müll,${a}`, b), a), `${b},${a}`);
  let list = '';
  for (let i = 0; i < 30; i++) list = addKnownReset(list, i.toString(16).padStart(24, '0'));
  assert.equal(list.split(',').length, 10);
});

test('Sicherung: eigene Datei mit der ganzen Welt, aus ihr lässt sich das Dorf wieder laden', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reset-'));
  const { store } = open();
  settle(store, ME, 200);
  const name = writeResetBackup(dir, 'dorf-GB-11/../22', store.snapshotText(), T0);
  assert.equal(name, '2027-01-10T12-00-00-000Z-dorf-GB-1122.json');
  store.resetVillage(ME, T0);
  const text = fs.readFileSync(path.join(dir, RESET_BACKUP_DIR, name), 'utf8');
  const old = open(text).store;
  assert.deepEqual([old.settlements.get(ME)?.bonfireLevel, Boolean(old.getPlayerSave(ME)), JSON.parse(text).economyLedgers[ME].buildings.bonfire.level], [9, true, 9]);
  assert.throws(() => writeResetBackup(dir, 'dorf-GB-11/../22', store.snapshotText(), T0), 'überschreibt nie eine Sicherung');
  assert.throws(() => writeResetBackup(dir, 'leer', '', T0));
});

const mail = { id: 'm1', category: 'system', title: 'Hallo', summary: '', body: '', sender: 'Rat', createdAt: T0, read: false, starred: false };

test('Ganze Welt: leer und neu begonnen, alte Stände abgewiesen, alles vorher gesichert', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'welt-'));
  const db = new SqliteWorldPersistence(dir);
  const store = new PersistentWorldStore(db);
  for (const [uid, x] of [[ME, 200], [`${ME}_c2`, 240], ['x', 280]] as const) settle(store, uid, x);
  store.characters.set(ME, [{ slot: 2, createdAt: T0 }]);
  store.bossWorld.startedAt = 1000;
  store.upsertAlliance({ allianceId: 'a1', name: 'Alte', tag: 'ALT', members: [{ uid: ME }], skills: {} } as never);
  store.flushSync();
  const boxes = new MailboxFiles(path.join(dir, 'mail'));
  boxes.deliver(ME, mail as never);
  fs.writeFileSync(path.join(dir, 'moderation.json'), '{}');

  const name = resetWholeWorld({ dataDir: dir, snapshot: store.snapshotText(), writeFresh: () => store.writeFreshWorld(T0), nowMs: T0 });
  // Der alte Prozess schreibt nichts mehr zurück
  settle(store, 'nachzügler', 300);
  store.flushSync();
  db.close();

  const db2 = new SqliteWorldPersistence(dir);
  const next = new PersistentWorldStore(db2);
  assert.deepEqual([next.settlements.size, next.playerSaves.size, next.economyLedgers.size, next.alliances.size, next.bossWorld.startedAt], [0, 0, 0, 0, T0]);
  assert.equal(next.characters.get(ME)?.length, 1);
  assert.deepEqual(Object.keys(next.resetMarks).sort(), [ME, `${ME}_c2`, 'x'].sort());
  assert.equal(new Set(Object.values(next.resetMarks)).size, 1);
  assert.equal(new MailboxFiles(path.join(dir, 'mail')).load(ME).entries.length, 0);
  assert.ok(fs.existsSync(path.join(dir, 'moderation.json')));
  db2.close();

  const backup = path.join(dir, RESET_BACKUP_DIR);
  const old = JSON.parse(fs.readFileSync(path.join(backup, name), 'utf8'));
  assert.deepEqual([old.settlements.length, old.alliances.length, old.bossWorld.startedAt], [3, 1, 1000]);
  assert.equal(new MailboxFiles(path.join(backup, name.replace('.json', '-mail'))).load(ME).entries.length, 1);
});

test('Ganze Welt: Klappt das Schreiben nicht, bleibt alles wie vorher', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'welt-'));
  const boxes = new MailboxFiles(path.join(dir, 'mail'));
  boxes.deliver(ME, mail as never);
  let saves = 0;
  const store = new PersistentWorldStore({ load: () => null, save: () => { if (++saves === 1) throw new Error('Platte voll'); }, snapshotNow: () => {} } as never);
  settle(store, ME, 200);
  const s = { world: { id: 'w', name: 'Caldera 1' }, restoreWorld: () => { throw new Error('gibt es nicht'); }, resetWorld: (nowMs: number) => void resetWholeWorld({ dataDir: dir, snapshot: store.snapshotText(), writeFresh: () => store.writeFreshWorld(nowMs), nowMs }) };
  assert.deepEqual(resetWorldChecked(s, { confirm: 'Caldera 2' }, T0), { ok: false, code: 'bad_confirm' });
  assert.deepEqual(resetWorldChecked(s, {}, T0), { ok: false, code: 'bad_confirm' });
  assert.equal(saves, 0);
  assert.deepEqual(resetWorldChecked(s, { confirm: 'Caldera 1' }, T0), { ok: false, code: 'backup_failed' });
  assert.deepEqual(resetWorldChecked(s, { confirm: 'Caldera 1', backup: 'x' }, T0), { ok: false, code: 'restore_failed' });
  assert.deepEqual([boxes.load(ME).entries.length, has(store, ME), store.resetMarks], [1, [true, true, true], {}]);
  store.schedulePersist();
  store.flushSync();
  assert.equal(saves, 2, 'die alte Welt speichert weiter');
});

test('Zurückholen: alter Stand samt Briefen, und jedes Gerät muss seinen Stand verwerfen', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'welt-'));
  const box = (uid: string) => new MailboxFiles(path.join(dir, 'mail')).load(uid).entries.map((m) => m.id);
  const world = (run: (store: PersistentWorldStore) => void) => {
    const db = new SqliteWorldPersistence(dir);
    const store = new PersistentWorldStore(db);
    try { run(store); store.flushSync(); } finally { db.close(); }
  };
  let old = '';
  world((store) => {
    settle(store, ME, 200);
    store.bossWorld.startedAt = 1000;
    new MailboxFiles(path.join(dir, 'mail')).deliver(ME, mail as never);
    old = resetWholeWorld({ dataDir: dir, snapshot: store.snapshotText(), writeFresh: () => store.writeFreshWorld(T0), nowMs: T0 });
  });
  let mark = '';
  world((store) => {
    mark = store.resetMarks[ME];
    settle(store, ME, 300);
    settle(store, 'neuling', 340);
    new MailboxFiles(path.join(dir, 'mail')).deliver(ME, { ...mail, id: 'm2' } as never);
    let nowMs = T0;
    const restore = (name: string) => restoreWholeWorld({ dataDir: dir, name, snapshot: store.snapshotText(), writeRestored: (raw) => store.writeRestoredWorld(raw), nowMs: (nowMs += 1000) });
    assert.throws(() => restore('../moderation.json'));
    assert.throws(() => restore('2026-01-01T00-00-00-000Z-welt.json'));
    fs.writeFileSync(path.join(dir, RESET_BACKUP_DIR, '2026-01-01T00-00-00-000Z-welt.json'), '{"resetVersion":"alt","settlements":[]}');
    fs.mkdirSync(path.join(dir, RESET_BACKUP_DIR, '2026-01-01T00-00-00-000Z-welt-mail'));
    assert.throws(() => restore('2026-01-01T00-00-00-000Z-welt.json'), /version/);
    assert.deepEqual(box(ME), ['m2'], 'Briefe wieder da, wo sie waren');
    restore(old);
    assert.deepEqual(box(ME), ['m1']);
  });
  world((store) => {
    assert.deepEqual([store.settlements.get(ME)?.tileX, store.settlements.size, store.bossWorld.startedAt], [200, 1, 1000]);
    assert.notEqual(store.resetMarks[ME], mark, 'auch ein Gerät, das schon neu angefangen hat, wird abgewiesen');
    assert.equal(store.resetMarks[ME], store.resetMarks.neuling, 'auch wer in der Sicherung fehlt');
  });
  const newest = listResetBackups(dir)[0];
  assert.equal(newest.label, 'vorher');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, RESET_BACKUP_DIR, newest.name), 'utf8')).settlements.length, 2, 'der Stand von eben lässt sich auch zurückholen');
});
