/** Gemeinsamer Aufbau für die Tests zum Kampf um die Dino-Höhlen (caveAttacks.test.ts, caveRally.test.ts). */
import assert from 'node:assert/strict';
import { caveArrivals, startCaveAttack, type CaveContext } from '../../src/server/caveAttacks.ts';
import { createCaves, settleCaves } from '../../src/server/caves.ts';
import { homeTroops } from '../../src/server/economyCombat.ts';
import { reconcileEconomy } from '../../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../../src/server/economyShadow.ts';
import { nestReservation } from '../../src/server/nests.ts';
import { pvpReservation, tickPvp } from '../../src/server/pvpAttacks.ts';
import { mergeReservations, rallyReservation } from '../../src/server/rallyTroops.ts';
import { tm } from '../../src/shared/mailI18n.ts';
import type { MailEntry } from '../../src/shared/mailboxStore.ts';
import type { RallyDTO } from '../../src/shared/rallyEngine.ts';
import { caveTarget } from '../../src/shared/volcanoRallyTarget.ts';

export const MIN = 60_000;
export const START = Date.UTC(2027, 0, 1, 19);
export const END = START + 30 * MIN;
export const NOW = START + MIN;
/** Wächter, die schon ein kleiner Trupp besiegt. Ein Schleuderer hat Stärke 14. */
const GUARDS = 500;
const ALLIANCES: Record<string, { allianceId: string; tag: string; name: string; members: { uid: string }[] }> = {
  A: { allianceId: 'A', tag: 'GLU', name: 'Glutwächter', members: [{ uid: 'a1' }, { uid: 'a2' }, { uid: 'a3' }] },
  B: { allianceId: 'B', tag: 'BÄR', name: 'Bären', members: [{ uid: 'b1' }, { uid: 'b2' }] },
};

const blob = (slinger: number, bonfire: number) => ({
  resources: { meat: 100, wood: 100, stone: 100, fur: 100 }, ember: 50, morale: 90,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: bonfire, workers: 0 }, warehouse: { level: 1, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS), inventory: {}, sapphires: 0, stamina: 100, staminaRegenAt: START, marketClaimAt: 0,
  troopTiers: { slinger: { 1: slinger }, clubman: {}, dinorider: {} },
});
const hero = () => ({ unlocked: true, level: 1, stars: 1, starTier: 0, shards: 0, skills: { pvp: [1, 1, 1], pve: [1, 1, 1] } });
export function ledger(slinger: number, bonfire = 6): any {
  const r: any = reconcileEconomy(undefined, blob(slinger, bonfire), [], 'x', START, { authoritative: true });
  assert.ok(r.ok);
  return { ...r.ledger, heroes: { rexar: hero(), kaya: hero(), aurelia: hero(), valkor: hero() } };
}

/** Was Spieler zu lesen bekommen, muss in den Übersetzungstabellen stehen, auch eingesetzte Namen von Höhlen und Wächtern. */
export function assertTranslated(text: string): void {
  for (const line of text.split('\n').filter(Boolean)) {
    const english = tm(line, 'en');
    assert.notEqual(english, line, 'ohne Übersetzung');
    assert.doesNotMatch(english, /[äöüß]/i, line);
  }
}

/** Laufender Kampf mit Allianz A (a1 bis a3), Allianz B (b1, b2) und einem Spieler ohne Allianz. Jeder hat 1.000 Schleuderer. */
export function caveFight(over: { previous?: string[] } = {}) {
  const caves = createCaves();
  (over.previous ?? []).forEach((allianceId, i) => (Object.values(caves.caves)[i].owner = { allianceId, ms: 1, members: [] }));
  const settle = (nowMs: number) => settleCaves(caves, { startsAt: START, endsAt: END }, nowMs, GUARDS, (id) => ALLIANCES[id]);
  settle(START);
  const team = new Map([['a1', 'A'], ['a2', 'A'], ['a3', 'A'], ['b1', 'B'], ['b2', 'B']]);
  const ledgers = new Map<string, any>(['a1', 'a2', 'a3', 'b1', 'b2', 'solo'].map((uid) => [uid, ledger(1000)]));
  const mails: [string, MailEntry][] = [];
  const rings: string[] = [];
  const rallies = new Map<string, RallyDTO>();
  const state = { on: true, open: true, travelSec: 60 };
  const cc: CaveContext = {
    attacks: new Map(),
    ledger: (uid) => ledgers.get(uid),
    putLedger: (uid, l) => void ledgers.set(uid, l),
    settlement: (uid) => ({ tileX: 10, tileY: 10, tribeName: `Stamm ${uid}` }),
    sameAlliance: () => false,
    reserved: (uid) => mergeReservations(mergeReservations(pvpReservation(cc.attacks.values(), uid), nestReservation(caves.caves, uid)), rallyReservation(rallies.values(), uid)),
    travelSec: () => state.travelSec,
    mail: (uid, mail) => {
      for (const text of [mail.title, mail.sender, mail.summary, mail.body]) assertTranslated(text);
      mails.push([uid, mail]);
    },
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
    if (r.ok) return 'ok';
    assertTranslated(r.error);
    return r.code;
  };
  /** Was der Server alle 3 Sekunden tut: Ankünfte, Zeitplan, Heimkehrer. */
  const tick = (nowMs: number) => {
    const arrivals = caveArrivals(cc, nowMs, rallies.values());
    for (const r of arrivals.rallies) rallies.set(r.rallyId, r);
    const events = settle(nowMs);
    tickPvp(cc, nowMs);
    return { ...arrivals, events };
  };
  /** Rallye auf eine Höhle: 5 Minuten sammeln, 1 Minute Weg. Der Erste führt sie an, alle sind sofort dabei. */
  const rally = (caveId: string, squads: Record<string, number>, more: Partial<RallyDTO> = {}): RallyDTO => {
    const [leaderId] = Object.keys(squads);
    const createdAt = more.createdAt ?? NOW;
    const r: RallyDTO = {
      rallyId: `rally_${rallies.size}`, serverId: 's1', allianceId: team.get(leaderId)!, leaderId, leaderName: `Stamm ${leaderId}`,
      target: caveTarget(caves.caves[caveId]), status: 'gathering', createdAt, gatherEndsAt: createdAt + 5 * MIN, marchDurationMs: MIN, returnDurationMs: MIN,
      maxTroopCapacity: 20_000, currentTroopCount: 0, battleResult: null,
      participants: Object.entries(squads).map(([playerId, slinger]) => ({
        playerId, name: `Stamm ${playerId}`, troops: { slinger, rider: 0, clubber: 0 }, totalTroops: slinger, power: 1, joinedAt: createdAt, claimed: false, reserved: true,
      })),
      ...more,
    };
    rallies.set(r.rallyId, r);
    return r;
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
  return { cc, caves, team, ledgers, mails, rings, rallies, state, send, sent, code, tick, rally, hold, cave, inside, soldiers, pendingOf, minutes, mailsOf };
}
