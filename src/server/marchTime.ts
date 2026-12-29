/**
 * Marschzeit, wie der Server sie bestimmt: ausschließlich aus seinen eigenen Daten
 * (Dorfplatz, Ziel, Helden, VIP, Forschung, Vulkan, gewählter Begleiter). Angaben des Browsers zählen nicht.
 */
import { calcMarchSec, heroMarchPct, villagePoint, type MapPoint } from '../shared/marchRules.ts';
import { activeCompanion, withCompanionSpeed } from '../shared/companionRules.ts';
import { researchBonus } from '../shared/researchTree.ts';
import { getVipRule } from '../shared/vipRules.ts';
import type { EconomyLedgerDTO, WorldVolcanoStateDTO } from '../shared/apiTypes.ts';

export function serverMarchSec(
  ledger: EconomyLedgerDTO | undefined,
  village: { tileX: number; tileY: number },
  target: MapPoint,
  volcanoPct: number,
  /** Um diesen Anteil kürzen Fähigkeiten der Helden im Trupp den Weg (heroSkills.ts). */
  skillCut = 0,
  nowMs = Date.now()
): number {
  const sec = calcMarchSec(villagePoint(village), target, {
    hero: heroMarchPct(ledger?.heroes),
    vip: ledger?.vip ? getVipRule(ledger.vip.points).marchSpeedPct / 100 : 0,
    volcano: volcanoPct,
    nets: ledger?.inputs.completedTechs.includes('nets') ?? false,
    research: researchBonus((id) => ledger?.inputs.completedTechs.includes(id) ?? false).marchSpeed,
  });
  return withCompanionSpeed(Math.round(sec * (1 - skillCut)), activeCompanion(ledger?.companions, nowMs)?.bonus);
}

/** Truppentempo aus der Vulkan-Herrschaft: für den Herrscher und seine Allianz. */
export function volcanoSpeedPct(volcano: WorldVolcanoStateDTO | null | undefined, uid: string, allianceId: string | null): number {
  const buffs = volcano?.activeBuffs;
  if (!volcano?.holderUid || !buffs?.active) return 0;
  const mine = volcano.holderUid === uid || Boolean(allianceId && buffs.holderAllianceId === allianceId);
  return mine ? buffs.troopSpeedPct / 100 : 0;
}
