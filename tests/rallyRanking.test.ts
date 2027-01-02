/** Schadensrangliste einer Dodo-Rallye: wer wie viel Schaden gemacht hat und mit welchen Helden. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKING_IN_MAIL, rankingFor, type DamageRank } from '../src/shared/rallyRanking.ts';
import { rallyRanking } from '../src/server/battleFighters.ts';
import { addMailEntry } from '../src/shared/mailboxStore.ts';
import { parseRallyDoc } from '../src/services/rallyService.ts';
import { rallyReturnMail } from '../src/shared/rallyReport.ts';

const troops = { slinger: 0, rider: 0, clubber: 0 };
const p = (playerId: string, power: number, more = {}) => ({ playerId, name: playerId.toUpperCase(), power, heroIds: [], troops, totalTroops: 10, joinedAt: 0, claimed: false, ...more });
const outcome = (slinger: number) => ({ surviving: troops, wounded: { ...troops, slinger }, dead: troops, loot: { meat: 0, wood: 0, stone: 0, fur: 0 } });
const rally: any = {
  rallyId: 'r1', leaderId: 'a', gatherEndsAt: 1000, target: { type: 'dodo', targetName: 'Dodo', x: 1, y: 2 },
  participants: [p('a', 500, { heroIds: ['kaya', 'gibtsnicht'] }), p('b', 900.6), p('spaet', 5000, { travelMs: 2000 })],
  battleResult: { victory: true, participantOutcomes: { a: outcome(3), b: outcome(0) } },
};
const look = { ledger: (uid: string) => (uid === 'a' ? { heroes: { kaya: { level: 12, stars: 2 } } } : undefined) as any, tag: () => 'ZOO' };

test('Rangliste: nach Schaden sortiert, mit Helden und Verletzten, ohne Verspätete', () => {
  assert.deepEqual(rallyRanking(rally, look), [
    { rank: 1, uid: 'b', name: 'B', tag: 'ZOO', damage: 900, heroes: [], wounded: 0 },
    { rank: 2, uid: 'a', name: 'A', tag: 'ZOO', damage: 500, heroes: [{ id: 'kaya', level: 12, stars: 2 }], wounded: 3 },
  ]);
});

test('Brief: gekürzt, aber der Empfänger steht immer drin', () => {
  const list: DamageRank[] = Array.from({ length: RANKING_IN_MAIL + 10 }, (_, i) => ({ rank: i + 1, uid: 'u' + i, name: 'U' + i, damage: 1000 - i, heroes: [], wounded: 0 }));
  const last = 'u' + (RANKING_IN_MAIL + 9);
  const cut = rankingFor(list, last);
  assert.equal(cut.length, RANKING_IN_MAIL + 1);
  assert.equal(cut.at(-1)!.uid, last);
  assert.equal(cut.at(-1)!.rank, RANKING_IN_MAIL + 10);
  assert.equal(rankingFor(list, 'u0').length, RANKING_IN_MAIL);
});

test('Der Bericht im Postfach trägt die Rangliste', () => {
  const ranking = rallyRanking(rally, look);
  const mail = rallyReturnMail({ ...rally, battleResult: { ...rally.battleResult, ranking, returnEndsAt: 5 } }, rally.participants[0], outcome(3));
  assert.deepEqual(mail.ranking, ranking);
  assert.deepEqual(addMailEntry(mail as any).ranking, ranking, 'beim Ablegen geht sie nicht verloren');
});

test('Auch im Rallye-Fenster kommt die Rangliste an', () => {
  const ranking = rallyRanking(rally, look);
  const parsed = parseRallyDoc('r1', { ...rally, status: 'resolved', battleResult: { ...rally.battleResult, ranking } });
  assert.deepEqual(parsed.battleResult?.ranking, ranking);
  assert.equal(parseRallyDoc('r1', rally).battleResult?.ranking, undefined);
});
