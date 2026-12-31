import test from 'node:test';
import assert from 'node:assert/strict';
import { RALLY_BASE } from '../src/shared/marchSize.ts';
import { awayHeroes } from '../src/server/economyGather.ts';
import { END, MIN, NOW, caveFight } from './fixtures/caveFight.ts';

/** Fünf Minuten sammeln, eine Minute Weg. */
const ARRIVES = NOW + 6 * MIN;
const only = (slinger: number) => ({ slinger, rider: 0, clubber: 0 });
const num = (n: number) => n.toLocaleString('de-DE');

test('Ziel: Eine Höhle wird mit den Regeln vom Vulkan angegriffen, so stark wie ihre Besatzung', () => {
  const { target } = caveFight().rally('cave_west', { a1: 1 });
  assert.deepEqual([target.targetId, target.targetName, target.type, target.power, target.x, target.y], ['cave_west', 'Dino-Höhle West', 'volcano', 500, 240, 600]);
});

test('Sieg: Gemeinsam stark genug, alle sitzen in der Höhle, jeder Verlust ist genau einmal gebucht', () => {
  const w = caveFight();
  w.cave().garrisonPower = 5_000; // a1 allein (4.200) käme nicht hinein
  const { rallyId } = w.rally('cave_west', { a1: 300, a2: 200 });
  w.rallies.get(rallyId)!.participants[1].heroIds = ['kaya'];
  assert.deepEqual(w.tick(ARRIVES - 1).rallies, []);
  assert.equal(w.tick(ARRIVES + 2500).rallies.length, 1);
  const c = w.cave();
  assert.deepEqual([c.holderUid, c.holderSide, c.holderSince, c.garrisonCapacity], ['a1', 'a:A', ARRIVES, RALLY_BASE]);
  const done = w.rallies.get(rallyId)!;
  const result = done.battleResult!;
  assert.deepEqual([done.status, done.volcanoBooked, result.victory, result.missed], ['resolved', true, true, undefined]);
  assert.deepEqual([result.battleTimestamp, result.returnEndsAt], [ARRIVES, ARRIVES]);
  assert.ok(result.totalRallyPower > result.targetPower);
  for (const [uid, sent] of [['a1', 300], ['a2', 200]] as const) {
    const lost = sent - w.inside()[uid];
    assert.ok(lost > 0);
    assert.deepEqual(w.pendingOf(uid), [['capacity', lost]]);
    assert.match(w.ledgers.get(uid).troops.pending[0].id, /^pvp_/, 'sonst rechnet das Spiel den Verlust dem Vulkan zu');
    assert.deepEqual(w.soldiers(uid), { free: 1000 - sent, bound: sent - lost, pending: lost });
    assert.deepEqual(result.participantOutcomes[uid], {
      surviving: only(sent - lost), wounded: only(lost), dead: only(0), loot: { meat: 0, wood: 0, stone: 0, fur: 0 }, reported: true,
    }, 'reported: Der Bericht liegt im Postfach, der Browser schreibt keinen eigenen');
  }
  assert.ok(awayHeroes(w.ledgers.get('a2'), w.cc.reserved('a2')).has('kaya'));
  for (const uid of ['a1', 'a2']) {
    const [mail, ...more] = w.mailsOf(uid);
    assert.deepEqual([mail.id, mail.title, mail.summary, mail.outcome, mail.createdAt, more.length], [`srv_pvp_${rallyId}_attacker`, 'Kampf um die Dino-Höhle West gewonnen', 'Gegner: Raptor-Rudel', 'victory', ARRIVES, 0]);
    assert.deepEqual(mail.body.split('\n\n'), [
      `Eure Rallye hat gekämpft (Kampfkraft ${num(result.totalRallyPower)} gegen ${num(result.targetPower)}).`,
      `${result.participantOutcomes[uid].wounded.slinger} Soldaten sind verletzt (Krankenzelt, bei voller Belegung Friedhof).`,
      'Dein Trupp hält die Höhle jetzt für deine Allianz.',
    ], 'die eigenen Verluste, nicht die der ganzen Rallye');
  }
  assert.deepEqual(w.tick(ARRIVES + 5000).rallies, [], 'ausgewertet wird nur einmal');
});

test('Niederlage: Die Überlebenden sind sofort zu Hause, der Bericht nennt genau das, was gebucht wird', () => {
  const w = caveFight();
  w.cave().garrisonPower = 1_000_000;
  const { rallyId } = w.rally('cave_west', { a1: 300, a2: 200 });
  w.tick(ARRIVES);
  assert.equal(w.cave().holderUid, null);
  const { victory, participantOutcomes: outcomes } = w.rallies.get(rallyId)!.battleResult!;
  assert.equal(victory, false);
  for (const [uid, sent] of [['a1', 300], ['a2', 200]] as const) {
    const [[mode, lost]] = w.pendingOf(uid);
    assert.equal(mode, 'split');
    assert.deepEqual(w.soldiers(uid), { free: 1000 - lost, bound: 0, pending: lost });
    const { surviving, wounded, dead } = outcomes[uid];
    assert.deepEqual([surviving.slinger, dead.slinger, wounded.slinger + dead.slinger], [sent - lost, Math.round(lost * 0.05), lost]);
    const [mail, ...more] = w.mailsOf(uid);
    assert.deepEqual([mail.title, mail.outcome, more.length], ['Kampf um die Dino-Höhle West verloren', 'defeat', 0]);
    assert.deepEqual(mail.body.split('\n\n').slice(1), [
      `${dead.slinger} Soldaten sind gefallen, ${wounded.slinger} liegen verletzt im Krankenzelt.`,
      'Der Rest deines Trupps ist wieder zu Hause.',
    ]);
  }
});

test('Nachfüllen: kein Kampf, der Feuerring bleibt, und was keinen Platz hat, ist gleich wieder zu Hause', () => {
  const w = caveFight();
  w.hold('cave_west', { a3: 200 });
  w.cave().garrisonCapacity = 188 + 350;
  w.ledgers.get('a1').shieldUntil = END;
  const { rallyId } = w.rally('cave_west', { a1: 300, a2: 200 });
  w.tick(ARRIVES);
  assert.deepEqual(w.inside(), { a3: 188, a1: 300, a2: 50 });
  assert.equal(w.cave().holderUid, 'a3');
  assert.equal(w.ledgers.get('a1').shieldUntil, END);
  assert.deepEqual([w.pendingOf('a1'), w.pendingOf('a2')], [[], []]);
  assert.deepEqual(w.soldiers('a2'), { free: 950, bound: 50, pending: 0 });
  const result = w.rallies.get(rallyId)!.battleResult!;
  assert.deepEqual([result.victory, result.participantOutcomes.a2.surviving], [true, only(200)]);
  assert.deepEqual(w.mails.map(([uid, m]) => [uid, m.title, m.outcome, m.createdAt]), [['a2', 'Kein Platz in der Dino-Höhle West', 'info', ARRIVES]], 'nur wer nicht ganz hineinpasst');
  assert.match(w.mails[0][1].body, /\n\n150 Soldaten kehren um\.$/);
});

test('Kampf: Alle Feuerringe erlöschen erst bei der Ankunft, die Verteidiger bekommen einen Bericht vom Angriff des Anführers', () => {
  const w = caveFight();
  w.hold('cave_west', { b1: 100 });
  for (const uid of ['a1', 'a2']) w.ledgers.get(uid).shieldUntil = END;
  w.rally('cave_west', { a1: 300, a2: 200 });
  w.tick(ARRIVES - 1);
  assert.equal(w.ledgers.get('a2').shieldUntil, END);
  w.tick(ARRIVES);
  assert.deepEqual([w.ledgers.get('a1').shieldUntil, w.ledgers.get('a2').shieldUntil], [0, 0]);
  assert.deepEqual(w.rings, ['a1', 'a2']);
  assert.deepEqual(w.mails.map(([uid, m]) => [uid, m.title, m.summary]), [
    ['b1', 'Aus der Dino-Höhle West vertrieben', 'Angreifer: Stamm a1'],
    ['a1', 'Kampf um die Dino-Höhle West gewonnen', 'Gegner: Stamm b1'],
    ['a2', 'Kampf um die Dino-Höhle West gewonnen', 'Gegner: Stamm b1'],
  ]);
});

test('Kein Kampf: Jeder Grund steht im Postfach aller Mitstreiter, und niemand verliert etwas', () => {
  const cases: [string, RegExp, (w: ReturnType<typeof caveFight>) => void][] = [
    ['Grenze unterwegs erreicht', /schon in einer Dino-Höhle/, (w) => w.hold('cave_east', { a3: 100 }, NOW + MIN)],
    ['Anführer hat die Allianz verlassen', /Anführer der Rallye ist nicht mehr/, (w) => w.team.delete('a1')],
    ['Anführer ist jetzt woanders', /Anführer der Rallye ist nicht mehr/, (w) => w.team.set('a1', 'B')],
    ['Höhlen abgeschaltet', /läuft gerade nicht/, (w) => { w.state.on = false; }],
    ['Rallye aus einem früheren Kampf', /läuft gerade nicht/, (w) => { w.caves.startsAt = NOW + 1; }],
  ];
  for (const [name, reason, change] of cases) {
    const w = caveFight();
    const { rallyId } = w.rally('cave_west', { a1: 300, a2: 200 });
    change(w);
    w.mails.length = 0;
    w.tick(ARRIVES);
    const { victory, missed, participantOutcomes: outcomes } = w.rallies.get(rallyId)!.battleResult!;
    assert.deepEqual([victory, missed], [false, true], name);
    assert.equal(w.cave().holderUid, null, name);
    for (const [uid, sent] of [['a1', 300], ['a2', 200]] as const) {
      assert.deepEqual(w.soldiers(uid), { free: 1000, bound: 0, pending: 0 }, name);
      assert.deepEqual(outcomes[uid].surviving, only(sent), name);
      const mails = w.mailsOf(uid);
      assert.deepEqual(mails.map((m) => [m.title, m.outcome, m.createdAt]), [['Angriff abgebrochen', 'info', ARRIVES]], name);
      assert.match(mails[0].body, reason, name);
    }
  }
});

test('Mit kämpft nur, wer noch zur Allianz gehört, ein Buch hat und rechtzeitig beim Anführer war', () => {
  const w = caveFight();
  const { rallyId } = w.rally('cave_west', { a1: 300, a2: 200, a3: 100, solo: 50 });
  const late = w.rallies.get(rallyId)!.participants[2];
  late.travelMs = 10 * MIN; // Sammelzeit 5 Minuten
  w.team.set('a2', 'B');
  w.team.set('solo', 'A');
  w.ledgers.delete('solo');
  w.tick(ARRIVES);
  assert.deepEqual(Object.keys(w.inside()), ['a1']);
  assert.deepEqual(w.soldiers('a2'), { free: 1000, bound: 0, pending: 0 });
  const { victory, participantOutcomes: outcomes } = w.rallies.get(rallyId)!.battleResult!;
  assert.equal(victory, true);
  assert.deepEqual(outcomes.a2.surviving, only(200));
  assert.equal(outcomes.a3, undefined, 'wer zu spät kam, holt seine Soldaten wie bei jeder Rallye selbst ab');
  assert.equal(w.soldiers('a3').bound, 100);
});

test('Rallye und Einzelangriffe zählen in der Reihenfolge ihrer Ankunft, auch wenn alles auf einmal abgewickelt wird', () => {
  const w = caveFight();
  w.rally('cave_west', { a1: 300, a2: 200 });
  w.sent('b1', 'cave_west', 100, ARRIVES - MIN - 30_000); // eine halbe Minute vor der Rallye da
  w.sent('b2', 'cave_west', 300, ARRIVES - 30_000); // eine halbe Minute nach ihr
  w.tick(ARRIVES + MIN);
  assert.equal(w.cave().holderSide, 'a:A');
  assert.equal(w.cave().holderSince, ARRIVES);
  assert.deepEqual(w.minutes(), { 'a:B': 0.5, 'a:A': 0 });
  assert.deepEqual(w.mails.map(([uid, m]) => `${uid}: ${m.title}`), [
    'b1: Kampf um die Dino-Höhle West gewonnen',
    'b1: Aus der Dino-Höhle West vertrieben',
    'a1: Kampf um die Dino-Höhle West gewonnen',
    'a2: Kampf um die Dino-Höhle West gewonnen',
    'a1: Angriff auf die Dino-Höhle West abgewehrt',
    'a2: Angriff auf die Dino-Höhle West abgewehrt',
    'b2: Kampf um die Dino-Höhle West verloren',
  ]);
});
