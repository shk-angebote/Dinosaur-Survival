/**
 * „Alle nötigen einsetzen“: welche Beschleuniger zusammen einen laufenden Vorgang abschließen.
 * Browser (Vorschau und Nachfrage) und Server (Buchung) rechnen mit derselben Funktion.
 */
import { computeSpeedupExcessRefund } from './speedupRefund.ts';

export type SpeedupKind = 'build' | 'research' | 'train' | 'heal';
export const SPEEDUP_KINDS: SpeedupKind[] = ['build', 'research', 'train', 'heal'];

export interface SpeedupStock { id: string; seconds: number; target: string; have: number }
export interface SpeedupUse { itemId: string; count: number }
export interface SpeedupPlan {
  used: SpeedupUse[];
  refunds: SpeedupUse[];
  /** So viel Zeit bleibt danach noch übrig (0 = fertig). */
  leftSec: number;
  finishes: boolean;
}

/** Große zuerst, zum Schluss der kleinste, der den Rest deckt. Was dadurch überflüssig wird, bleibt im Rucksack. */
function fill(stock: SpeedupStock[], needSec: number): { used: Map<SpeedupStock, number>; total: number } {
  const used = new Map<SpeedupStock, number>();
  const sizes = stock.filter((s) => s.seconds > 0 && s.have > 0).sort((a, b) => b.seconds - a.seconds);
  let total = 0;
  for (const s of sizes) {
    const n = Math.min(Math.floor(s.have), Math.floor((needSec - total) / s.seconds));
    if (n > 0) { used.set(s, n); total += n * s.seconds; }
  }
  if (total < needSec) {
    const last = [...sizes].reverse().find((s) => (used.get(s) ?? 0) < Math.floor(s.have));
    if (last) { used.set(last, (used.get(last) ?? 0) + 1); total += last.seconds; }
  }
  for (const s of [...sizes].reverse()) {
    const spare = Math.min(used.get(s) ?? 0, Math.floor(Math.max(0, total - needSec) / s.seconds));
    if (spare > 0) { used.set(s, used.get(s)! - spare); total -= spare * s.seconds; }
  }
  for (const [s, n] of used) if (n <= 0) used.delete(s);
  return { used, total };
}

/** Erst die passenden, dann (nur wenn erlaubt und nötig) die allgemeinen. */
export function planSpeedups(stock: SpeedupStock[], kind: SpeedupKind, remainingSec: number, allowGeneral: boolean): SpeedupPlan {
  const need = Math.max(0, Math.ceil(remainingSec));
  const own = fill(stock.filter((s) => s.target === kind), need);
  const general = allowGeneral && own.total < need ? fill(stock.filter((s) => s.target === 'general'), need - own.total) : { used: new Map<SpeedupStock, number>(), total: 0 };
  const all = [...own.used, ...general.used];
  const total = own.total + general.total;
  const used = all.map(([s, count]) => ({ itemId: s.id, count }));
  // Der Überschuss steckt im zuletzt genommenen: Er wird wie bei einem einzelnen Beschleuniger klein zurückgegeben
  const lastGroup = [...(general.used.size ? general.used : own.used).keys()];
  const smallest = lastGroup.sort((a, b) => a.seconds - b.seconds)[0];
  const refunds = smallest && total > need
    ? computeSpeedupExcessRefund({
        excessSeconds: total - need,
        usedItemSeconds: smallest.seconds,
        usedCategory: smallest.target,
        inventoryItems: stock.map((s) => ({ id: s.id, actionType: 'speedup', seconds: s.seconds, speedupTarget: s.target })),
      }).refunds.map((r) => ({ itemId: r.itemId, count: r.count }))
    : [];
  return { used, refunds, leftSec: Math.max(0, need - total), finishes: total >= need };
}
