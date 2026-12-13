/** Rückerstattung bei Beschleunigern. Gilt für Browser (Anzeige) und Server (Gutschrift). */
export interface SpeedupItem {
  id: string;
  actionType?: string;
  seconds?: number;
  speedupTarget?: string;
  name?: string;
  shortLabel?: string;
}

/**
 * Zerlegt überschüssige Beschleunigerzeit (wenn Laufzeit > Restzeit) in kleinere
 * vorhandene Beschleuniger (streng kleiner als das genutzte Item).
 * Bevorzugt zunächst kleinere Stufen derselben Kategorie (z. B. 8h / 1h bei 24h/8h),
 * danach vorhandene 15m- und 5m-Varianten (Allgemein).
 */
export function computeSpeedupExcessRefund({
  excessSeconds,
  usedItemSeconds,
  usedCategory = 'general',
  inventoryItems = [],
}: {
  excessSeconds: number;
  usedItemSeconds: number;
  usedCategory?: string;
  inventoryItems?: SpeedupItem[];
}) {
  let rem = Math.max(0, Math.floor(Number(excessSeconds) || 0));
  const usedSec = Math.max(0, Math.floor(Number(usedItemSeconds) || 0));
  if (rem < 300 || usedSec <= 300) {
    return { refunds: [], refundedSeconds: 0, unrefundedSeconds: rem };
  }

  const speedups = (Array.isArray(inventoryItems) ? inventoryItems : []).filter(
    (it) => it && it.actionType === 'speedup' && Number(it.seconds) > 0 && Number(it.seconds) < usedSec
  );

  // Pro Dauer bevorzugen wir zuerst die gleiche Kategorie, sonst Allgemein
  const byDuration = new Map<number, SpeedupItem>();
  for (const it of speedups) {
    const sec = Number(it.seconds);
    const target = it.speedupTarget || 'general';
    if (target !== usedCategory && target !== 'general') continue;
    const existing = byDuration.get(sec);
    if (!existing || (target === usedCategory && (existing.speedupTarget || 'general') !== usedCategory)) {
      byDuration.set(sec, it);
    }
  }

  const denominations = Array.from(byDuration.values()).sort(
    (a, b) => Number(b.seconds) - Number(a.seconds)
  );

  const refunds: { itemId: string; name?: string; shortLabel?: string; seconds: number; count: number }[] = [];
  let refundedSeconds = 0;

  for (const denom of denominations) {
    const sec = Number(denom.seconds);
    if (sec <= 0 || rem < sec) continue;
    const count = Math.floor(rem / sec);
    if (count > 0) {
      refunds.push({
        itemId: denom.id,
        name: denom.name,
        shortLabel: denom.shortLabel || denom.name,
        seconds: sec,
        count,
      });
      rem -= count * sec;
      refundedSeconds += count * sec;
    }
  }

  return {
    refunds,
    refundedSeconds,
    unrefundedSeconds: rem,
  };
}
