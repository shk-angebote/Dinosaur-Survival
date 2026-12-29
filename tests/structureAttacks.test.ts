import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeCompanions } from '../src/shared/companionRules.ts';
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

function setup(over: { atk?: number; garrison?: any[]; hp?: number; atkBonfire?: number; kind?: 'nest' } = {}) {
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
    target ? { allianceId: 'B', allianceName: 'Bären', kind: over.kind ?? 'totem', ...(over.kind ? {} : { totemId: 't1' }), tileX: target.tileX, tileY: target.tileY, owner } : undefined;
  const sc: StructureContext = {
    allianceOfPlayer: (uid) => (uid === 'a' ? { allianceId: 'A', totems: [{ tileX: 100, tileY: 100 }] } : uid === 'z' ? undefined : { allianceId: 'B', totems: [{ tileX: 125, tileY: 100 }] }),
    find: (id, ref: StructureRef) => (id === 'B' && (over.kind ? ref.kind === over.kind : ref.kind === 'totem' && ref.totemId === 't1') ? view() : undefined),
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

import { removeDestroyedStructure } from '../src/shared/structureSiege.ts';
import { activeTotems } from '../src/shared/allianceConfig.ts';

const P = (tileX: number, tileY: number) => ({ tileX, tileY });
const layout = () => ({
  hq: P(100, 100),
  hq2: P(500, 500),
  // t1 hängt am HQ, t2 an t1, t3 am zweiten HQ, t4 steht frei (keine Verbindung)
  totems: [
    { totemId: 't1', ...P(127, 100) },
    { totemId: 't2', ...P(152, 100) },
    { totemId: 't3', ...P(527, 500) },
    { totemId: 't4', ...P(900, 900) },
  ],
});
const ids = (a: { hq?: any; hq2?: any; totems: { totemId: string; tileX: number; tileY: number }[] }) => activeTotems(a).map((t) => t.totemId);

test('Aktive Totems: nur was über eine Kette am HQ oder zweiten HQ hängt', () => {
  assert.deepEqual(ids(layout()), ['t1', 't2', 't3']);
  assert.deepEqual(ids({ ...layout(), hq2: null }), ['t1', 't2']);
  assert.deepEqual(ids({ ...layout(), hq: null, hq2: null }), []);
});

test('Zerstörung: Totems bleiben stehen, nur das Ziel verschwindet', () => {
  const a: any = layout();
  const hit = removeDestroyedStructure(a, 'hq', undefined);
  assert.equal(hit.length, 1, 'nur der Hauptstützpunkt');
  assert.equal(a.hq, null);
  assert.deepEqual(a.hq2, P(500, 500), 'das zweite HQ steht eigenständig weiter');
  assert.equal(a.totems.length, 4, 'kein Totem verschwindet');
  assert.deepEqual(ids(a), ['t3'], 't1 und t2 ruhen, t3 hängt am zweiten HQ');

  const b: any = layout();
  removeDestroyedStructure(b, 'hq2', undefined);
  assert.equal(b.totems.length, 4);
  assert.deepEqual(ids(b), ['t1', 't2'], 't3 ruht, weil das zweite HQ fehlt');

  const c: any = layout();
  const gone = removeDestroyedStructure(c, 'totem', 't1');
  assert.equal(gone.length, 1);
  assert.deepEqual(c.totems.map((t: any) => t.totemId), ['t2', 't3', 't4']);
  assert.deepEqual(ids(c), ['t3'], 't2 hängt ohne t1 in der Luft und ruht');
});

test('Normalisierer markiert ruhende Totems, und sie besitzen keine Sammelstellen mehr', () => {
  const s = new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'inactive-'))));
  const mk = (extra: object) => ({
    allianceId: 'a1', name: 'Bund', tag: 'BND', leaderUid: 'u1', leaderTribeName: 'A', createdAt: 1,
    members: [{ uid: 'u1', tribeName: 'A', rank: 5, joinedAt: 1, power: 1, contributionXp: 0 }],
    skills: {}, ...extra,
  });
  const hq = { ...P(100, 100), fieldSize: 35, builtAt: 1, builtByUid: 'u1', builtByTribeName: 'A' };
  const totem = (id: string, x: number, y: number) => ({ totemId: id, ...P(x, y), fieldSize: 25, builtAt: 1, builtByUid: 'u1', builtByTribeName: 'A' });
  const onlyHq2 = s.normalizeAlliance(mk({ hq: null, hq2: hq, totems: [] }) as any);
  assert.ok(onlyHq2.hq2, 'zweites HQ bleibt auch ohne Hauptstützpunkt');
  const withHq = s.normalizeAlliance(mk({ hq, totems: [totem('t1', 127, 100), totem('t4', 900, 900)] }) as any);
  assert.equal(withHq.totems[0].inactive, undefined);
  assert.equal(withHq.totems[1].inactive, true);

  const noHq = s.normalizeAlliance(mk({ hq: null, totems: [totem('t1', 127, 100)] }) as any);
  assert.equal(noHq.totems.length, 1, 'das Totem bleibt erhalten');
  assert.equal(noHq.totems[0].inactive, true);
  // Flag verschwindet wieder, sobald die Verbindung zurück ist
  const back = s.normalizeAlliance({ ...noHq, hq } as any);
  assert.equal(back.totems[0].inactive, undefined);

  const node = { nodeId: 'n1', name: 'N', resource: 'wood', tileX: 127, tileY: 100, ratePerMin: 1, ownerAllianceId: null, ownerAllianceTag: null, ownerAllianceName: null, ownerEmblemColor: null, capturedByStructureId: null, totalHarvested: 0, lastHarvestAt: 0 };
  s.allianceNodes.clear();
  s.allianceNodes.set('n1', node as any);
  s.upsertAlliance(mk({ hq, totems: [totem('t1', 127, 100)] }) as any);
  s.recomputeAllianceNodeOwnership(1);
  assert.equal(s.allianceNodes.get('n1')!.ownerAllianceId, 'a1');
  s.upsertAlliance(mk({ hq: null, totems: [totem('t1', 127, 100)] }) as any);
  s.recomputeAllianceNodeOwnership(2);
  assert.equal(s.allianceNodes.get('n1')!.ownerAllianceId, null, 'ruhendes Totem gibt die Sammelstelle frei');
});

import { pvpOverview } from '../src/server/pvpAttacks.ts';

test('Warnung: jedes Mitglied der angegriffenen Allianz sieht den Angriff, Fremde und der Angreifer nicht als eingehend', () => {
  const w = setup();
  assert.ok(go(w).ok);
  const list = w.ctx.attacks.values();
  const forB = pvpOverview(w.ctx.attacks.values(), 'someMember', 'B');
  assert.equal(forB.incoming.length, 1);
  assert.deepEqual(forB.incoming[0].structure, { kind: 'totem', tileX: 125, tileY: 100 });
  assert.equal(forB.incoming[0].attackerName, 'Angreifer');
  assert.equal(pvpOverview(w.ctx.attacks.values(), 'x', 'Q').incoming.length, 0);
  assert.equal(pvpOverview(w.ctx.attacks.values(), 'x').incoming.length, 0);
  const mine = pvpOverview(w.ctx.attacks.values(), 'a', 'A');
  assert.equal(mine.incoming.length, 0);
  assert.equal(mine.own.length, 1);
  void list;
  tickPvp(w.ctx, T0 + 60_000);
  assert.equal(pvpOverview(w.ctx.attacks.values(), 'someMember', 'B').incoming.length, 0, 'nach der Ankunft keine Warnung mehr');
});

test('Dodonest als Ziel: Angriff gewinnt gegen schwache Besatzung, HP sinken vom Nest-Höchstwert (21.600)', () => {
  const w = setup({ kind: 'nest', garrison: [squad('b', 6), squad('c', 4)] });
  const r = go(w, { ref: { kind: 'nest' } });
  assert.ok(r.ok, JSON.stringify(r));
  tickPvp(w.ctx, T0 + 60_000);
  assert.equal(w.log.saved.length, 1);
  const [hp] = w.log.saved[0];
  assert.ok(hp < 21600 && hp > 0, `HP ${hp}`);
  assert.ok(w.log.mails.some(([, m]) => m.body.includes('Dodonest')), 'Bericht nennt das Dodonest');
  assert.ok(code(go(w, { ref: { kind: 'totem', totemId: 'x' } })) !== 'ok', 'anderes Ziel nicht gefunden');
});

test('Angriff auf ein Bauwerk: Braks „Arena-Zorn“ stärkt den Trupp', () => {
  const w = setup();
  w.ledgers.get('a').heroes = { brak: { level: 1, stars: 1, starTier: 0, shards: 0, unlocked: true, skills: { pvp: [1, 1, 1], pve: [1, 1, 1] } } };
  const r = go(w, { heroIds: ['brak'] });
  assert.ok(r.ok);
  assert.equal(r.attack.force.bonusPct, 12);
});

test('Besatzung im Bauwerk: Forschung „Schildwall“ und Helden senken die Verluste, jeder Trupp nach seinem eigenen Buch', () => {
  const lostOf = (prepare: (w: ReturnType<typeof setup>) => void) => {
    const w = setup({ garrison: [{ ...squad('b', 100), heroIds: ['rexar'] }, squad('c', 100)] });
    prepare(w);
    assert.ok(go(w).ok);
    tickPvp(w.ctx, T0 + 60_000);
    return (uid: string) => 100 - w.owner.garrison.find((q: any) => q.uid === uid).troops.slinger;
  };
  // Ein Soldat mehr oder weniger kommt vom Aufteilen und Runden
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1.5, `${a} statt ${b}`);
  const plain = lostOf(() => {});
  assert.ok(plain('c') >= 16);
  near(plain('b'), plain('c'));
  // Rexar „Horn-Ansturm“ auf Stufe 1: 25 % weniger
  const hero = lostOf((w) => { w.ledgers.get('b').heroes = { rexar: { level: 1, stars: 1, starTier: 0, shards: 0, unlocked: true, skills: { pvp: [1, 1, 1], pve: [1, 1, 1] } } }; });
  near(hero('b'), hero('c') * 0.75);
  // „Schildwall“ Stufe 5: 20 % weniger
  const shield = lostOf((w) => { w.ledgers.get('c').inputs.completedTechs = [1, 2, 3, 4, 5].map((lv) => `war_losses_${lv}`); });
  near(shield('c'), shield('b') * 0.8);
});

test('Bericht: Angreifer und Besatzung sehen die Begleiter beider Seiten', () => {
  const w = setup({ garrison: [squad('b', 60), squad('c', 40)] });
  const pets = { wolf: { unlocked: true, level: 3 }, bear: { unlocked: true, level: 7, gear: { head: { tier: 1, level: 2 } } } };
  w.ledgers.get('a').companions = sanitizeCompanions({ pets, active: 'wolf' });
  w.ledgers.get('c').companions = sanitizeCompanions({ pets, active: 'bear' });
  assert.ok(go(w).ok);
  tickPvp(w.ctx, T0 + 60_000);
  assert.deepEqual(w.log.mails.map(([uid]) => uid).sort(), ['a', 'b', 'c']);
  for (const [, mail] of w.log.mails) {
    assert.deepEqual(mail.companions!.map((c) => [c.side, c.name, c.id, c.level, c.gear]), [['attacker', 'Angreifer', 'wolf', 3, {}], ['defender', 'c', 'bear', 7, { head: { tier: 1, level: 2 } }]]);
  }
});
