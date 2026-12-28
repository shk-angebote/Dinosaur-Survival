/** Bausteine für Server-Berichte: Helden und Soldatenstufe eines Trupps, so wie sie im Buch stehen. */
import type { EconomyLedgerDTO } from '../shared/apiTypes.ts';
import { heroRoleLabel, type TroopCounts } from '../shared/combatPower.ts';
import { HERO_NAMES, HERO_ROSTER } from '../shared/heroRules.ts';
import type { MailHeroSummary, MailTroopBreakdown } from '../shared/mailboxStore.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';

export const mailHeroes = (ledger: EconomyLedgerDTO, heroIds: readonly string[]): MailHeroSummary[] =>
  heroIds.map((id) => ({
    id,
    name: HERO_NAMES[id] ?? id,
    role: heroRoleLabel(id) ?? '',
    level: ledger.heroes?.[id]?.level ?? 1,
    rarity: HERO_ROSTER[id],
  }));

/** Soldaten des Trupps mit der höchsten Stufe, die der Spieler von diesen Arten hat. */
export function mailTroops(ledger: EconomyLedgerDTO, troops: TroopCounts): MailTroopBreakdown {
  let tier = 1;
  for (const t of TROOP_TYPES) for (let i = 2; i <= 8; i++) if (troops[t] > 0 && (ledger.troops?.tiers[t]?.[i] || 0) > 0) tier = Math.max(tier, i);
  return { ...troops, tier };
}
