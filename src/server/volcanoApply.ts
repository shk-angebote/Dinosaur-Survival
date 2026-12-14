/** Besatzung übernehmen und die daraus abgeleiteten Werte neu rechnen. */
import type { WorldVolcanoStateDTO } from '../shared/apiTypes.ts';
import { computeVolcanoAllianceBuffs } from '../shared/volcanoBuffs.ts';
import { garrisonPowerOf, garrisonTroopsOf, type VolcanoContribution } from '../shared/volcanoGarrison.ts';
import { recordPeakBuffs } from '../shared/volcanoLord.ts';

export function applyGarrison(v: WorldVolcanoStateDTO, list: VolcanoContribution[]): void {
  const captor = list.find((c) => c.uid === v.holderUid);
  v.contributions = list;
  v.garrisonTroops = garrisonTroopsOf(list);
  v.garrisonPower = Math.max(80, garrisonPowerOf(list, v.holderUid, v.lordUid ?? null));
  v.garrisonHeroIds = (captor?.heroIds ?? []).slice(0, 3);
  v.garrisonHeroNames = captor?.heroNames.length ? captor.heroNames.slice(0, 3) : ['Stammes-Garde'];
  // Zuletzt, damit Helden und Truppen schon neu sind
  if (v.holderSide) recordPeakBuffs(v, v.holderSide, computeVolcanoAllianceBuffs(v));
}
