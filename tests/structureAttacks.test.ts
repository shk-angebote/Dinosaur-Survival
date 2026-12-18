import test from 'node:test';
import assert from 'node:assert/strict';
import { pvpReservation, tickPvp, type PvpContext } from '../src/server/pvpAttacks.ts';
import { startStructureAttack, structureArrives, type StructureContext, type StructureRef, type StructureView } from '../src/server/structureAttacks.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { MailEntry } from '../src/shared/mailboxStore.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const res = (n: number) => ({ meat: n, wood: n, stone: n, fur: n });
const blob = (slinger: number, bonfire: number) => ({
  resources: res(10_000), ember: 50, morale: 90,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: bonfire, workers: 0 }, warehouse: { level: 1, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0,
  troopTiers: { slinger: { 1: slinger }, clubman: {}, dinorider: {} },
});
function ledger(slinger: number, bonfire = 8): any {
  const r: any = reconcileEconomy(undefined, blob(slinger, bonfire), [], 'x', T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const squad = (uid: string, slinger: number, arriveAt = T0 - 1000) => ({ uid, name: uid, troops: { slinger, clubman: 0, dinorider: 0 }, heroIds: [], arriveAt, sentAt: arriveAt - 100 });

function setup(over: { atk?: number; garrison?: any[]; hp?: number; atkBonfire?: number } = {}) {
  const ledgers = new Map<string, any>([
    ['a', ledger(over.atk ?? 300, over.atkBonfire ?? 8)],
    ['b', ledger(200)],
    ['c', ledger(100)],
    ['z', ledger(300)],
  ]);
  const settlements = new Map<string, any>([
    ['a', { tileX: 10, tileY: 10, tribeName: 'Angreifer' }],
    ['b', { tileX: 200, tileY: 10, tribeName: 'Bär' }],
    ['c', { tileX: 210, tileY: 10, tribeName: 'Cäsar' }],
  ]);
  const owner: any = { garrison: over.garrison ?? [squad('b', 60), squad('c', 40)], garrisonCapacity: null, ...(over.hp != null ? { hp: over.hp, hpAt: T0 } : {}) };
  const log = { saved: [] as [number, number][], destroyed: [] as string[], announced: [] as string[], mails: [] as [string, MailEntry][] };
  let target: { tileX: number; tileY: number } | null = { tileX: 125, tileY: 100 };
  const view = (): StructureView | undefined =>
    target ? { allianceId: 'B', allianceName: 'Bären', kind: 'totem', totemId: 't1', tileX: target.tileX, tileY: target.tileY, owner } : undefined;
  const sc: StructureContext = {
    allianceOfPlayer: (uid) => (uid === 'a' ? { allianceId: 'A', totems: [{ tileX: 100, tileY: 100 }] } : uid === 'z' ? undefined : { allianceId: 'B', totems: [{ tileX: 125, tileY: 100 }] }),
    find: (id, ref: StructureRef) => (id === 'B' && ref.kind === 'totem' && ref.totemId === 't1' ? view() : undefined),
    save: (_v, hp, now) => {
      owner.hp = hp;
      owner.hpAt = now;
      log.saved.push([hp, now]);
    },
    destroy: (_v, _now, by) => void log.destroyed.push(by),
    announce: (_id, text) => void log.announced.push(text),
  };
  const ctx: PvpContext = {
    attacks: new Map(),
    ledger: (uid) => ledgers.get(uid),
    putLedger: (uid, l) => void ledgers.set(uid, l),
    settlement: (uid) => settlements.get(uid),
    sameAlliance: () => false,
    reserved: (uid) => pvpReservation(ctx.attacks.values(), uid),
    travelSec: () => 60,
    mail: (uid, mail) => void log.mails.push([uid, mail]),
    rand: () => 0.5,
    structureArrive: (a) => structureArrives(ctx, sc, a),
  };
  return { ctx, sc, ledgers, owner, log, removeTarget: () => (target = null), moveTarget: () => (target = { tileX: 400, tileY: 400 }), shiftTarget: () => (target = { tileX: 125, tileY: 101 }) };
}
const go = (w: ReturnType<typeof setup>, o: Partial<Parameters<typeof startStructureAttack>[2]> = {}) =>
  startStructureAttack(w.ctx, w.sc, { attackerUid: 'a', allianceId: 'B', ref: { kind: 'totem', totemId: 't1' }, heroIds: [], troops: { slinger: 300, clubman: 0, dinorider: 0 }, ...o }, T0);
const code = (r: ReturnType<typeof go>) => (r.ok ? 'ok' : r.code);

test('Start: Soldaten sind gebunden, Ziel ist die Besatzungs-Allianz, das eigene Schild erlischt', () => {
  const w = setup();
  w.ledgers.get('a').shieldUntil = T0 + 3_600_000;
  assert.equal(code(go(w)), 'shield_warning');
  const r = go(w, { acceptShieldLoss: true });
  assert.ok(r.ok);
  assert.equal(r.attack.defenderUid, 'structure:B');
  assert.equal(r.attack.structure?.kind, 'totem');
  assert.equal(r.attack.arrivesAt, T0 + 60_000);
  assert.equal(w.ledgers.get('a').shieldUntil, 0);
  assert.equal(pvpReservation(w.ctx.attacks.values(), 'a').troops.slinger, 300);
  assert.equal(code(go(w, { troops: { slinger: 1, clubman: 0, dinorider: 0 } })), 'invalid_troops');
});

test('Start abgelehnt: keine Allianz, zu niedriges Signalfeuer, eigene Allianz, nicht angrenzend, unbekanntes Ziel', () => {
  assert.equal(code(go(setup(), { attackerUid: 'z' })), 'no_alliance');
  assert.equal(code(go(setup({ atkBonfire: 5 }))), 'attacker_protected');
  assert.equal(code(go(setup(), { attackerUid: 'b' })), 'own_alliance');
  const far = setup();
  far.moveTarget();
  assert.equal(code(go(far)), 'not_adjacent');
  assert.equal(code(go(setup(), { ref: { kind: 'totem', totemId: 'nope' } })), 'target_unknown');
  assert.equal(code(go(setup(), { allianceId: 'Q' })), 'target_unknown');
  assert.equal(code(go(setup(), { troops: { slinger: 0, clubman: 0, dinorider: 0 } })), 'no_squad');
});

test('Sieg über eine schwache Besatzung: HP sinken, Besatzung verwundet, Berichte an alle', () => {
  const w = setup({ garrison: [squad('b', 6), squad('c', 4)] });
  const r = go(w);
  assert.ok(r.ok);
  tickPvp(w.ctx, T0 + 60_000);
  assert.equal(w.log.saved.length, 1);
  assert.equal(w.log.destroyed.length, 0);
  const [hp, at] = w.log.saved[0];
  assert.ok(hp < 10800 && hp > 0, `HP ${hp}`);
  assert.equal(at, T0 + 60_000);
  const lost = w.owner.garrison.reduce((s: number, q: any) => s + q.troops.slinger, 0);
  assert.ok(lost < 10, 'Besatzung ist kleiner geworden');
  const woundedOf = (uid: string) => (w.ledgers.get(uid).troops.pending ?? []).filter((e: any) => e.id.includes(`:d:${uid}`)).reduce((n: number, e: any) => n + e.troops.slinger, 0);
  const left = (uid: string) => w.owner.garrison.find((q: any) => q.uid === uid)?.troops.slinger ?? 0;
  assert.equal(woundedOf('b') + left('b'), 6, 'was verwundet ist, steht nicht mehr in der Besatzung');
  assert.equal(woundedOf('c') + left('c'), 4);
  assert.ok(woundedOf('b') + woundedOf('c') > 0, 'es gab Verwundete');
  const titles = w.log.mails.map(([uid, m]) => `${uid}:${m.title}`);
  assert.ok(titles.includes('a:Angriff auf ein Bauwerk gewonnen'));
  assert.ok(titles.includes('b:Dein Bauwerk wurde beschädigt'));
  assert.ok(titles.includes('c:Dein Bauwerk wurde beschädigt'));
  assert.equal(w.log.announced.length, 1);
  assert.match(w.log.announced[0], /angegriffen und .* Schaden/);
});

test('Starke Besatzung: Angriff scheitert, kein Schaden, Angreifer verliert Soldaten bei der Heimkehr', () => {
  const w = setup({ garrison: [squad('b', 200), squad('c', 100)], atk: 20 });
  assert.ok(go(w, { troops: { slinger: 20, clubman: 0, dinorider: 0 } }).ok);
  tickPvp(w.ctx, T0 + 60_000);
  assert.equal(w.log.saved[0][0], 10800, 'unbeschädigt');
  assert.equal(w.log.destroyed.length, 0);
  assert.ok(w.log.mails.some(([uid, m]) => uid === 'b' && m.title === 'Angriff auf dein Bauwerk abgewehrt'));
  assert.equal(w.ledgers.get('a').troops.pending, undefined, 'noch nichts gebucht, die Truppen sind unterwegs');
  tickPvp(w.ctx, T0 + 120_000);
  assert.ok(w.ledgers.get('a').troops.pending?.some((e: any) => e.id.endsWith(':a')), 'Verluste bei der Heimkehr gebucht');
  assert.equal(w.ctx.attacks.size, 0);
});

test('Leere Besatzung: der Angreifer gewinnt und macht Schaden', () => {
  const w = setup({ garrison: [] });
  assert.ok(go(w).ok);
  tickPvp(w.ctx, T0 + 60_000);
  assert.ok(w.log.saved[0][0] < 10800);
});

test('Bauwerk mit wenig HP wird zerstört, nicht gespeichert', () => {
  const w = setup({ garrison: [], hp: 5 });
  assert.ok(go(w).ok);
  tickPvp(w.ctx, T0 + 60_000);
  assert.deepEqual(w.log.destroyed, ['Angreifer']);
  assert.equal(w.log.saved.length, 0);
  assert.ok(w.log.mails.some(([uid, m]) => uid === 'a' && m.title === 'Bauwerk zerstört'));
  assert.match(w.log.announced[0], /zerstört!/);
});

test('Besatzung, die noch marschiert, verteidigt nicht und verliert nichts', () => {
  const w = setup({ garrison: [squad('b', 5), squad('c', 90, T0 + 10 * 60_000)] });
  assert.ok(go(w).ok);
  tickPvp(w.ctx, T0 + 60_000);
  const c = w.owner.garrison.find((q: any) => q.uid === 'c');
  assert.equal(c.troops.slinger, 90);
  assert.equal(w.ledgers.get('c').troops.pending, undefined);
  assert.ok(!w.log.mails.some(([uid]) => uid === 'c'), 'wer nicht drin war, bekommt keinen Kampfbericht');
});

test('Ziel verschwunden oder verlegt: Angriff abgebrochen, keine Verluste', () => {
  for (const how of ['removeTarget', 'moveTarget', 'shiftTarget'] as const) {
    const w = setup();
    assert.ok(go(w).ok);
    w[how]();
    tickPvp(w.ctx, T0 + 60_000);
    assert.equal(w.log.saved.length + w.log.destroyed.length, 0);
    assert.ok(w.log.mails.some(([uid, m]) => uid === 'a' && m.title === 'Angriff abgebrochen'));
    tickPvp(w.ctx, T0 + 120_000);
    assert.equal(w.ledgers.get('a').troops.pending, undefined);
    assert.equal(w.ctx.attacks.size, 0);
  }
});

test('Bei der Ankunft zählt die Lage von dort: wer inzwischen die Allianz verlassen hat, kämpft nicht mehr', () => {
  const w = setup();
  assert.ok(go(w).ok);
  const sc2: StructureContext = { ...w.sc, allianceOfPlayer: () => undefined };
  const a = [...w.ctx.attacks.values()][0];
  structureArrives(w.ctx, sc2, a);
  assert.ok(w.log.mails.some(([, m]) => m.title === 'Angriff abgebrochen'));
  assert.equal(w.log.saved.length, 0);
});

test('Die Besatzung hat das Bauwerk bis zur Ankunft repariert', () => {
  // 100 Soldaten x 10.060 s = 1.006 HP Reparatur; ohne sie wäre das Bauwerk mit 100 HP sofort zerstört
  const w = setup({ garrison: [squad('b', 100)], hp: 100 });
  w.owner.hpAt = T0 - 10_000_000;
  assert.ok(go(w, { troops: { slinger: 300, clubman: 0, dinorider: 0 } }).ok);
  tickPvp(w.ctx, T0 + 60_000);
  assert.equal(w.log.destroyed.length, 0);
  assert.ok(w.log.saved[0][0] > 100, `HP ${w.log.saved[0][0]}`);
});

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';

test('Speicherung: HP und Reparaturzeitpunkt von HQ, zweitem HQ und Totem bleiben erhalten, unbeschädigt bleibt ohne Feld', () => {
  const s = new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'siege-'))));
  const hq = { tileX: 100, tileY: 100, fieldSize: 35, builtAt: 1, builtByUid: 'u1', builtByTribeName: 'A', hp: 1234.7, hpAt: 99 };
  const a = s.normalizeAlliance({
    allianceId: 'a1', name: 'Bund', tag: 'BND', leaderUid: 'u1', leaderTribeName: 'A', createdAt: 1,
    members: [{ uid: 'u1', tribeName: 'A', rank: 5, joinedAt: 1, power: 1, contributionXp: 0 }],
    skills: {}, hq, hq2: { ...hq, tileX: 600, tileY: 600, hp: 0 },
    totems: [{ totemId: 't1', tileX: 120, tileY: 100, fieldSize: 25, builtAt: 1, builtByUid: 'u1', builtByTribeName: 'A', hp: 50, hpAt: 7 }, { totemId: 't2', tileX: 130, tileY: 110, fieldSize: 25, builtAt: 1, builtByUid: 'u1', builtByTribeName: 'A' }],
  } as any);
  assert.equal(a.hq!.hp, 1234);
  assert.equal(a.hq!.hpAt, 99);
  assert.equal(a.hq2!.hp, 0);
  assert.equal(a.totems[0].hp, 50);
  assert.equal(a.totems[0].hpAt, 7);
  assert.equal(a.totems[1].hp, undefined);
});
