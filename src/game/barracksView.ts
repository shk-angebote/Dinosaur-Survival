/** Aufbau des Kasernen-Fensters (17.12.2026): drei Reiter statt einer langen Seite. */

export type BarracksTabId = 'train' | 'upgrade' | 'troops';

export function barracksTabs(canUpgrade: boolean): { id: BarracksTabId; label: string; dot: boolean }[] {
  return [
    { id: 'train', label: 'Ausbilden', dot: false },
    { id: 'upgrade', label: 'Aufwerten', dot: canUpgrade },
    { id: 'troops', label: 'Truppen', dot: false },
  ];
}

/** Niedrigere Stufen, auf denen Soldaten zum Aufwerten stehen. */
export function upgradeSources(tiers: Record<number, number>, maxTier: number): { tier: number; count: number }[] {
  const out: { tier: number; count: number }[] = [];
  for (let tier = 1; tier < maxTier; tier++) {
    const count = Math.max(0, Math.floor(Number(tiers[tier]) || 0));
    if (count > 0) out.push({ tier, count });
  }
  return out;
}
