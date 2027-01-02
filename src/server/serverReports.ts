/**
 * Berichte, die der Server selbst ins Postfach legt, weil der Betroffene dabei nicht zusehen muss.
 * Kämpfe um Sammelstellen: gatherReports.ts. Rückkehr aus einer Rallye: rallyReturns.ts.
 */
import { splitFallen } from './caveReports.ts';
import type { WorldVolcanoBattleLogDTO } from '../shared/apiTypes.ts';
import type { MailEntry } from '../shared/mailboxStore.ts';

const num = (n: number) => Math.round(n).toLocaleString('de-DE');

/** Einzelner Angriff auf Zitadelle oder Nest. `lost`: die eigenen Verluste. */
export function volcanoAttackMail(
  battleId: string,
  fight: { won: boolean; attackerPower: number; defenderPower: number; defenderName: string },
  lost: { slinger: number; clubman: number; dinorider: number },
  atMs: number,
  nest: boolean,
): MailEntry {
  const total = lost.slinger + lost.clubman + lost.dinorider;
  const dead = splitFallen(lost);
  const fallen = dead.slinger + dead.clubman + dead.dinorider;
  const title = nest
    ? fight.won ? 'Dinonest erobert' : 'Angriff auf das Dinonest gescheitert'
    : fight.won ? 'Vulkan-Zitadelle erobert' : 'Angriff auf die Vulkan-Zitadelle gescheitert';
  const parts = [
    `Dein Trupp hat gekämpft (Kampfkraft ${num(fight.attackerPower)} gegen ${num(fight.defenderPower)}).`,
    fight.won
      ? `${num(total)} Soldaten sind verletzt (Krankenzelt, bei voller Belegung Friedhof).`
      : `${num(fallen)} Soldaten sind gefallen, ${num(total - fallen)} liegen verletzt im Krankenzelt.`,
    fight.won
      ? nest ? 'Dein Trupp hält jetzt das Nest.' : 'Dein Trupp hält jetzt die Zitadelle.'
      : 'Der Rest deines Trupps kehrt heim.',
  ];
  return {
    id: `srv_${battleId}_a`,
    category: 'combat',
    title,
    sender: nest ? 'Nest-Wache' : 'Vulkan-Wache',
    summary: `Gegner: ${fight.defenderName}`,
    body: parts.join('\n\n'),
    createdAt: atMs,
    read: false,
    starred: false,
    combatRole: 'attacker',
    outcome: fight.won ? 'victory' : 'defeat',
  };
}

export function volcanoDefenseMail(battle: WorldVolcanoBattleLogDTO, nest = false): MailEntry {
  const lost = battle.attackerWon;
  const hit = Object.values(battle.defenderWounded || {}).reduce((a, n) => a + Math.max(0, Math.floor(Number(n) || 0)), 0);
  const title = nest
    ? lost ? 'Aus dem Dinonest vertrieben' : 'Angriff auf das Dinonest abgewehrt'
    : lost ? 'Aus der Vulkan-Zitadelle vertrieben' : 'Angriff auf die Vulkan-Zitadelle abgewehrt';
  const soldiers = lost
    ? `${num(hit)} Soldaten sind betroffen (Krankenzelt, bei voller Belegung Friedhof). Deine Helden und die übrigen Soldaten sind heimgekehrt.`
    : `${num(hit)} Soldaten wurden verletzt und liegen im Krankenzelt. Der Rest hält ${nest ? 'das Nest' : 'die Zitadelle'}.`;
  return {
    id: `srv_${battle.battleId}`,
    category: 'combat',
    title,
    sender: nest ? 'Nest-Wache' : 'Vulkan-Wache',
    summary: `Angreifer: ${battle.attackerTribeName}`,
    body: `${battle.attackerTribeName} hat deine Besatzung angegriffen (Kampfkraft ${num(battle.attackerPower)} gegen ${num(battle.defenderPower)}).\n\n${soldiers}`,
    createdAt: battle.timestamp,
    read: false,
    starred: false,
    combatRole: 'defender',
    outcome: lost ? 'defeat' : 'victory',
  };
}
