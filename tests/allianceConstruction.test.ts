import { readFileSync } from 'node:fs';
import { placementKind } from '../src/shared/allianceConstruction.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSTRUCTION_WORK, createConstruction, sendBuilders, advanceConstruction, buildersInside, remainingMs, progressPct,
  cancelConstruction, builderReservation, pruneReturns, soldierCount,
  constructionHp, recallBuilder, finishToGarrison, garrisonInside, recallFromGarrison,
} from '../src/shared/allianceConstruction.ts';

const T = (n: number) => ({ slinger: n, clubman: 0, dinorider: 0 });
const NOW = 1_000_000;
const site = () => createConstruction({ id: 'c1', kind: 'totem', tileX: 100, tileY: 100, startedAt: NOW, startedByUid: 'a' });

test('Bauaufwand: Totem 10,8 Mio., HQ 36 Mio., zweites HQ 108 Mio. Truppen-Sekunden', () => {
  assert.equal(CONSTRUCTION_WORK.totem, 10_800_000);
  assert.equal(CONSTRUCTION_WORK.hq, 36_000_000);
  assert.equal(CONSTRUCTION_WORK.hq2, 108_000_000);
});

test('Ohne Truppen geht nichts voran; mit 10.000 Soldaten braucht ein Totem 18 Minuten', () => {
  const c = site();
  advanceConstruction(c, NOW + 1_000);
  assert.equal(c.workDone, 0);
  assert.equal(sendBuilders(c, { uid: 'a', name: 'A', troops: T(10_000), arriveAt: NOW + 1_000, capacity: 20_000 }).ok, true);
  assert.equal(remainingMs(c, NOW + 1_000), 18 * 60_000);
  assert.equal(advanceConstruction(c, NOW + 1_000 + 17 * 60_000), false);
  assert.equal(progressPct(c) > 90 && progressPct(c) < 100, true);
  assert.equal(advanceConstruction(c, NOW + 1_000 + 18 * 60_000), true);
  assert.equal(c.workDone, c.workTotal);
});

test('Truppen arbeiten erst ab Ankunft; doppelt so viele Truppen bauen doppelt so schnell', () => {
  const c = site();
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(10_000), arriveAt: NOW, capacity: 20_000 });
  sendBuilders(c, { uid: 'b', name: 'B', troops: T(10_000), arriveAt: NOW + 4 * 60_000, capacity: 20_000 });
  // 4 Min allein: 10.000 × 240 s = 2,4 Mio.; Rest 8,4 Mio. mit 20.000 → 420 s
  advanceConstruction(c, NOW + 4 * 60_000);
  assert.equal(c.workDone, 2_400_000);
  assert.equal(remainingMs(c, NOW + 4 * 60_000), 420_000);
  assert.equal(advanceConstruction(c, NOW + 4 * 60_000 + 420_000), true);
});

test('Höchstzahl legt der erste Spieler fest (seine Rallye-Größe); wer später kommt, findet nur noch den Rest', () => {
  const c = site();
  assert.equal(sendBuilders(c, { uid: 'a', name: 'A', troops: T(15_000), arriveAt: NOW, capacity: 20_000 }).ok, true);
  assert.equal(c.capacity, 20_000);
  const tooMany = sendBuilders(c, { uid: 'b', name: 'B', troops: T(6_000), arriveAt: NOW, capacity: 150_000 });
  assert.equal(tooMany.ok, false);
  assert.equal(sendBuilders(c, { uid: 'b', name: 'B', troops: T(5_000), arriveAt: NOW, capacity: 150_000 }).ok, true);
  assert.equal(soldierCount(buildersInside(c, Infinity)), 20_000);
  assert.equal(sendBuilders(c, { uid: 'c', name: 'C', troops: T(0), arriveAt: NOW, capacity: 1 }).ok, false, 'ohne Soldaten geht nichts');
});

test('Reservierung: Truppen sind gebunden, solange sie bauen, und noch auf dem Heimweg', () => {
  const c = site();
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(100), arriveAt: NOW + 1000, capacity: 20_000 });
  const alli = { construction: c, constructionReturns: [{ uid: 'a', troops: T(7), freeAt: NOW + 5000 }] };
  assert.equal(builderReservation([alli], 'a', NOW).troops.slinger, 107);
  assert.equal(builderReservation([alli], 'b', NOW).troops.slinger, 0);
  assert.equal(builderReservation([alli], 'a', NOW + 6000).troops.slinger, 100);
  assert.deepEqual(pruneReturns(alli.constructionReturns, NOW + 6000), []);
});

test('Abbruch: Truppen gehen heim und sind erst nach der Heimreise frei', () => {
  const c = site();
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(100), arriveAt: NOW, capacity: 20_000 });
  const back = cancelConstruction(c, NOW + 1000, 60_000);
  assert.deepEqual(back, [{ uid: 'a', troops: T(100), heroIds: [], freeAt: NOW + 61_000, tileX: 100, tileY: 100, sentAt: NOW + 1000 }]);
});

const H = ['mira', 'krag'];

test('Haltbarkeit: das Bauwerk steht mit 1 HP da und wächst mit der Arbeit bis zum Höchstwert', () => {
  const c = site();
  assert.deepEqual(constructionHp(c), { hp: 1, hpMax: 10_800 });
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(10_000), arriveAt: NOW, capacity: 20_000 });
  advanceConstruction(c, NOW + 9 * 60_000); // halbe Bauzeit
  assert.equal(constructionHp(c).hp, 5_400);
  advanceConstruction(c, NOW + 18 * 60_000);
  assert.deepEqual(constructionHp(c), { hp: 10_800, hpMax: 10_800 });
  assert.equal(constructionHp(createConstruction({ id: 'x', kind: 'hq', tileX: 1, tileY: 1, startedAt: NOW, startedByUid: 'a' })).hpMax, 36_000);
});

test('Trupp: Helden werden mitgespeichert, jedes Mitglied hat höchstens einen Trupp pro Bauwerk', () => {
  const c = site();
  assert.equal(sendBuilders(c, { uid: 'a', name: 'A', troops: T(100), heroIds: H, arriveAt: NOW, capacity: 20_000 }).ok, true);
  assert.deepEqual(c.builders[0].heroIds, H);
  const again = sendBuilders(c, { uid: 'a', name: 'A', troops: T(50), arriveAt: NOW, capacity: 20_000 });
  assert.equal(again.ok, false);
  assert.match((again as { error: string }).error, /bereits einen Trupp/);
  assert.equal(sendBuilders(c, { uid: 'b', name: 'B', troops: T(50), arriveAt: NOW, capacity: 20_000 }).ok, true);
});

test('Zurückrufen: nur der eigene Trupp geht heim, der Baufortschritt bleibt, danach darf man neu schicken', () => {
  const c = site();
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(10_000), heroIds: H, arriveAt: NOW, capacity: 20_000 });
  sendBuilders(c, { uid: 'b', name: 'B', troops: T(10_000), arriveAt: NOW, capacity: 20_000 });
  advanceConstruction(c, NOW + 60_000);
  const done = c.workDone;
  const back = recallBuilder(c, 'a', NOW + 60_000, 30_000);
  assert.deepEqual(back, { uid: 'a', troops: T(10_000), heroIds: H, freeAt: NOW + 90_000, tileX: 100, tileY: 100, sentAt: NOW + 60_000 });
  assert.equal(c.workDone, done);
  assert.deepEqual(c.builders.map((b) => b.uid), ['b']);
  assert.equal(recallBuilder(c, 'a', NOW + 60_000, 30_000), null, 'kein Trupp mehr da');
  assert.equal(sendBuilders(c, { uid: 'a', name: 'A', troops: T(10), arriveAt: NOW + 100_000, capacity: 20_000 }).ok, true);
});

test('Fertig: alle Trupps bleiben im Gebäude, auch solche, die noch unterwegs sind', () => {
  const c = site();
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(10_000), heroIds: H, arriveAt: NOW, capacity: 20_000 });
  sendBuilders(c, { uid: 'b', name: 'B', troops: T(500), arriveAt: NOW + 999_000_000, capacity: 20_000 });
  const g = finishToGarrison(c);
  assert.equal(g.capacity, 20_000);
  assert.deepEqual(g.squads.map((s) => s.uid), ['a', 'b']);
  assert.deepEqual(garrisonInside({ garrison: g.squads }, NOW + 1000), T(10_000), 'nur Angekommene zählen als drin');
});

test('Besatzung: Zurückrufen schickt Soldaten und Helden heim', () => {
  const squads = [
    { uid: 'a', name: 'A', troops: T(100), heroIds: H, arriveAt: NOW },
    { uid: 'b', name: 'B', troops: T(50), heroIds: [], arriveAt: NOW },
  ];
  const s = { garrison: squads };
  assert.deepEqual(recallFromGarrison(s, 'a', NOW + 5, 1000), { uid: 'a', troops: T(100), heroIds: H, freeAt: NOW + 1005, sentAt: NOW + 5 });
  assert.deepEqual(s.garrison.map((q) => q.uid), ['b']);
  assert.equal(recallFromGarrison(s, 'zz', NOW, 1000), null);
});

test('Reservierung: Helden und Truppen sind gebunden beim Bauen, in der Besatzung, auf dem Heimweg; jeder Trupp ist ein Marsch', () => {
  const c = site();
  sendBuilders(c, { uid: 'a', name: 'A', troops: T(100), heroIds: ['mira'], arriveAt: NOW + 1000, capacity: 20_000 });
  const alli = {
    construction: c,
    constructionReturns: [{ uid: 'a', troops: T(7), heroIds: ['krag'], freeAt: NOW + 5000 }],
    hq: { garrison: [{ uid: 'a', name: 'A', troops: T(20), heroIds: ['sera'], arriveAt: NOW }] },
    totems: [{ garrison: [{ uid: 'a', name: 'A', troops: T(3), heroIds: [], arriveAt: NOW }] }],
  };
  const r = builderReservation([alli], 'a', NOW);
  assert.equal(r.troops.slinger, 130);
  assert.deepEqual([...r.heroIds].sort(), ['krag', 'mira', 'sera']);
  assert.equal(r.marches, 4, 'Baustellen-Trupp + Heimweg + zwei Besatzungs-Trupps');
  assert.equal(builderReservation([alli], 'b', NOW).troops.slinger, 0);
  const later = builderReservation([alli], 'a', NOW + 6000);
  assert.deepEqual([...later.heroIds].sort(), ['mira', 'sera'], 'Heimweg ist vorbei');
});

// ---- Besatzung übersteht das Speichern und Laden der Allianz (Normalisierer)
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { sanitizeSquads } from '../src/shared/allianceConstruction.ts';

const squad = (uid: string, n: number, heroIds: string[] = []) => ({ uid, name: uid, troops: T(n), heroIds, arriveAt: NOW });
const normalize = (extra: Record<string, unknown>) => {
  const s = new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'garrison-'))));
  return s.normalizeAlliance({
    allianceId: 'a1', name: 'Bund', tag: 'BND', leaderUid: 'u1', leaderTribeName: 'A', createdAt: 1,
    members: [{ uid: 'u1', tribeName: 'A', rank: 5, joinedAt: 1, power: 1, contributionXp: 0 }],
    skills: {}, ...extra,
  } as any);
};

test('Normalisierer: Besatzung und Höchstzahl von HQ, zweitem HQ und Totem bleiben erhalten', () => {
  const hq = { tileX: 100, tileY: 100, fieldSize: 35, builtAt: 1, builtByUid: 'u1', builtByTribeName: 'A', garrison: [squad('u1', 100, ['mira'])], garrisonCapacity: 20_000 };
  const hq2 = { ...hq, tileX: 600, tileY: 600, garrison: [squad('u1', 7)], garrisonCapacity: 5_000 };
  const totem = { totemId: 't1', tileX: 120, tileY: 100, fieldSize: 25, builtAt: 1, builtByUid: 'u1', builtByTribeName: 'A', garrison: [squad('u1', 3)], garrisonCapacity: 9_000 };
  const a = normalize({ hq, hq2, totems: [totem] });
  assert.deepEqual(a.hq!.garrison, hq.garrison);
  assert.equal(a.hq!.garrisonCapacity, 20_000);
  assert.deepEqual(a.totems[0].garrison, totem.garrison);
  assert.equal(a.totems[0].garrisonCapacity, 9_000);
  assert.equal(a.hq2 ? a.hq2.garrison?.length : 0, 1);
});

test('Normalisierer: Gebäude ohne Besatzung bleiben unverändert, kaputte Trupps werden verworfen', () => {
  const a = normalize({ hq: { tileX: 100, tileY: 100, fieldSize: 35, builtAt: 1, builtByUid: 'u1', builtByTribeName: 'A', garrison: [{ kaputt: true }, squad('u1', 5)] } });
  assert.equal(a.hq!.garrison!.length, 1);
  const b = normalize({ hq: { tileX: 100, tileY: 100, fieldSize: 35, builtAt: 1, builtByUid: 'u1', builtByTribeName: 'A' } });
  assert.equal(b.hq!.garrison, undefined);
});

test('sanitizeSquads: Zahlen werden bereinigt, höchstens 3 Helden, Fremdes fliegt raus', () => {
  const out = sanitizeSquads([
    { uid: 'u1', name: 'A', troops: { slinger: -5, clubman: 2.9, dinorider: 'x' }, heroIds: ['a', 'a', 'b', 'c', 'd', 7], arriveAt: 5 },
    { uid: 3 },
    null,
  ]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].troops, { slinger: 0, clubman: 2, dinorider: 0 });
  assert.deepEqual(out[0].heroIds, ['a', 'b', 'c']);
});

// ---- Trupps zu einem fertigen Gebäude schicken
import { sendToGarrison } from '../src/shared/allianceConstruction.ts';

test('Fertiges Gebäude: Trupp mit Helden wird aufgenommen und kommt nach der Marschzeit an', () => {
  const owner: any = { garrison: [], garrisonCapacity: 1000 };
  const r = sendToGarrison(owner, { uid: 'u1', name: 'A', troops: T(300), heroIds: ['krag'], arriveAt: NOW + 5000, capacity: 20_000 });
  assert.equal(r.ok, true);
  assert.equal(owner.garrison.length, 1);
  assert.deepEqual(owner.garrison[0].heroIds, ['krag']);
  assert.equal(soldierCount(garrisonInside(owner, NOW)), 0);
  assert.equal(soldierCount(garrisonInside(owner, NOW + 5000)), 300);
});

test('Fertiges Gebäude: nur ein Trupp je Mitglied, mindestens ein Soldat', () => {
  const owner: any = { garrison: [], garrisonCapacity: 1000 };
  assert.equal(sendToGarrison(owner, { uid: 'u1', name: 'A', troops: T(0), arriveAt: NOW, capacity: 20_000 }).ok, false);
  assert.equal(sendToGarrison(owner, { uid: 'u1', name: 'A', troops: T(10), arriveAt: NOW, capacity: 20_000 }).ok, true);
  const again: any = sendToGarrison(owner, { uid: 'u1', name: 'A', troops: T(10), arriveAt: NOW, capacity: 20_000 });
  assert.equal(again.ok, false);
  assert.match(again.error, /bereits einen Trupp/);
});

test('Fertiges Gebäude: Höchstzahl gilt, die Plätze zählen auch marschierende Trupps', () => {
  const owner: any = { garrison: [], garrisonCapacity: 500 };
  assert.equal(sendToGarrison(owner, { uid: 'u1', name: 'A', troops: T(300), arriveAt: NOW + 9000, capacity: 20_000 }).ok, true);
  const r: any = sendToGarrison(owner, { uid: 'u2', name: 'B', troops: T(250), arriveAt: NOW, capacity: 20_000 });
  assert.equal(r.ok, false);
  assert.match(r.error, /Platz für 200/);
  assert.equal(sendToGarrison(owner, { uid: 'u2', name: 'B', troops: T(200), arriveAt: NOW, capacity: 20_000 }).ok, true);
  const full: any = sendToGarrison(owner, { uid: 'u3', name: 'C', troops: T(1), arriveAt: NOW, capacity: 20_000 });
  assert.match(full.error, /voll/);
});

test('Fertiges Gebäude ohne gespeicherte Höchstzahl (alte Daten): der erste Trupp legt sie fest', () => {
  const owner: any = { garrison: [{ uid: 'u9', name: 'X', troops: T(5), heroIds: [], arriveAt: NOW }] };
  const r: any = sendToGarrison(owner, { uid: 'u1', name: 'A', troops: T(10), arriveAt: NOW, capacity: 8 });
  assert.equal(r.ok, false);
  assert.match(r.error, /Platz für 3/);
  assert.equal(owner.garrisonCapacity, undefined, 'eine abgelehnte Anfrage ändert nichts');
  assert.equal(sendToGarrison(owner, { uid: 'u1', name: 'A', troops: T(3), arriveAt: NOW, capacity: 8 }).ok, true);
  assert.equal(owner.garrisonCapacity, 8);
});

// ---- Märsche auf der Karte: Abmarschzeit und Position des Bauwerks
test('Trupp merkt sich die Abmarschzeit (Baustelle und fertiges Gebäude)', () => {
  const c = site();
  sendBuilders(c, { uid: 'u1', name: 'A', troops: T(10), arriveAt: NOW + 9000, sentAt: NOW + 1000, capacity: 20_000 });
  assert.equal(c.builders[0].sentAt, NOW + 1000);
  const owner: any = { garrison: [], garrisonCapacity: 100 };
  sendToGarrison(owner, { uid: 'u2', name: 'B', troops: T(10), arriveAt: NOW + 9000, sentAt: NOW + 2000, capacity: 20_000 });
  assert.equal(owner.garrison[0].sentAt, NOW + 2000);
});

test('Heimweg kennt Bauwerk-Position und Startzeit (Zurückrufen, Abbruch, Besatzung)', () => {
  const c = site();
  sendBuilders(c, { uid: 'u1', name: 'A', troops: T(10), arriveAt: NOW, capacity: 20_000 });
  const back = recallBuilder(c, 'u1', NOW + 100, 5000)!;
  assert.equal(back.tileX, 100);
  assert.equal(back.tileY, 100);
  assert.equal(back.sentAt, NOW + 100);
  assert.equal(back.freeAt, NOW + 5100);

  const c2 = site();
  sendBuilders(c2, { uid: 'u1', name: 'A', troops: T(10), arriveAt: NOW, capacity: 20_000 });
  const [r] = cancelConstruction(c2, NOW + 100, 7000);
  assert.deepEqual([r.tileX, r.tileY, r.sentAt], [100, 100, NOW + 100]);

  const owner: any = { tileX: 42, tileY: 43, garrison: [{ uid: 'u3', name: 'C', troops: T(5), heroIds: [], arriveAt: NOW }] };
  const g = recallFromGarrison(owner, 'u3', NOW + 200, 3000)!;
  assert.deepEqual([g.tileX, g.tileY, g.sentAt], [42, 43, NOW + 200]);
});

test('sanitizeSquads behält die Abmarschzeit', () => {
  const out = sanitizeSquads([{ uid: 'u1', name: 'A', troops: T(1), heroIds: [], arriveAt: 5, sentAt: 3 }]);
  assert.equal(out[0].sentAt, 3);
});

test('Dodonest: Baustelle mit eigenem Aufwand, 10.000 Soldaten brauchen 36 Minuten', () => {
  assert.equal(CONSTRUCTION_WORK.nest, 21_600_000);
  const nest = createConstruction({ id: 'n1', kind: 'nest', tileX: 100, tileY: 100, startedAt: NOW, startedByUid: 'a' });
  assert.equal(nest.kind, 'nest');
  assert.equal(nest.workTotal, 21_600_000);
});

test('Reservierung: jedes Bauwerk mit Besatzung bindet seine Trupps, auch das Dodonest', () => {
  const garrison = [{ uid: 'a', name: 'A', troops: T(50), heroIds: ['rexar'], arriveAt: NOW }];
  for (const alli of [{ hq: { garrison } }, { hq2: { garrison } }, { nest: { garrison } }, { totems: [{ garrison }] }]) {
    assert.deepEqual(builderReservation([alli], 'a', NOW), { heroIds: ['rexar'], troops: T(50), marches: 1 }, Object.keys(alli)[0]);
  }
});

test('Platzieren: jede Bauwerksart bleibt, was sie ist (Dodonest wurde früher zum Hauptstützpunkt)', () => {
  for (const kind of Object.keys(CONSTRUCTION_WORK)) assert.equal(placementKind(kind), kind);
  assert.equal(placementKind('unbekannt'), null);
  assert.equal(placementKind('toString'), null);
  assert.equal(placementKind(undefined), null);
});

test('Platzieren: das Spiel reicht die Bauwerksart unverändert an die Karte weiter', () => {
  const src = readFileSync(new URL('../src/game/gameRuntime.js', import.meta.url), 'utf8');
  const calls = [...src.matchAll(/(?<!function )enterAlliancePlacementMode\(([^\n]*)\);/g)].map((m) => m[1]);
  assert.deepEqual(calls, ['kind', 'kind']);
});
