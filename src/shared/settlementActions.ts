/**
 * Aktionen gegen andere Siedlungen, die der Browser selbst ausführen darf: nur noch das Spähen.
 * Angriffe laufen über den Server (launchPvpAttack, docs/pvp.md), Verstärkung bleibt gesperrt.
 * Der alte Angriffsweg im Browser (Würfeln ohne Ziel, Beute aus dem Nichts) darf nie wieder benutzt werden.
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
