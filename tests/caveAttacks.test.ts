import test from 'node:test';
import assert from 'node:assert/strict';
import { caveArrivals, startCaveAttack, type CaveContext } from '../src/server/caveAttacks.ts';
import { createCaves, evictFromCaves, settleCaves } from '../src/server/caves.ts';
import { homeTroops } from '../src/server/economyCombat.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { awayHeroes } from '../src/server/economyGather.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { applyPendingCasualties } from '../src/server/economyTroops.ts';
import { nestReservation } from '../src/server/nests.ts';
import { loadPvpAttacks, pvpReservation, tickPvp } from '../src/server/pvpAttacks.ts';
import { mergeReservations } from '../src/server/rallyTroops.ts';
import { villagePoint } from '../src/shared/marchRules.ts';
import type { MailEntry } from '../src/shared/mailboxStore.ts';

const MIN = 60_000;
const START = Date.UTC(2027, 0, 1, 19);
const END = START + 30 * MIN;
const NOW = START + MIN;
/** Wächter, die schon ein kleiner Trupp besiegt. Ein Schleuderer hat Stärke 14. */
const GUARDS = 500;
const ALLIANCES: Record<string, { allianceId: string; tag: string; name: string; members: { uid: string }[] }> = {
  A: { allianceId: 'A', tag: 'GLU', name: 'Glutwächter', members: [] },
  B: { allianceId: 'B', tag: 'BÄR', name: 'Bären', members: [] },
};

const blob = (slinger: number, bonfire: number) => ({
  resources: { meat: 100, wood: 100, stone: 100, fur: 100 }, ember: 50, morale: 90,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: bonfire, workers: 0 }, warehouse: { level: 1, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0,
  troopTiers: { slinger: { 1: slinger }, clubman: {}, dinorider: {} },
});
const hero = () => ({ unlocked: true, level: 1, stars: 1, starTier: 0, shards: 0, skills: { pvp: [1, 1, 1], pve: [1, 1, 1] } });
function ledger(slinger: number, bonfire = 6): any {
  const r: any = reconcileEconomy(undefined, blob(slinger, bonfire), [], 'x', START, { authoritative: true });
  assert.ok(r.ok);
  return { ...r.ledger, heroes: { rexar: hero(), kaya: hero(), aurelia: hero(), valkor: hero() } };
}

/** Laufender Kampf mit Allianz A (a1 bis a3), Allianz B (b1, b2) und einem Spieler ohne Allianz. Jeder hat 1.000 Schleuderer. */
function setup(over: { previous?: string[] } = {}) {
  const caves = createCaves();
  (over.previous ?? []).forEach((allianceId, i) => (Object.values(caves.caves)[i].owner = { allianceId, ms: 1, members: [] }));
  const settle = (nowMs: number) => settleCaves(caves, { startsAt: START, endsAt: END }, nowMs, GUARDS, (id) => ALLIANCES[id]);
  settle(START);
  const team = new Map([['a1', 'A'], ['a2', 'A'], ['a3', 'A'], ['b1', 'B'], ['b2', 'B']]);
  const ledgers = new Map<string, any>(['a1', 'a2', 'a3', 'b1', 'b2', 'solo'].map((uid) => [uid, ledger(1000)]));
  const mails: [string, MailEntry][] = [];
  const rings: string[] = [];
  const state = { on: true, open: true, travelSec: 60 };
  const cc: CaveContext = {
    attacks: new Map(),
    ledger: (uid) => ledgers.get(uid),
    putLedger: (uid, l) => void ledgers.set(uid, l),
    settlement: (uid) => ({ tileX: 10, tileY: 10, tribeName: `Stamm ${uid}` }),
    sameAlliance: () => false,
    reserved: (uid) => mergeReservations(pvpReservation(cc.attacks.values(), uid), nestReservation(caves.caves, uid)),
    travelSec: () => state.travelSec,
    mail: (uid, mail) => void mails.push([uid, mail]),
    rand: () => 0.5,
    caves,
    cavesOn: () => state.on,
    caveOpen: () => state.open,
    allianceOf: (uid) => ALLIANCES[team.get(uid) ?? ''],
    shieldDropped: (uid) => void rings.push(uid),
  };
  const send = (uid: string, caveId: string, slinger: number, nowMs = NOW, more: Record<string, unknown> = {}) =>
    startCaveAttack(cc, { attackerUid: uid, caveId, heroIds: [], troops: { slinger, clubman: 0, dinorider: 0 }, ...more }, nowMs);
  const sent = (...args: Parameters<typeof send>) => {
    const r = send(...args);
    assert.ok(r.ok, r.ok ? '' : r.code);
    return r.attack;
  };
  const code = (...args: Parameters<typeof send>) => {
    const r = send(...args);
    return r.ok ? 'ok' : r.code;
  };
  /** Was der Server alle 3 Sekunden tut: Ankünfte, Zeitplan, Heimkehrer. */
  const tick = (nowMs: number) => {
    const arrivals = caveArrivals(cc, nowMs);
    const events = settle(nowMs);
    tickPvp(cc, nowMs);
    return { ...arrivals, events };
  };
  /** Die Höhle gehört schon jemandem: Trupps dieser Spieler sind angekommen. */
  const hold = (caveId: string, squads: Record<string, number>, nowMs = NOW) => {
    Object.entries(squads).forEach(([uid, n], i) => sent(uid, caveId, n, nowMs + i, { acceptShieldLoss: true }));
    tick(nowMs + 61_000);
    mails.length = 0;
  };
  const cave = (id = 'cave_west') => caves.caves[id];
  const inside = (id = 'cave_west') => Object.fromEntries(cave(id).contributions.map((c) => [c.uid, c.troops.slinger]));
  /** Wo die Schleuderer stecken: frei, gebunden (unterwegs oder in einer Höhle), als Verlust vorgemerkt. */
  const soldiers = (uid: string) => {
    const l = ledgers.get(uid);
    const pending = (l.troops.pending ?? []).reduce((n: number, e: any) => n + e.troops.slinger, 0);
    const bound = cc.reserved(uid).troops.slinger;
    return { free: homeTroops(l).slinger - bound - pending, bound, pending };
  };
  const pendingOf = (uid: string) => (ledgers.get(uid).troops.pending ?? []).map((e: any) => [e.mode, e.troops.slinger]);
  const minutes = (id = 'cave_west') => Object.fromEntries(Object.entries(cave(id).holds ?? {}).map(([k, h]) => [k, h.ms / MIN]));
  const mailsOf = (uid: string) => mails.filter(([to]) => to === uid).map(([, m]) => m);
  return { cc, caves, team, ledgers, mails, rings, state, send, sent, code, tick, hold, cave, inside, soldiers, pendingOf, minutes, mailsOf };
}

// ---- Losschicken -----------------------------------------------------------------------------------------------

test('Start: Der Trupp läuft zur Mitte der Höhle, ist gebunden, und der Feuerring erlischt', () => {
  const w = setup();
  w.ledgers.get('a1').shieldUntil = END;
  assert.equal(w.code('a1', 'cave_west', 200), 'shield_warning');
  assert.equal(w.ledgers.get('a1').shieldUntil, END, 'ohne Bestätigung brennt er weiter');
  assert.equal(w.cc.attacks.size, 0);
  const a = w.sent('a1', 'cave_west', 200, NOW, { heroIds: ['rexar'], acceptShieldLoss: true });
  assert.deepEqual(a.cave, { caveId: 'cave_west', startsAt: START });
  assert.equal(a.defenderName, 'Dino-Höhle West');
  assert.deepEqual(villagePoint(a.targetTile), { xPct: 20, yPct: 50 });
  assert.deepEqual([a.arrivesAt, a.returnsAt, a.status], [NOW + MIN, NOW + 2 * MIN, 'outbound']);
  assert.equal(w.ledgers.get('a1').shieldUntil, 0);
  assert.deepEqual(w.soldiers('a1'), { free: 800, bound: 200, pending: 0 });
  assert.equal(w.code('a1', 'cave_west', 1, NOW, { heroIds: ['rexar'] }), 'invalid_heroes', 'derselbe Held geht nicht zweimal los');
});

test('Start abgelehnt: Jeder Grund hat seine Kennung, und nichts wird verändert', () => {
  const w = setup();
  const before = structuredClone([...w.ledgers]);
  for (const id of ['cave_x', '', '__proto__', 'constructor', undefined, 5, {}]) assert.equal(w.code('a1', id as string, 100), 'no_cave', String(id));
  assert.equal(w.code('a1', 'cave_west', 100, START - 1), 'cave_closed', 'vor dem Beginn');
  assert.equal(w.code('a1', 'cave_west', 100, END), 'cave_closed', 'nach dem Ende');
  w.state.on = false;
  assert.equal(w.code('a1', 'cave_west', 100), 'cave_closed', 'abgeschaltet');
  w.state.on = true;
  w.state.open = false;
  assert.equal(w.code('a1', 'cave_west', 100), 'locked', 'im Nebel');
  w.state.open = true;
  assert.equal(w.code('fremd', 'cave_west', 100), 'no_ledger');
  assert.equal(w.code('solo', 'cave_west', 100), 'no_alliance');
  assert.equal(w.code('a1', 'cave_west', 0), 'no_squad');
  assert.equal(w.code('a1', 'cave_west', 1001), 'invalid_troops');
  assert.equal(w.code('a1', 'cave_west', 301), 'march_size');
  assert.equal(w.code('a1', 'cave_west', 100, NOW, { heroIds: ['mira'] }), 'invalid_heroes');
  assert.deepEqual([...w.ledgers], before);
  w.ledgers.set('a1', ledger(1000, 5));
  assert.equal(w.code('a1', 'cave_west', 100), 'bonfire');
  assert.equal(w.cc.attacks.size, 0);
  assert.equal(w.mails.length, 0);
});

test('Start: Käme der Trupp erst zum Kampfende an, bleibt er zu Hause und der Feuerring brennt weiter', () => {
  const w = setup();
  w.ledgers.get('a1').shieldUntil = END + MIN;
  assert.equal(w.code('a1', 'cave_west', 100, END - MIN), 'too_late', 'auch ohne Bestätigung gleich der richtige Grund');
  assert.equal(w.code('a1', 'cave_west', 100, END - MIN, { acceptShieldLoss: true }), 'too_late');
  assert.equal(w.ledgers.get('a1').shieldUntil, END + MIN);
  assert.equal(w.code('a1', 'cave_west', 100, END - MIN - 1, { acceptShieldLoss: true }), 'ok');
});

// ---- Kampf -----------------------------------------------------------------------------------------------------

test('Sieg über die Wächter: Der Trupp bleibt gebunden in der Höhle, die Zeit läuft ab seiner Ankunft', () => {
  const w = setup();
  const a = w.sent('a1', 'cave_west', 200, NOW, { heroIds: ['rexar'] });
  assert.equal(w.tick(a.arrivesAt - 1).changed, false);
  const r = w.tick(a.arrivesAt + 2500);
  assert.equal(r.changed, true);
  assert.deepEqual(r.back, [], 'niemand läuft heim');
  assert.equal(w.cc.attacks.size, 0);
  const c = w.cave();
  assert.deepEqual([c.holderUid, c.holderTribeName, c.holderSide, c.holderSince], ['a1', 'Stamm a1', 'a:A', a.arrivesAt]);
  assert.equal(c.garrisonCapacity, 20_000);
  assert.deepEqual(w.inside(), { a1: 188 });
  assert.deepEqual(w.pendingOf('a1'), [['capacity', 12]]);
  assert.deepEqual(w.soldiers('a1'), { free: 800, bound: 188, pending: 12 });
  assert.ok(awayHeroes(w.ledgers.get('a1'), w.cc.reserved('a1')).has('rexar'));
  const [mail] = w.mailsOf('a1');
  assert.deepEqual([mail.title, mail.outcome, mail.summary, mail.combatRole], ['Kampf um die Dino-Höhle West gewonnen', 'victory', 'Gegner: Raptor-Rudel', 'attacker']);
  assert.equal(w.mails.length, 1);
  assert.deepEqual(w.tick(END).events, [{ type: 'result', won: [{ caveId: 'cave_west', allianceId: 'A', ms: END - a.arrivesAt }] }]);
  assert.deepEqual(w.soldiers('a1'), { free: 988, bound: 0, pending: 12 }, 'nach dem Kampf sind alle Überlebenden sofort zu Hause');
});

test('Niederlage: Der Trupp läuft geschwächt heim, die Verluste sind genau einmal gebucht', () => {
  const w = setup();
  w.cave().garrisonPower = 1_000_000;
  const a = w.sent('a1', 'cave_west', 200, NOW, { heroIds: ['rexar'] });
  const r = w.tick(a.arrivesAt);
  assert.deepEqual(r.back.map((x) => x.attackId), [a.attackId]);
  assert.equal(w.cave().holderUid, null);
  assert.deepEqual(w.minutes(), {});
  assert.deepEqual(w.pendingOf('a1'), [['split', 64]]);
  assert.deepEqual(w.soldiers('a1'), { free: 800, bound: 136, pending: 64 });
  assert.ok(awayHeroes(w.ledgers.get('a1'), w.cc.reserved('a1')).has('rexar'), 'der Held ist noch unterwegs');
  assert.deepEqual([w.mails.length, w.mails[0][1].title, w.mails[0][1].outcome], [1, 'Kampf um die Dino-Höhle West verloren', 'defeat']);
  assert.match(w.mails[0][1].body, /3 Soldaten sind gefallen, 61 liegen verletzt im Krankenzelt/);
  w.tick(a.returnsAt - 1);
  assert.equal(w.cc.attacks.size, 1);
  w.tick(a.returnsAt);
  assert.equal(w.cc.attacks.size, 0);
  assert.deepEqual(w.pendingOf('a1'), [['split', 64]]);
  assert.deepEqual(w.soldiers('a1'), { free: 936, bound: 0, pending: 64 });
  applyPendingCasualties(w.ledgers.get('a1').troops);
  assert.deepEqual(w.soldiers('a1'), { free: 936, bound: 0, pending: 0 });
});

test('Hinausgeworfen: Neue Besitzer, Zeit der alten bleibt stehen, Überlebende und Helden sind sofort frei', () => {
  const w = setup();
  w.sent('a1', 'cave_west', 100, NOW, { heroIds: ['rexar'] });
  w.tick(NOW + MIN);
  w.sent('a2', 'cave_west', 60, NOW + 2 * MIN);
  w.tick(NOW + 3 * MIN);
  w.mails.length = 0;
  const [in1, in2] = [w.inside().a1, w.inside().a2];
  const before = w.soldiers('a1');
  const attack = w.sent('b1', 'cave_west', 300, NOW + 10 * MIN);
  w.tick(attack.arrivesAt);
  assert.deepEqual([w.cave().holderSide, Object.keys(w.inside())], ['a:B', ['b1']]);
  assert.equal(w.minutes()['a:A'], 10);
  for (const [uid, n] of [['a1', in1], ['a2', in2]] as const) {
    const s = w.soldiers(uid);
    assert.equal(s.bound, 0, uid);
    assert.equal(s.free + s.pending, 1000, 'niemand doppelt, niemand verloren');
    assert.equal(w.pendingOf(uid).at(-1)[0], 'capacity');
    assert.ok(w.pendingOf(uid).at(-1)[1] < n);
    const [mail] = w.mailsOf(uid);
    assert.deepEqual([mail.title, mail.outcome, mail.summary, mail.combatRole], ['Aus der Dino-Höhle West vertrieben', 'defeat', 'Angreifer: Stamm b1', 'defender']);
  }
  assert.ok(w.soldiers('a1').pending > before.pending, 'alte und neue Verluste stehen beide im Buch');
  assert.equal(w.pendingOf('a1').length, 2);
  assert.equal(awayHeroes(w.ledgers.get('a1'), w.cc.reserved('a1')).size, 0);
  assert.equal(w.mailsOf('b1')[0].summary, 'Gegner: Stamm a1');
});

test('Abgewehrt: Die Besatzung bleibt, ihre Verwundeten kommen ins Krankenzelt, jeder Verteidiger bekommt einen Bericht', () => {
  const w = setup();
  w.hold('cave_west', { a1: 300, a2: 300 });
  const before = w.inside();
  const attack = w.sent('b1', 'cave_west', 100, NOW + 5 * MIN);
  w.tick(attack.arrivesAt);
  assert.equal(w.cave().holderSide, 'a:A');
  assert.deepEqual(w.pendingOf('b1').map((p: any) => p[0]), ['split']);
  for (const uid of ['a1', 'a2']) {
    const [mode, lost] = w.pendingOf(uid).at(-1);
    assert.equal(mode, 'infirmary');
    assert.equal(w.inside()[uid], before[uid] - lost);
    const s = w.soldiers(uid);
    assert.equal(s.free + s.bound + s.pending, 1000);
    assert.deepEqual([w.mailsOf(uid)[0].title, w.mailsOf(uid)[0].outcome], ['Angriff auf die Dino-Höhle West abgewehrt', 'victory']);
  }
});

// ---- Nachfüllen ------------------------------------------------------------------------------------------------

test('Nachfüllen: kein Kampf, keine Verluste, kein Bericht, und der Feuerring brennt weiter', () => {
  const w = setup();
  w.hold('cave_west', { a1: 200 });
  w.ledgers.get('a2').shieldUntil = END;
  const a = w.sent('a2', 'cave_west', 100, NOW + 5 * MIN, { heroIds: ['kaya'] });
  w.tick(a.arrivesAt);
  assert.deepEqual(w.inside(), { a1: 188, a2: 100 });
  assert.equal(w.cave().holderUid, 'a1');
  assert.equal(w.ledgers.get('a2').shieldUntil, END);
  assert.deepEqual(w.rings, []);
  assert.deepEqual(w.pendingOf('a2'), []);
  assert.equal(w.cc.attacks.size, 0);
  assert.equal(w.mails.length, 0);
  assert.deepEqual(w.soldiers('a2'), { free: 900, bound: 100, pending: 0 });
});

test('Nachfüllen: Mehr als Platz ist, lehnt der Server ab; wird es unterwegs eng, kehrt der Rest um', () => {
  const w = setup();
  w.hold('cave_west', { a1: 200 });
  w.cave().garrisonCapacity = 188 + 50;
  const full = w.send('a2', 'cave_west', 51, NOW + 5 * MIN);
  assert.ok(!full.ok);
  assert.deepEqual([full.code, full.error], ['garrison_full', 'Die Besatzung ist voll (noch 50 Plätze frei).']);
  w.sent('a2', 'cave_west', 40, NOW + 5 * MIN);
  const late = w.sent('a3', 'cave_west', 40, NOW + 5 * MIN + 1, { heroIds: ['kaya'] });
  const last = w.sent('a1', 'cave_west', 30, NOW + 5 * MIN + 2);
  const r = w.tick(last.arrivesAt);
  assert.deepEqual(w.inside(), { a1: 188, a2: 40, a3: 10 });
  assert.deepEqual(r.back.map((a) => [a.attackerUid, a.force.troops.slinger, a.force.heroIds]), [['a3', 30, []], ['a1', 30, []]]);
  assert.deepEqual(w.soldiers('a3'), { free: 960, bound: 40, pending: 0 });
  assert.equal(w.mailsOf('a2').length, 0);
  assert.equal(w.mailsOf('a3')[0].title, 'Kein Platz in der Dino-Höhle West');
  assert.match(w.mailsOf('a3')[0].body, /30 Soldaten kehren um/);
  w.tick(late.returnsAt + 1);
  assert.deepEqual(w.soldiers('a3'), { free: 990, bound: 10, pending: 0 });
});

test('Höchstens 3 Helden je Spieler in der Besatzung, auch wenn zwei Trupps gleichzeitig unterwegs sind', () => {
  const w = setup();
  w.sent('a1', 'cave_west', 200, NOW, { heroIds: ['rexar'] });
  w.tick(NOW + MIN);
  assert.equal(w.code('a1', 'cave_west', 10, NOW + 2 * MIN, { heroIds: ['kaya', 'aurelia', 'valkor'] }), 'invalid_heroes');
  w.sent('a1', 'cave_west', 10, NOW + 2 * MIN, { heroIds: ['kaya', 'aurelia'] });
  const second = w.sent('a1', 'cave_west', 10, NOW + 2 * MIN + 1, { heroIds: ['valkor'] });
  const r = w.tick(second.arrivesAt);
  assert.deepEqual(w.cave().contributions[0].heroIds, ['rexar', 'kaya', 'aurelia']);
  assert.deepEqual(w.inside(), { a1: 208 });
  assert.deepEqual(r.back.map((a) => [a.force.heroIds, a.force.troops.slinger]), [[['valkor'], 0]]);
  assert.match(w.mailsOf('a1').at(-1)!.body, /Deine Helden kehren um/);
  w.tick(second.returnsAt);
  assert.equal(awayHeroes(w.ledgers.get('a1'), w.cc.reserved('a1')).has('valkor'), false);
});

// ---- Unterwegs ändert sich etwas -------------------------------------------------------------------------------

test('Grenze: eine Höhle je Allianz, mit einer aus der Vorwoche zwei, nie drei; wer hinausfliegt, darf es woanders versuchen', () => {
  const w = setup();
  w.hold('cave_west', { a1: 100 });
  const no = w.send('a2', 'cave_east', 100, NOW + 5 * MIN);
  assert.ok(!no.ok);
  assert.equal(no.code, 'cave_limit');
  assert.match(no.error, /schon in einer Dino-Höhle/);
  assert.equal(w.code('a2', 'cave_west', 100, NOW + 5 * MIN), 'ok', 'die eigene auffüllen geht immer');
  evictFromCaves(w.caves, () => true, NOW + 5 * MIN);
  assert.equal(w.code('a2', 'cave_east', 100, NOW + 5 * MIN + 1), 'ok');

  const again = setup({ previous: ['A', 'A'] });
  again.hold('cave_west', { a1: 100 });
  again.hold('cave_east', { a2: 100 }, NOW + 2 * MIN);
  const third = again.send('a3', 'cave_north', 100, NOW + 5 * MIN);
  assert.ok(!third.ok);
  assert.equal(third.code, 'cave_limit');
  assert.match(third.error, /schon in zwei Dino-Höhlen/);
});

test('Grenze unterwegs erreicht: Der zweite Trupp kehrt ohne Kampf um', () => {
  const w = setup();
  w.sent('a1', 'cave_west', 200, NOW);
  const second = w.sent('a2', 'cave_east', 200, NOW + 1);
  const r = w.tick(second.arrivesAt);
  assert.equal(w.cave('cave_east').holderUid, null);
  assert.deepEqual(r.back.map((a) => a.attackerUid), ['a2']);
  assert.deepEqual(w.soldiers('a2'), { free: 800, bound: 200, pending: 0 });
  const [mail] = w.mailsOf('a2');
  assert.deepEqual([mail.title, mail.outcome, mail.summary], ['Angriff abgebrochen', 'info', 'Ziel: Dino-Höhle Ost']);
  assert.match(mail.body, /schon in einer Dino-Höhle[^]*Dein Trupp kehrt ohne Kampf um\./);
  w.tick(second.returnsAt);
  assert.deepEqual(w.soldiers('a2'), { free: 1000, bound: 0, pending: 0 });
});

test('Allianz unterwegs verlassen: Der Trupp kehrt um. Allianz gewechselt: Er kämpft für die neue', () => {
  const w = setup();
  w.sent('a1', 'cave_west', 200, NOW);
  w.sent('a2', 'cave_east', 200, NOW + 1);
  w.team.delete('a1');
  w.team.set('a2', 'B');
  const r = w.tick(NOW + 2 * MIN);
  assert.deepEqual(r.back.map((a) => a.attackerUid), ['a1']);
  assert.equal(w.cave('cave_west').holderUid, null);
  assert.equal(w.cave('cave_east').holderSide, 'a:B');
  assert.match(w.mailsOf('a1')[0].body, /Nur Allianzmitglieder/);
});

test('Höhle unterwegs verloren: Das Nachfüllen wird zum Angriff, und erst dann erlischt der Feuerring', () => {
  const w = setup();
  w.hold('cave_west', { a1: 50 });
  w.ledgers.get('a2').shieldUntil = END;
  w.state.travelSec = 120;
  const refill = w.sent('a2', 'cave_west', 300, NOW + 5 * MIN);
  w.state.travelSec = 60;
  const raid = w.sent('b1', 'cave_west', 100, NOW + 5 * MIN + 1000);
  w.tick(raid.arrivesAt);
  assert.equal(w.cave().holderSide, 'a:B');
  assert.equal(w.ledgers.get('a2').shieldUntil, END);
  w.tick(refill.arrivesAt);
  assert.equal(w.cave().holderUid, 'a2');
  assert.equal(w.ledgers.get('a2').shieldUntil, 0);
  assert.deepEqual(w.rings, ['a2']);
  assert.equal(w.minutes()['a:B'], 59 / 60);
});

test('Eigene Allianz war schneller: Der Angriff wird zum Nachfüllen', () => {
  const w = setup();
  w.sent('a1', 'cave_west', 200, NOW);
  const second = w.sent('a2', 'cave_west', 200, NOW + 1);
  w.tick(second.arrivesAt);
  assert.deepEqual(w.inside(), { a1: 188, a2: 200 });
  assert.deepEqual(w.pendingOf('a2'), []);
});

test('Server stand still, auch über das Kampfende hinweg: Es zählt die echte Ankunft, in der richtigen Reihenfolge', () => {
  const w = setup();
  w.state.travelSec = 19 * 60;
  const late = w.sent('b1', 'cave_west', 300, START + MIN); // kommt 20 Minuten nach Beginn an
  w.state.travelSec = 60;
  const early = w.sent('a1', 'cave_west', 100, START + 4 * MIN); // kommt 5 Minuten nach Beginn an
  // Neustart: Die Liste kommt aus der Weltdatei zurück
  const saved = loadPvpAttacks(JSON.parse(JSON.stringify([...w.cc.attacks.values()])));
  w.cc.attacks.clear();
  for (const [id, a] of saved) w.cc.attacks.set(id, a);
  const r = w.tick(END + 5 * 60 * MIN);
  assert.deepEqual([early.arrivesAt, late.arrivesAt], [START + 5 * MIN, START + 20 * MIN]);
  assert.deepEqual(r.events, [{ type: 'result', won: [{ caveId: 'cave_west', allianceId: 'A', ms: 15 * MIN }] }]);
  assert.deepEqual(w.minutes(), { 'a:A': 15, 'a:B': 10 });
  assert.equal(w.cc.attacks.size, 0);
  for (const uid of ['a1', 'b1']) assert.equal(w.soldiers(uid).bound, 0);
});

test('Ein Trupp aus einem früheren Kampf oder nach dem Abschalten kehrt um', () => {
  const w = setup();
  w.sent('a1', 'cave_west', 200, NOW);
  w.caves.startsAt = NOW + 1; // Neustart mit Testkampf: ein neuer Kampf
  assert.equal(w.tick(NOW + MIN).back.length, 1);
  assert.equal(w.cave().holderUid, null);
  const off = setup();
  off.sent('a1', 'cave_west', 200, NOW);
  off.state.on = false;
  assert.equal(off.tick(NOW + MIN).back.length, 1);
  assert.deepEqual(off.soldiers('a1'), { free: 800, bound: 200, pending: 0 });
  assert.match(off.mailsOf('a1')[0].body, /läuft gerade nicht/);
});

test('Die Abwicklung der Siedlungsangriffe rührt ankommende Höhlentrupps nicht an', () => {
  const w = setup();
  const a = w.sent('a1', 'cave_west', 200, NOW);
  const r = tickPvp(w.cc, a.returnsAt + MIN);
  assert.deepEqual([r.changed, r.arrived.length, a.status], [false, 0, 'outbound']);
  assert.equal(w.mails.length, 0);
});
