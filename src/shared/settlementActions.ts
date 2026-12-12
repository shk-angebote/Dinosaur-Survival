/**
 * Aktionen gegen andere Siedlungen. Angriff und Verstärkung sind gesperrt, bis der Server sie selbst berechnet:
 * Bisher würfelte nur der Browser des Angreifers, beim Ziel kam nichts an und die Beute entstand aus dem Nichts.
 */
export function isSettlementActionAvailable(action: string): boolean {
  return action === 'scout';
}

export const SETTLEMENT_RALLY_BLOCKED = 'Allianz-Rallyes auf andere Siedlungen kommen später.';

/** Ziel einer Rally ist eine Spieler-Siedlung (gebaut von buildSettlementRallyTarget). Auch diese Rallyes sind gesperrt. */
export function isSettlementRallyTarget(target: unknown): boolean {
  const t = target && typeof target === 'object' ? (target as { targetId?: unknown; icon?: unknown }) : {};
  return (typeof t.targetId === 'string' && t.targetId.startsWith('settlement_')) || t.icon === 'settlement';
}
