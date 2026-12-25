/** Berichte und Meldungen zum Kampf um die Dino-Höhlen. Übersetzt werden sie beim Anzeigen (Zeilen in src/shared/uiTextCaves.ts). */
import { CAVE_BATTLE } from '../shared/caveBattle.ts';
import { CAVE_SPOTS } from '../shared/caveSpots.ts';
import type { MailEntry } from '../shared/mailboxStore.ts';
import type { CaveEvent } from './caves.ts';
import type { AssaultResult } from './volcanoAssault.ts';

type Troops = { slinger: number; clubman: number; dinorider: number };

const num = (n: number) => Math.round(n).toLocaleString('de-DE');
const sum = (t: Troops) => t.slinger + t.clubman + t.dinorider;
/** Verlustart „split“: So viele fallen, der Rest kommt ins Krankenzelt (gleich gerechnet wie beim Buchen im Spiel). */
const SPLIT_DEAD_SHARE = 0.05;
export const splitFallen = (lost: Troops): Troops => ({
  slinger: Math.round(lost.slinger * SPLIT_DEAD_SHARE),
  clubman: Math.round(lost.clubman * SPLIT_DEAD_SHARE),
  dinorider: Math.round(lost.dinorider * SPLIT_DEAD_SHARE),
});

const base = (battleId: string, role: 'attacker' | 'defender', createdAt: number) => ({
  id: `srv_${battleId}_${role}`.slice(0, 120),
  category: 'combat' as const,
  sender: 'Höhlen-Wache',
  createdAt,
  read: false,
  starred: false,
  combatRole: role,
});

/** Für jeden, der angegriffen hat, allein oder in einer Rallye. `lost`: seine eigenen Verluste. */
export function caveAttackerMail(battleId: string, caveName: string, fight: AssaultResult, lost: Troops, atMs: number, rally = false): MailEntry {
  const fallen = sum(splitFallen(lost));
  const parts = [
    rally
      ? `Eure Rallye hat gekämpft (Kampfkraft ${num(fight.attackerPower)} gegen ${num(fight.defenderPower)}).`
      : `Dein Trupp hat gekämpft (Kampfkraft ${num(fight.attackerPower)} gegen ${num(fight.defenderPower)}).`,
    fight.won
      ? `${num(sum(lost))} Soldaten sind verletzt (Krankenzelt, bei voller Belegung Friedhof).`
      : `${num(fallen)} Soldaten sind gefallen, ${num(sum(lost) - fallen)} liegen verletzt im Krankenzelt.`,
    fight.won
      ? 'Dein Trupp hält die Höhle jetzt für deine Allianz.'
      : rally ? 'Der Rest deines Trupps ist wieder zu Hause.' : 'Der Rest deines Trupps kehrt heim.',
  ];
  return {
    ...base(battleId, 'attacker', atMs),
    title: `Kampf um die ${caveName} ${fight.won ? 'gewonnen' : 'verloren'}`,
    summary: `Gegner: ${fight.defenderName}`,
    body: parts.join('\n\n'),
    outcome: fight.won ? 'victory' : 'defeat',
  };
}

/** Für jeden, der in der Besatzung saß. `lost`: seine eigenen Verluste. */
export function caveDefenderMail(battleId: string, caveName: string, attackerName: string, fight: AssaultResult, lost: Troops, atMs: number): MailEntry {
  const soldiers = fight.won
    ? `${num(sum(lost))} Soldaten sind betroffen (Krankenzelt, bei voller Belegung Friedhof). Deine Helden und die übrigen Soldaten sind heimgekehrt.`
    : `${num(sum(lost))} Soldaten wurden verletzt und liegen im Krankenzelt. Der Rest hält die Höhle.`;
  return {
    ...base(battleId, 'defender', atMs),
    title: fight.won ? `Aus der ${caveName} vertrieben` : `Angriff auf die ${caveName} abgewehrt`,
    summary: `Angreifer: ${attackerName}`,
    body: `${attackerName} hat deine Besatzung angegriffen (Kampfkraft ${num(fight.attackerPower)} gegen ${num(fight.defenderPower)}).\n\n${soldiers}`,
    outcome: fight.won ? 'defeat' : 'victory',
  };
}

/** Der Trupp oder die Rallye durfte bei der Ankunft nicht (mehr) kämpfen. */
export function caveReturnMail(battleId: string, caveName: string, reason: string, atMs: number): MailEntry {
  return {
    ...base(battleId, 'attacker', atMs),
    title: 'Angriff abgebrochen',
    summary: `Ziel: ${caveName}`,
    body: `${reason}\n\nDein Trupp kehrt ohne Kampf um.`,
    outcome: 'info',
  };
}

/** Verstärkung, die nicht mehr ganz in die Besatzung gepasst hat. */
export function caveRestMail(battleId: string, caveName: string, rest: { troops: Troops; heroIds: string[] }, atMs: number): MailEntry {
  const parts = ['In der Besatzung war nicht genug Platz für deinen ganzen Trupp.'];
  if (sum(rest.troops) > 0) parts.push(`${num(sum(rest.troops))} Soldaten kehren um.`);
  if (rest.heroIds.length > 0) parts.push('Deine Helden kehren um.');
  return {
    ...base(battleId, 'attacker', atMs),
    title: `Kein Platz in der ${caveName}`,
    summary: `Ziel: ${caveName}`,
    body: parts.join('\n\n'),
    outcome: 'info',
  };
}

/** Volle Minuten, die noch bleiben: Nach einem Neustart kann das weniger sein als geplant. */
const minutesLeft = (untilMs: number, nowMs: number) => Math.max(1, Math.ceil((untilMs - nowMs) / 60_000));
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Meldungen für „Server Ereignisse“, jede wird eine eigene Nachricht. */
export function caveEventTexts(event: CaveEvent, nowMs: number, allianceName: (allianceId: string) => string): string[] {
  if (event.type === 'soon') {
    return [`🦴 Noch ${minutesLeft(event.startsAt, nowMs)} Min. bis zum Kampf um die Dino-Höhlen! Mitmachen dürfen Allianzmitglieder ab Signalfeuer Stufe ${CAVE_BATTLE.minBonfire}.`];
  }
  if (event.type === 'start') {
    return [`⚔️ Der Kampf um die Dino-Höhlen hat begonnen und dauert noch ${minutesLeft(event.endsAt, nowMs)} Min.! Jede Höhle gewinnt die Allianz, die am längsten drin sitzt.`];
  }
  if (event.won.length === 0) return ['🦴 Der Kampf um die Dino-Höhlen ist vorbei. Keine Allianz hat eine Höhle gewonnen.'];
  const caveName = (id: string) => CAVE_SPOTS.find((s) => s.id === id)?.name ?? id;
  return event.won.map((w) => `🏆 ${allianceName(w.allianceId)} gewinnt die ${caveName(w.caveId)} für eine Woche (Besetzungszeit ${clock(w.ms)}).`);
}
