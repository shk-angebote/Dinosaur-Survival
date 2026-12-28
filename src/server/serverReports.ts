/**
 * Berichte, die der Server selbst ins Postfach legt, weil der Betroffene dabei nicht zusehen muss.
 * Kämpfe um Sammelstellen: gatherReports.ts. Rallyes berichtet der Browser bei der Rückkehr noch selbst.
 */
import type { WorldVolcanoBattleLogDTO } from '../shared/apiTypes.ts';
import type { MailEntry } from '../shared/mailboxStore.ts';

const num = (n: number) => Math.round(n).toLocaleString('de-DE');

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
