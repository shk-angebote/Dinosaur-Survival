/**
 * Konto wechseln: Gast wird Google-Konto, zwei Dörfer treffen aufeinander, und was der Server über ein Dorf erzählt,
 * kommt aus seinem Buch und nicht aus dem Browser (28.12.2026).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decideAccountMove } from '../src/server/accountMove.ts';
import { guestKeptMail } from '../src/server/accountMails.ts';
import { createCharacter } from '../src/server/characters.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { MailboxFiles } from '../src/server/mailboxFiles.ts';
import { resolveNodeArrivals } from '../src/server/nodeArrivals.ts';
import { saveForClient } from '../src/server/saveOverlay.ts';
import { ledgerVillage, reportedVillage } from '../src/server/villageValues.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { characterUid } from '../src/shared/characterRules.ts';
import { SUPPORTED_LANGUAGES } from '../src/shared/i18n.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { playerPower } from '../src/shared/powerRules.ts';
import { CLEAN_START_RESET_VERSION, type EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const GUEST = 'guest_abc_0123456789ab';
const GOOGLE = 'googleKonto123';
const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8').replaceAll('\r\n', '\n');

const book = (uid: string, bonfire: number): EconomyLedgerDTO => {
  const blob = {
    resources: { meat: 100 * bonfire, wood: 160, stone: 50, fur: 35 }, ember: 92, morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: bonfire, workers: 0 }, hut: { level: 1, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, vipPoints: 0, stamina: 120,
    troopTiers: { slinger: { 1: 10 }, clubman: { 1: 0 }, dinorider: { 1: 0 } },
    heroes: { zara: { unlocked: true, level: 3, stars: 1 } }, inventory: {}, equipmentBag: [],
  };
  const r = reconcileEconomy(undefined, blob, [], uid, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
};

const openStore = () => new PersistentWorldStore({ load: () => null, save: () => {}, snapshotNow: () => {} } as never);
const settle = (store: PersistentWorldStore, uid: string, bonfire: number, tileX: number) => {
  store.setEconomyLedger(uid, book(uid, bonfire));
  store.upsertSettlement({ uid, tribeName: `Stamm ${bonfire}`, bonfireLevel: bonfire, power: 100, tileX, tileY: 300, chunkKey: '1_1', updatedAt: T0, resetVersion: CLEAN_START_RESET_VERSION });
  store.upsertPlayerSave({ uid, schemaVersion: 1, tribeName: `Stamm ${bonfire}`, state: { owner: uid, resetVersion: CLEAN_START_RESET_VERSION }, updatedAt: T0 });
};
const levelOf = (store: PersistentWorldStore, uid: string) => store.getEconomyLedger(uid)?.buildings.bonfire.level;

test('Regel: Was mit dem Gast-Dorf passiert, hängt davon ab, was auf beiden Seiten steht', () => {
  assert.equal(decideAccountMove('played', 'none'), 'transfer');
  assert.equal(decideAccountMove('started', 'none'), 'transfer');
  assert.equal(decideAccountMove('none', 'none'), 'transfer', 'nichts da, nichts zu verlieren');
  assert.equal(decideAccountMove('started', 'started'), 'remove');
  assert.equal(decideAccountMove('started', 'played'), 'remove');
  assert.equal(decideAccountMove('played', 'started'), 'replace');
  assert.equal(decideAccountMove('played', 'played'), 'keep');
});

test('Google-Konto ohne Dorf: Das Gast-Dorf zieht mit allem um', () => {
  const store = openStore();
  settle(store, GUEST, 9, 200);
  const r = store.migrateGuestToVerifiedUid(GUEST, GOOGLE);
  assert.equal(r.move, 'transfer');
  assert.equal(r.removedGuestUid, GUEST);
  assert.equal(r.migratedSettlement?.uid, GOOGLE);
  assert.deepEqual([levelOf(store, GOOGLE), levelOf(store, GUEST), store.settlements.has(GUEST)], [9, undefined, false]);
  assert.equal(store.getPlayerSave(GOOGLE)?.state.owner, GUEST);
});

test('Umzug mitten im Spiel: Nirgends in der Welt bleibt die alte Gast-Kennung zurück', () => {
  let saved = '';
  const store = new PersistentWorldStore({ load: () => null, save: (next: string) => { saved = next; }, snapshotNow: () => {} } as never);
  settle(store, GUEST, 9, 200);
  store.upsertPlayerSave({ uid: GUEST, schemaVersion: 1, tribeName: 'Gast', state: { resetVersion: CLEAN_START_RESET_VERSION }, updatedAt: T0 });
  const squad = { uid: GUEST, name: 'Gast', troops: { slinger: 5, clubman: 0, dinorider: 0 }, heroIds: ['zara'], arriveAt: T0, startedAt: T0 };
  store.upsertAlliance({
    allianceId: 'AAA', serverId: 's1', name: 'AAA', tag: 'AAA', leaderUid: GUEST, leaderTribeName: 'Gast', skills: {}, createdAt: T0,
    members: [{ uid: GUEST, tribeName: 'Gast', rank: 5, bonfireLevel: 9, power: 1, contributionXp: 7, joinedAt: T0 }],
    hq: { tileX: 100, tileY: 100, builtAt: T0, builtByUid: GUEST, builtByTribeName: 'Gast', garrison: [squad] },
    dodo: { damage: { [GUEST]: 500 }, rallies: { [GUEST]: 'r1' } },
    tradePosts: [{ postId: 'p1', creatorUid: GUEST }],
  } as never);
  store.allianceChats.set('AAA', [{ messageId: 'm1', uid: GUEST } as never]);
  store.chatHistory.push({ messageId: 'm2', uid: GUEST, tribeName: 'Gast', bonfireLevel: 9, text: 'Hallo', channel: 'world', isSystem: false, createdAt: T0 });
  store.trades.set('t1', { tradeId: 't1', fromUid: GUEST, toUid: 'x', status: 'pending', updatedAt: T0 } as never);
  store.joinRequests.open.push({ allianceId: 'BBB', uid: GUEST, createdAt: T0 });
  store.marketPosts.push({ postId: 'o1', creatorUid: GUEST, acceptedByUid: GUEST } as never);
  store.pvpAttacks.set('a1', { attackId: 'a1', attackerUid: GUEST, defenderUid: 'x', arrivesAt: T0 } as never);
  store.rallies.set('r1', { id: 'r1', leaderId: GUEST, participants: [{ playerId: GUEST }], battleResult: { participantOutcomes: { [GUEST]: { loot: { meat: 5 } } } } } as never);
  store.worldBoss = { state: { startsAt: T0, endsAt: T0 + 1, hp: 1000, cap: 100, actives: 1, total: 5, settled: false, fighters: { [GUEST]: { damage: 5, attacks: 1, strength: 5 } } }, attacks: { w1: { id: 'w1', uid: GUEST, boss: T0, heroIds: [], troops: { slinger: 1, clubman: 0, dinorider: 0 }, strength: 5, startedAt: T0, arrivesAt: T0, returnsAt: T0, status: 'outbound' } } };
  Object.assign(store.volcanoState, { holderUid: GUEST, lordUid: GUEST, contributions: [{ uid: GUEST }] });
  Object.assign(Object.values(store.nests)[0], { holderUid: GUEST, contributions: [{ uid: GUEST }] });
  Object.assign(store.caves.caves.cave_west, { holderUid: GUEST, contributions: [{ uid: GUEST }], owner: { allianceId: 'AAA', members: [GUEST, 'x'] } });
  const dino = Object.values(store.dinoWorld)[0];
  dino.engagedBy = { uid: GUEST, marchId: 'h1', arriveAt: T0 + 60_000, victory: false };
  const [onTheWay, gathering] = Object.values(store.nodeWorld);
  onTheWay.pending = [{ uid: GUEST, marchId: 'g1', arriveAt: T0 + 60_000 }];
  gathering.holder = { uid: GUEST, marchId: 'g2', arriveAt: T0, gatherEndsAt: T0 + 600_000 };
  store.nodeOccupants.set('n1', { nodeId: 'n1', uid: GUEST } as never);
  store.activeMarches.set('g1', { marchId: 'g1', uid: GUEST } as never);
  // Der Trupp, der gerade zur Sammelstelle marschiert
  const ledger = store.getEconomyLedger(GUEST)!;
  const job = {
    id: 'g1', nodeId: onTheWay.id, resource: 'wood', level: 1, heroIds: ['zara'], troops: { slinger: 5, clubman: 0, dinorider: 0 }, squadPower: 50, amount: 0, items: {}, xp: 0,
    startedAt: T0, arriveAt: T0 + 60_000, gatherEndsAt: T0 + 60_000, returnAt: T0 + 60_000, travelSec: 60, nodeVersion: onTheWay.spawnVersion, resolved: false,
  };
  store.setEconomyLedger(GUEST, { ...ledger, world: { stamina: 0, staminaAt: T0, supplySlot: 0, hunts: [], ...ledger.world, gathers: [job] } as never });

  assert.equal(store.migrateGuestToVerifiedUid(GUEST, GOOGLE).move, 'transfer');
  store.flushSync();
  // Kommt ein neuer Bestand in die Weltdatei, gehört er auch in migrateOneUid (und in diesen Test)
  assert.deepEqual(Object.keys(JSON.parse(saved)).sort(), [
    'allianceChats', 'allianceNodes', 'alliances', 'avatars', 'bossWorld', 'caves', 'characters', 'chatHistory', 'dinoWorld', 'dynamicSpawns', 'economyLedgers', 'eventPlan', 'fireRain',
    'joinRequests', 'marketPosts', 'nests', 'nodeWorld', 'playerSaves', 'pvpAttacks', 'pvpScores', 'rallies', 'resetMarks', 'resetVersion', 'savedAt', 'settlements', 'trades', 'version', 'volcanoState', 'worldBoss',
  ]);
  assert.ok(saved.includes(`"${GOOGLE}"`));
  assert.equal(saved.includes(GUEST), false, `noch da: …${saved.slice(Math.max(0, saved.indexOf(GUEST) - 120), saved.indexOf(GUEST) + 40)}`);
  assert.deepEqual([store.nodeOccupants.get('n1')?.uid, store.activeMarches.get('g1')?.uid], [GOOGLE, GOOGLE]);
  assert.equal(store.getAllianceByUid(GOOGLE)?.members[0].contributionXp, 7);

  // Der Trupp kommt an und wieder heim. Mit der alten Kennung blieb er für immer unterwegs.
  resolveNodeArrivals(store.nodeWorld, T0 + 60_001, [], () => 0.5, { get: (uid) => store.getEconomyLedger(uid), put: (uid, l) => store.setEconomyLedger(uid, l) });
  assert.equal(store.getEconomyLedger(GOOGLE)?.world?.gathers?.[0].resolved, true);
});

test('Zwei richtige Dörfer: Das Gast-Dorf bleibt vollständig stehen, nichts wird umbenannt', () => {
  const store = openStore();
  settle(store, GUEST, 3, 200);
  settle(store, GOOGLE, 12, 400);
  for (let i = 0; i < 2; i++) { // jeder Seitenaufruf fragt erneut
    const r = store.migrateGuestToVerifiedUid(GUEST, GOOGLE);
    assert.deepEqual([r.move, r.removedGuestUid, r.migratedSettlement], ['keep', null, null]);
  }
  assert.deepEqual([levelOf(store, GUEST), levelOf(store, GOOGLE)], [3, 12]);
  assert.equal(store.settlements.get(GUEST)?.tileX, 200);
  assert.equal(store.getPlayerSave(GUEST)?.state.owner, GUEST);
  assert.equal(store.getPlayerSave(GOOGLE)?.state.owner, GOOGLE);
});

test('Allianz des Gasts: Das Gast-Dorf bleibt, und niemand sitzt danach in zwei Allianzen', () => {
  const store = openStore();
  settle(store, GUEST, 1, 200);
  settle(store, GOOGLE, 12, 400);
  const alliance = (allianceId: string, uid: string) =>
    store.upsertAlliance({ allianceId, serverId: 's1', name: allianceId, tag: allianceId, leaderUid: uid, leaderTribeName: uid, members: [{ uid, tribeName: uid, rank: 5, bonfireLevel: 1, power: 1, contributionXp: 0, joinedAt: T0 }], skills: {}, createdAt: T0 } as never);
  alliance('AAA', GUEST);
  alliance('BBB', GOOGLE);
  assert.equal(store.migrateGuestToVerifiedUid(GUEST, GOOGLE).move, 'keep', 'auch ein kleines Dorf zählt, wenn es in einer Allianz ist');
  assert.equal(store.getAllianceByUid(GUEST)?.allianceId, 'AAA');
  assert.equal(store.getAllianceByUid(GOOGLE)?.allianceId, 'BBB');
});

test('Einkäufe und ein zweiter Charakter machen auch ein kleines Dorf wertvoll', () => {
  const bought = openStore();
  settle(bought, GUEST, 1, 200);
  settle(bought, GOOGLE, 12, 400);
  bought.setEconomyLedger(GUEST, { ...book(GUEST, 1), shopPurchases: { starter: 1 } });
  assert.equal(bought.migrateGuestToVerifiedUid(GUEST, GOOGLE).move, 'keep');

  const twin = openStore();
  settle(twin, GUEST, 1, 200);
  settle(twin, GOOGLE, 12, 400);
  createCharacter(twin.characters, GUEST, 2, T0);
  settle(twin, characterUid(GUEST, 2), 2, 600);
  assert.equal(twin.migrateGuestToVerifiedUid(GUEST, GOOGLE).move, 'keep');
  assert.equal(levelOf(twin, characterUid(GUEST, 2)), 2);
});

test('Ein eben erst angefangenes Gast-Dorf verschwindet spurlos, das Google-Dorf bleibt, wie es ist', () => {
  const store = openStore();
  settle(store, GUEST, 2, 200);
  settle(store, GOOGLE, 12, 400);
  store.pvpAttacks.set('a1', { attackId: 'a1', attackerUid: 'feind', defenderUid: GUEST, arrivesAt: T0 } as never);
  const r = store.migrateGuestToVerifiedUid(GUEST, GOOGLE);
  assert.deepEqual([r.move, r.removedGuestUid], ['remove', GUEST]);
  assert.deepEqual([levelOf(store, GUEST), levelOf(store, GOOGLE)], [undefined, 12]);
  assert.equal(store.settlements.has(GUEST), false);
  assert.equal(store.getPlayerSave(GUEST), null);
  assert.equal(store.pvpAttacks.size, 0, 'ein Angriff auf das Gast-Dorf trifft nicht plötzlich das Google-Dorf');
});

test('Ein eben erst angefangenes Google-Dorf macht einem richtigen Gast-Dorf Platz', () => {
  const store = openStore();
  settle(store, GUEST, 10, 200);
  settle(store, GOOGLE, 1, 400);
  const r = store.migrateGuestToVerifiedUid(GUEST, GOOGLE);
  assert.deepEqual([r.move, r.removedGuestUid, r.migratedSettlement?.tileX], ['replace', GUEST, 200]);
  assert.deepEqual([levelOf(store, GOOGLE), levelOf(store, GUEST)], [10, undefined]);
  assert.equal(store.getPlayerSave(GOOGLE)?.state.owner, GUEST);
});

test('Brief ans Google-Konto: einmal, übersetzt, und nach dem Löschen kommt er nicht wieder', () => {
  const mail = guestKeptMail(GUEST, 'Feuerherz', 7, T0);
  assert.match(mail.body, /„Feuerherz“ \(Signalfeuer St\. 7\)/);
  assert.match(mail.body, /abmeldest/);
  for (const { code } of SUPPORTED_LANGUAGES) {
    if (code === 'de') continue;
    for (const text of [mail.title, mail.summary, mail.sender, ...mail.body.split('\n\n')]) assert.notEqual(tm(text, code), text, `${code}: ${text}`);
    assert.match(tm(mail.body, code), /Feuerherz[^]*7/, code);
  }
  const boxes = new MailboxFiles(fs.mkdtempSync(path.join(os.tmpdir(), 'konto-')));
  boxes.deliverOnce(GOOGLE, mail);
  boxes.sync(GOOGLE, { upsert: [{ ...mail, read: true }], remove: [] });
  assert.equal(boxes.deliverOnce(GOOGLE, mail).entries[0].read, true, 'bleibt gelesen');
  boxes.sync(GOOGLE, { upsert: [], remove: [mail.id] });
  assert.equal(boxes.deliverOnce(GOOGLE, mail).entries.length, 0, 'bleibt gelöscht');
});

test('Fehlt der Spielstand, findet ein neues Gerät das Dorf trotzdem', () => {
  const ledger = book(GOOGLE, 8);
  const save = saveForClient(GOOGLE, null, ledger, { tribeName: 'Feuerherz', tileX: 222, tileY: 333 });
  assert.ok(save);
  assert.equal(save.tribeName, 'Feuerherz');
  assert.equal((save.state.buildings as any).bonfire.level, 8);
  assert.deepEqual([save.state.started, save.state.resetVersion, save.state.homeTile], [true, CLEAN_START_RESET_VERSION, { x: 222, y: 333 }]);
  assert.equal(save.updatedAt, ledger.atMs);
  assert.equal(saveForClient(GOOGLE, null, undefined, undefined), null, 'kein Buch, kein Dorf');
  const own = { uid: GOOGLE, schemaVersion: 1, tribeName: 'A', state: { playerId: 'GB-1', buildings: {} }, updatedAt: 5 };
  assert.equal(saveForClient(GOOGLE, own, ledger, undefined)?.state.playerId, 'GB-1', 'ein vorhandener Spielstand gilt');
  assert.equal((saveForClient(GOOGLE, own, ledger, undefined)?.state.buildings as any).bonfire.level, 8);
});

test('Stufe und Kampfkraft eines Dorfs kommen aus dem Buch', () => {
  const ledger = book(GOOGLE, 8);
  assert.deepEqual(ledgerVillage(ledger), { bonfireLevel: 8, power: playerPower(ledger).total });
  assert.deepEqual(ledgerVillage(undefined), { bonfireLevel: 1, power: 100 }, 'ohne Buch ein neues Dorf');
  const empty = { ...ledger, buildings: {}, heroes: {}, troops: undefined } as never;
  assert.equal(playerPower(empty).total, ledgerVillage(undefined).power, 'so viel wie ein Dorf, das noch nichts hat');
  assert.deepEqual(ledgerVillage({ ...ledger, buildings: {} } as never).bonfireLevel, 1, 'vor dem ersten Bau');
  // Nur mit abgeschaltetem Buch (Feuerschalter) gilt die Meldung des Browsers, in Grenzen
  assert.deepEqual(reportedVillage({ bonfireLevel: 99, power: -5 }), { bonfireLevel: 25, power: 0 });
  assert.deepEqual(reportedVillage({ bonfireLevel: 'x', power: 'y' }), { bonfireLevel: 1, power: 0 });
});

test('Server: Karte, Chat und Allianz fragen das Buch, nicht die Anfrage', () => {
  const route = (p: string) => {
    const start = server.indexOf(`app.post('${p}'`);
    assert.ok(start > 0, p);
    return server.slice(start, server.indexOf('\n  app.', start + 10));
  };
  assert.match(server, /const villageOf = \(uid: string, body: [^)]+\) =>\s*ECONOMY_AUTHORITY \? ledgerVillage\(worldStore\.getEconomyLedger\(uid\)\) : reportedVillage\(body\);/);
  for (const p of ['/api/v1/world/settlement', '/api/v1/chat', '/api/v1/alliances/create', '/api/v1/alliances/join']) {
    const text = route(p);
    assert.match(text, /villageOf\((identity\.uid|verifiedUid), body\)/, p);
    assert.doesNotMatch(text, /body\.(bonfireLevel|power)/, p);
  }
});

test('Server: Ein fremder oder erfundener Spielstand wird ohne Buch nicht gespeichert', () => {
  const start = server.indexOf("app.post('/api/v1/player/save'");
  const text = server.slice(start, server.indexOf('\n  app.', start + 10));
  const guard = text.indexOf("code: 'import_rejected'");
  assert.ok(guard > 0);
  assert.match(text, /if \(ECONOMY_AUTHORITY && importMode\(\) === 'fresh' && \(body\.reset \|\| !worldStore\.getEconomyLedger\(identity\.uid\)\)\)/);
  assert.ok(guard < text.indexOf('resetPlayerWorldState('), 'geprüft wird vor dem Zurücksetzen');
});
