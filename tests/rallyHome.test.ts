/** Heimkehr aus einer Rallye im Spiel: Gebucht und berichtet wird auf dem Server, der Browser gibt nur noch die Soldaten frei. Nur ohne Server-Wirtschaft rechnet er selbst ab. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { staleRallies } from '../src/game/rallyView.ts';
import type { RallyDTO, RallyParticipantDTO, RallyParticipantOutcomeDTO } from '../src/shared/rallyEngine.ts';
import { rallyReturnMail } from '../src/shared/rallyReport.ts';
import { rallyTroopDelta } from '../src/shared/rallyReturn.ts';
import { fn, source } from './fixtures/gameRuntime.ts';

/** Eine Methode mit eigener Einrückung, bis zu ihrer schließenden Klammer. */
const method = (start: string, indent: number) => {
  const pad = ' '.repeat(indent);
  const from = source.indexOf(`\n${pad}${start}`);
  assert.ok(from > 0, start);
  return source.slice(from, source.indexOf(`\n${pad}}`, from) + indent + 2);
};
const CODE = `${fn('releaseRallies')}
  return { ${['reserveTroopsForRally(', 'rollbackRallyReservation(', 'applyRallyReturn('].map((m) => method(m, 4)).join(',')}, releaseRallies, ${method('applyResponse(', 14)} };`;
const T0 = Date.UTC(2027, 0, 10, 12);

function play() {
  const clock = { now: T0 };
  const log: string[] = [];
  const mails: any[] = [];
  const state: any = {
    resources: { meat: 100, wood: 0, stone: 0, fur: 0 }, inventory: {}, troops: { slinger: 50, clubman: 40, dinorider: 30 },
    injuredTroops: { slinger: 1, clubman: 0, dinorider: 0 }, fallenTroops: { slinger: 0, clubman: 0, dinorider: 0 }, inRallyTroops: {},
  };
  const note = (what: string) => () => void log.push(what);
  const env: Record<string, unknown> = {
    state, gameNow: () => clock.now, staleRallies, rallyReturnMail, rallyTroopDelta, addMailEntry: (m: any) => void mails.push(m),
    saveState: note('gespeichert'), renderAll: () => {}, emitSnapshot: () => {}, refreshPvpSoon: note('Höhlen abgefragt'), SoundFX: { play: () => {} },
    window: { DinoMultiplayer: { syncMailbox: note('Postfach geholt'), saveToCloud: () => {} } },
    getAvailableTroopCount: (tk: string) => state.troops[tk], ensureTroopTiers: () => {},
    creditResources: (loot: Record<string, number>) => { for (const [rk, n] of Object.entries(loot)) state.resources[rk] += n; },
    // Der übrige Abgleich ist hier nicht das Thema
    applyServerEconomy: () => {}, applyCorrections: () => ({}), applyInventoryCorrections: () => ({}), applySapphireCorrection: () => null, getSapphireBalance: () => 0,
    applyTroopCorrections: () => false, applyServerCasualties: () => false, normalizePendingClaims: () => [], removeAcknowledged: () => [],
  };
  const game = new Function(...Object.keys(env), CODE)(...Object.values(env));
  return { state, clock, log, mails, game };
}
const squad = { slinger: 10, rider: 5, clubber: 0 };
const outcome = (over: Partial<RallyParticipantOutcomeDTO> = {}): RallyParticipantOutcomeDTO => ({
  surviving: { slinger: 6, rider: 4, clubber: 0 }, wounded: { slinger: 3, rider: 1, clubber: 0 }, dead: { slinger: 1, rider: 0, clubber: 0 }, loot: { meat: 900, wood: 0, stone: 0, fur: 0 }, ...over,
});
const me = { playerId: 'lea', name: 'Lea', troops: squad, totalTroops: 15, power: 3000, joinedAt: 0, claimed: false, reserved: true } as RallyParticipantDTO;
const rally = (result: Partial<NonNullable<RallyDTO['battleResult']>> = {}) => ({
  rallyId: 'r1', leaderId: 'lea', status: 'resolved', gatherEndsAt: T0, target: { targetName: 'Alpha', type: 'dino_boss', x: 10, y: 20 }, participants: [me],
  battleResult: { victory: true, totalRallyPower: 3000, targetPower: 2000, lossRate: 0.3, battleTimestamp: T0, returnEndsAt: T0, participantOutcomes: { lea: outcome() }, ...result },
}) as unknown as RallyDTO;

test('Heimkehr: Sobald der Server die Rallye nicht mehr nennt, sind die Soldaten wieder frei', () => {
  const { state, clock, log, game } = play();
  assert.deepEqual(game.reserveTroopsForRally('r1', squad, ['zara']), { ok: true });
  assert.deepEqual(state.inRallyTroops.r1, { slinger: 10, dinorider: 5, clubman: 0, heroes: ['zara'], kept: true, at: T0 });
  log.length = 0;
  game.applyResponse({ rallies: [] });
  assert.ok(state.inRallyTroops.r1, 'diese Antwort kann noch vor dem Losschicken entstanden sein');
  clock.now += 10 * 60_000;
  game.applyResponse({ rallies: ['r1'] });
  game.applyResponse({});
  assert.ok(state.inRallyTroops.r1, 'noch unterwegs, und ein Server ohne diese Angabe ändert nichts');
  assert.deepEqual(log, []);
  game.applyResponse({ rallies: [] });
  assert.deepEqual(state.inRallyTroops, {});
  assert.deepEqual(log, ['gespeichert', 'Höhlen abgefragt', 'Postfach geholt'], 'der Bericht ist gleich da');
  assert.deepEqual(state.troops, { slinger: 50, clubman: 40, dinorider: 30 }, 'Verluste und Beute kommen mit dem Abgleich');
});

test('Heimkehr: Meldet die Allianz den Trupp als zu Hause, wird er genau einmal freigegeben', () => {
  const { log, game } = play();
  game.reserveTroopsForRally('r1', squad);
  log.length = 0;
  assert.equal(game.releaseRallies(['r1']), true);
  assert.equal(game.releaseRallies(['r1']), false);
  assert.equal(log.length, 3);
});

test('Ohne Server-Wirtschaft bucht der Browser selbst und schreibt denselben Bericht mit den echten Zahlen', () => {
  const { state, mails, game } = play();
  game.reserveTroopsForRally('r1', squad);
  game.applyRallyReturn(rally(), me, outcome());
  assert.deepEqual(state.inRallyTroops, {});
  assert.deepEqual(state.troops, { slinger: 46, clubman: 40, dinorider: 29 });
  assert.deepEqual(state.injuredTroops, { slinger: 4, clubman: 0, dinorider: 1 });
  assert.deepEqual(state.fallenTroops, { slinger: 1, clubman: 0, dinorider: 0 });
  assert.equal(state.resources.meat, 1000);
  assert.deepEqual(mails, [rallyReturnMail(rally(), me, outcome())]);
});

test('Ohne Server-Wirtschaft: Ganz alte Rallyes bringen die abgezogenen Soldaten zurück', () => {
  const { state, game } = play();
  game.applyRallyReturn(rally(), { ...me, reserved: undefined }, outcome());
  assert.deepEqual(state.troops, { slinger: 56, clubman: 40, dinorider: 34 });
});

test('Ohne Server-Wirtschaft: Gab es keinen Kampf, sind alle wieder da und der Bericht nennt den Grund', () => {
  const { state, mails, game } = play();
  const none = { slinger: 0, rider: 0, clubber: 0 };
  game.reserveTroopsForRally('r1', squad);
  game.applyRallyReturn(rally({ victory: false, cancelled: true }), me, outcome({ surviving: squad, wounded: none, dead: none, loot: { meat: 0, wood: 0, stone: 0, fur: 0 } }));
  assert.deepEqual([state.troops.slinger, state.troops.dinorider, state.resources.meat], [50, 30, 100]);
  assert.equal(mails[0].title, 'Rallye gegen „Alpha“: kein Kampf');
});
