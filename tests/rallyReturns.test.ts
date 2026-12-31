/** Rückkehr aus einer Rallye: Der Server bucht und berichtet von selbst, niemand muss dafür ein Fenster öffnen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { awayTroops } from '../src/server/economyGather.ts';
import { VOLCANO_LOOT } from '../src/server/economyVolcano.ts';
import { returnOutcome, settleReturns } from '../src/server/rallyReturns.ts';
import { boundRallies, rallyReservation } from '../src/server/rallyTroops.ts';
import { kickFromRally } from '../src/shared/rallyJoin.ts';
import { rallyKickMail } from '../src/shared/rallyReport.ts';
import type { MailEntry } from '../src/shared/mailboxStore.ts';
import type { RallyDTO } from '../src/shared/rallyEngine.ts';
import { assertTranslated, ledger } from './fixtures/caveFight.ts';

const T0 = Date.UTC(2027, 0, 10, 12);
const FOUGHT = T0 + 300_000;
const HOME = FOUGHT + 60_000;
const troops = (slinger: number, rider = 0, clubber = 0) => ({ slinger, rider, clubber });
const outcome = (wounded: number, dead: number, loot = {}) => ({
  surviving: troops(100 - wounded - dead), wounded: troops(wounded), dead: troops(dead), loot: { meat: 0, wood: 0, stone: 0, fur: 0, ...loot },
});
const member = (playerId: string, over = {}) => ({
  playerId, name: playerId.toUpperCase(), troops: troops(100), totalTroops: 100, power: 3000, joinedAt: T0, claimed: false, reserved: true, heroIds: ['rexar'], ...over,
});
/** Gewonnene Boss-Rallye: „lea“ hat gestartet, „max“ ist mitgezogen und läuft danach noch 40 Sekunden heim. */
function bossRally(over: Record<string, any> = {}, result: Record<string, any> = {}): RallyDTO {
  return {
    rallyId: 'r1', serverId: 's1', allianceId: 'A', leaderId: 'lea', leaderName: 'LEA', status: 'resolved',
    target: { targetId: 'boss_1', targetName: 'Alpha', type: 'dino_boss', icon: 'x', x: 610, y: 620, level: 10, power: 5000, hpMax: 1, hpCurrent: 0, rewardResources: { meat: 0, wood: 0, stone: 0, fur: 0 } },
    createdAt: T0, gatherEndsAt: T0 + 240_000, marchDurationMs: 60_000, returnDurationMs: 60_000, maxTroopCapacity: 1000, currentTroopCount: 200,
    participants: [member('lea'), member('max', { travelMs: 40_000, power: 1000 })],
    battleResult: {
      victory: true, totalRallyPower: 6000, targetPower: 5000, lossRate: 0.1, battleTimestamp: FOUGHT, returnEndsAt: HOME,
      participantOutcomes: { lea: outcome(7, 3, { meat: 900, fur: 40 }), max: outcome(4, 1, { meat: 300 }) }, ...result,
    },
    ...over,
  } as any;
}
/** Konten mit je 100 Schleuderern, Briefe werden mitgeschrieben. */
function world(uids = ['lea', 'max']) {
  const books = new Map<string, any>(uids.map((uid) => [uid, ledger(100)]));
  const mails: [string, MailEntry][] = [];
  const settle = (rally: RallyDTO, nowMs: number): RallyDTO | null => {
    const done = settleReturns(rally, nowMs, (uid) => books.get(uid), (uid, l) => void books.set(uid, l));
    mails.push(...(done?.mails ?? []).map(({ uid, mail }): [string, MailEntry] => [uid, mail]));
    return done?.rally ?? null;
  };
  return { books, mails, settle };
}
const stat = (mail: MailEntry, label: string) => mail.stats?.find((s) => s.label === label)?.value;

test('Rückkehr: Solange der Trupp läuft, bucht der Server nichts', () => {
  const w = world();
  assert.equal(w.settle(bossRally(), HOME - 1), null);
  assert.equal(w.settle(bossRally({ status: 'marching', battleResult: null }), HOME + 999_999), null, 'der Kampf steht noch aus');
  assert.equal(w.mails.length, 0);
  assert.equal(w.books.get('lea').pendingCredits, undefined);
});

test('Rückkehr: Jeder Trupp wird bei seiner eigenen Ankunft gebucht, genau einmal', () => {
  const w = world();
  const first = w.settle(bossRally(), HOME)!;
  assert.deepEqual(first.participants.map((p) => p.claimed), [true, false], '„max“ ist noch unterwegs');
  assert.deepEqual(w.books.get('lea').pendingCredits, { meat: 900, fur: 40 });
  assert.equal(awayTroops(w.books.get('lea')).slinger, 10, 'Verluste fehlen sofort, der Rest ist frei');
  assert.equal(w.books.get('max').pendingCredits, undefined);

  assert.equal(w.settle(first, HOME + 39_999), null);
  const second = w.settle(first, HOME + 40_000)!;
  assert.deepEqual(second.participants.map((p) => p.claimed), [true, true]);
  assert.deepEqual(w.books.get('max').pendingCredits, { meat: 300 });
  assert.deepEqual(w.books.get('lea').pendingCredits, { meat: 900, fur: 40 }, 'nicht doppelt');

  assert.equal(w.settle(second, HOME + 999_999), null, 'alles abgerechnet');
  assert.deepEqual(w.mails.map(([uid]) => uid), ['lea', 'max']);
});

test('Rückkehr: Nach der Abrechnung sind Soldaten und Helden im Server-Buch wieder frei', () => {
  const w = world();
  const before = bossRally();
  assert.deepEqual(boundRallies([before], 'lea'), ['r1']);
  assert.equal(rallyReservation([before], 'lea').troops.slinger, 100);
  const after = w.settle(before, HOME)!;
  assert.deepEqual(boundRallies([after], 'lea'), []);
  assert.deepEqual(boundRallies([after], 'max'), ['r1']);
  assert.deepEqual(rallyReservation([after], 'lea'), { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } });
});

test('Rückkehr: Wo der Trupp nach dem Kampf in der Besatzung sitzt, gilt er nicht mehr als in der Rallye', () => {
  const volcano = bossRally({ volcanoBooked: true, participants: [member('lea')] });
  assert.deepEqual(boundRallies([volcano], 'lea'), []);
  assert.deepEqual(boundRallies([bossRally({ participants: [member('lea', { reserved: undefined })] })], 'lea'), [], 'alte Rallye ohne Bindung');
  assert.deepEqual(boundRallies([bossRally()], 'fremd'), []);
});

test('Bericht: echte Zahlen aus dem Kampf, Anteile ergeben zusammen 100 %', () => {
  const w = world();
  w.settle(bossRally(), HOME + 40_000);
  const [[, lea], [, max]] = w.mails;
  assert.equal(lea.title, 'Rallye gegen „Alpha“ gewonnen');
  assert.match(lea.body, /Kampfkraft 6\.000 gegen 5\.000/);
  assert.match(lea.body, /wieder zu Hause/);
  assert.equal(lea.outcome, 'victory');
  assert.equal(lea.category, 'combat');
  assert.equal(lea.createdAt, HOME, 'Zeit der Heimkehr, nicht der Abrechnung');
  assert.equal(max.createdAt, HOME + 40_000);
  assert.deepEqual(lea.coordinates, { x: 610, y: 620, label: 'Alpha' });
  assert.deepEqual(lea.stats?.map((s) => [s.label, s.value]), [
    ['Dein Anteil an der Kampfkraft', '75 %'], ['Entsandte Soldaten', '100'], ['Verletzt im Krankenzelt', '7'], ['Gefallen', '3'], ['Fleisch', '+900'], ['Fell', '+40'],
  ]);
  assert.equal(stat(max, 'Dein Anteil an der Kampfkraft'), '25 %');
  assert.ok(lea.id.includes('r1'), 'je Rallye ein Bericht, im eigenen Postfach');
  assert.equal(lea.combatDetail, undefined, 'ein Boss hat keine Soldaten, also auch keine Tabelle dafür');
});

test('Bericht: Niederlage ohne Beute', () => {
  const w = world(['lea']);
  w.settle(bossRally({ participants: [member('lea')] }, { victory: false, participantOutcomes: { lea: outcome(30, 12) } }), HOME);
  const [[, mail]] = w.mails;
  assert.equal(mail.title, 'Rallye gegen „Alpha“ verloren');
  assert.equal(mail.outcome, 'defeat');
  assert.equal(stat(mail, 'Gefallen'), '12');
  assert.equal(mail.stats?.some((s) => s.value.startsWith('+')), false);
});

test('Bericht: Wer zu spät beim Starter war, bekommt alle Soldaten zurück und erfährt den Grund', () => {
  const w = world();
  const rally = bossRally({ participants: [member('lea'), member('max', { travelMs: 250_000 })] }, { participantOutcomes: { lea: outcome(7, 3) } });
  // Losgelaufen bei T0, angekommen nach 250 s (Sammelzeit 240 s), dann denselben Weg zurück
  assert.equal(w.settle(rally, T0 + 499_999)?.participants[1].claimed, false);
  const after = w.settle(rally, T0 + 500_000)!;
  assert.equal(after.participants[1].claimed, true);
  assert.equal(awayTroops(w.books.get('max')).slinger, 0);
  const mail = w.mails.filter(([uid]) => uid === 'max').at(-1)![1];
  assert.equal(mail.title, 'Rallye gegen „Alpha“: kein Kampf');
  assert.match(mail.body, /nach der Sammelzeit/);
  assert.equal(mail.outcome, 'info');
  assert.equal(mail.stats, undefined);
  assert.equal(returnOutcome(rally, rally.participants[1]).late, true);
});

test('Bericht: Ohne Kampf steht der Grund da, storniert oder Boss schon besiegt', () => {
  for (const [result, reason] of [[{ cancelled: true }, /niemand rechtzeitig/], [{ missed: true }, /schon besiegt/]] as const) {
    const w = world(['lea']);
    const after = w.settle(bossRally({ participants: [member('lea')] }, { victory: false, ...result, participantOutcomes: { lea: outcome(0, 0) } }), HOME)!;
    assert.equal(after.participants[0].claimed, true);
    assert.match(w.mails[0][1].title, /kein Kampf$/);
    assert.match(w.mails[0][1].body, reason);
    assert.equal(w.books.get('lea').troops.pending?.length ?? 0, 0);
  }
});

const fortress = (over = {}, result = {}, target = {}) =>
  bossRally({ volcanoBooked: true, participants: [member('lea')], ...over, target: { ...bossRally().target, targetId: 'volcano', targetName: 'Vulkan-Zitadelle', type: 'volcano', ...target } },
    { returnEndsAt: FOUGHT, participantOutcomes: { lea: outcome(10, 0) }, ...result });

test('Vulkan und Nest: schon beim Kampf gebucht, hier kommt nur noch der Bericht', () => {
  const w = world(['lea']);
  const loot = { ...VOLCANO_LOOT.resources, fur: 0 };
  const after = w.settle(fortress({}, { participantOutcomes: { lea: { ...outcome(10, 0), loot, items: VOLCANO_LOOT.items } } }), FOUGHT)!;
  assert.equal(after.participants[0].claimed, true);
  assert.equal(w.books.get('lea').pendingCredits, undefined, 'die Beute steckt schon im Konto');
  assert.equal(w.books.get('lea').troops.pending?.length ?? 0, 0);
  const [[, mail]] = w.mails;
  assert.equal(mail.title, 'Rallye gegen „Vulkan-Zitadelle“ gewonnen');
  assert.match(mail.body, /als Besatzung/);
  assert.match(mail.body, /10 Soldaten sind verletzt \(Krankenzelt, bei voller Belegung Friedhof\)/);
  assert.deepEqual([stat(mail, 'Verletzt im Krankenzelt'), stat(mail, 'Gefallen')], [undefined, undefined], 'wie viele fallen, entscheiden die freien Betten');
  assert.deepEqual(['Holz', 'Goldene Knochen', 'Helden-Erfahrung'].map((l) => stat(mail, l)), ['+350', '+3', '+450']);
});

test('Vulkan und Nest: Niederlage, Verstärkung und verpasster Kampf haben eigene Texte', () => {
  const mailOf = (rally: RallyDTO) => {
    const w = world(['lea']);
    w.settle(rally, FOUGHT);
    return w.mails[0][1];
  };
  const lost = mailOf(fortress({}, { victory: false, participantOutcomes: { lea: outcome(19, 1) } }));
  assert.match(lost.body, /Der Rest deines Trupps ist wieder zu Hause/);
  assert.equal(stat(lost, 'Gefallen'), '1');
  const help = mailOf(fortress({}, { reinforced: true, participantOutcomes: { lea: outcome(0, 0) } }));
  assert.equal(help.title, 'Verstärkung für „Vulkan-Zitadelle“ ist da');
  assert.equal(help.outcome, 'info', 'niemand hat gewonnen');
  assert.match(help.body, /verstärkt/);
  assert.doesNotMatch(help.body, /gekämpft/, 'zum Verstärken muss niemand kämpfen');
  const late = mailOf(fortress({}, { victory: false, missed: true, participantOutcomes: { lea: outcome(0, 0) } }));
  assert.match(late.body, /Der Kampf war schon vorbei/);
});

test('Dino-Höhle: Den Bericht hat der Kampf schon geschrieben, nur Verspätete bekommen hier einen', () => {
  const w = world();
  const cave = fortress({ participants: [member('lea'), member('max', { travelMs: 250_000 })] }, { participantOutcomes: { lea: { ...outcome(10, 0), reported: true } } }, { targetId: 'cave_west', targetName: 'Dino-Höhle West' });
  const after = w.settle(cave, T0 + 500_000)!;
  assert.deepEqual(after.participants.map((p) => p.claimed), [true, true]);
  assert.deepEqual(w.mails.map(([uid]) => uid), ['max']);
});

test('Dodo-Jagd: Der Bericht nennt den Schaden, der für das Event zählt', () => {
  const w = world(['lea']);
  w.settle(bossRally({ participants: [member('lea', { power: 4321 })], target: { ...bossRally().target, targetId: 'dodo_A', targetName: 'Dodo', type: 'dodo' } }, { participantOutcomes: { lea: outcome(10, 0) } }), HOME);
  const [[, mail]] = w.mails;
  assert.equal(mail.title, 'Dodo-Rallye beendet');
  assert.match(mail.body, /4\.321 Schaden/);
  assert.doesNotMatch(mail.body, /gewonnen|Kampfkraft/, 'gegen den Dodo gibt es kein Gewinnen');
  assert.equal(stat(mail, 'Verletzt im Krankenzelt'), '10');
  assert.equal(stat(mail, 'Gefallen'), undefined);
  assert.equal(stat(mail, 'Dein Anteil an der Kampfkraft'), undefined);
});

test('Rückkehr: Gelöschtes Konto und ganz alte Rallyes', () => {
  const w = world(['lea']);
  const after = w.settle(bossRally(), HOME + 40_000)!;
  assert.deepEqual(after.participants.map((p) => p.claimed), [true, true], 'ein gelöschter Spieler hält nichts auf');
  assert.deepEqual(w.mails.map(([uid]) => uid), ['lea'], 'und bekommt kein neues Postfach');
  const old = bossRally({ participants: [member('lea', { reserved: undefined })] });
  assert.equal(world(['lea']).settle(old, HOME), null, 'dort sind die Soldaten vom Bestand abgezogen, das rechnet weiter der Browser ab');
});

test('Alle Berichte sind in allen Sprachen da', () => {
  const w = world();
  const one = { participants: [member('lea')] };
  const none = { participantOutcomes: { lea: outcome(0, 0) }, victory: false };
  for (const rally of [
    bossRally(), bossRally(one, { victory: false, participantOutcomes: { lea: outcome(3, 2) } }), bossRally(one, { ...none, cancelled: true }), bossRally(one, { ...none, missed: true }),
    bossRally({ participants: [member('max', { travelMs: 250_000 })] }),
    fortress({}, { participantOutcomes: { lea: { ...outcome(10, 0), items: VOLCANO_LOOT.items } } }), fortress({}, { victory: false }), fortress({}, { ...none, victory: true, reinforced: true }), fortress({}, { ...none, missed: true }),
    bossRally({ ...one, target: { ...bossRally().target, targetName: 'Dodo', type: 'dodo' } }),
  ]) w.settle(rally, HOME + 999_999);
  assert.equal(w.mails.length, 11);
  for (const [, mail] of w.mails) for (const text of [mail.title, mail.sender, mail.summary, mail.body, ...(mail.stats ?? []).map((s) => s.label)]) assertTranslated(text);
});

test('Aus der Rallye entfernt: Die Soldaten sind nach dem Heimweg frei, ohne Verluste und ohne zweiten Bericht', () => {
  const w = world();
  const r = kickFromRally(bossRally({ status: 'gathering' }, undefined), 'max', T0 + 100_000);
  const gathering = { ...r, battleResult: null } as RallyDTO;
  assert.equal(w.settle(gathering, T0 + 139_999), null);
  const done = w.settle(gathering, T0 + 140_000)!;
  assert.deepEqual(boundRallies([done], 'max'), []);
  assert.deepEqual(w.books.get('max'), ledger(100));
  assert.deepEqual(w.mails, []);
  // Die Nachricht kommt gleich beim Entfernen und in jeder Sprache
  const mail = rallyKickMail(r, 'Zoo 7', T0 + 100_000);
  assert.match(mail.body, /„Zoo 7“ hat deinen Trupp aus der Rallye entfernt/);
  for (const text of [mail.title, ...mail.body.split('\n\n')]) assertTranslated(text);
});
