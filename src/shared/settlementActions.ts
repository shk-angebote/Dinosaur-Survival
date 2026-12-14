/**
 * Aktionen gegen andere Siedlungen, die der Browser selbst ausführen darf: keine mehr.
 * Spähen und Angreifen laufen über den Server (launchPvpScout/launchPvpAttack, docs/pvp.md), Verstärkung bleibt gesperrt.
 * Die alten Wege im Browser (erfundener Spähbericht, Würfeln ohne Ziel) dürfen nie wieder benutzt werden.
 */
export function isSettlementActionAvailable(_action: string): boolean {
  return false;
}

export const SETTLEMENT_RALLY_BLOCKED = 'Allianz-Rallyes auf andere Siedlungen kommen später.';

/** Ziel einer Rally ist eine Spieler-Siedlung (gebaut von buildSettlementRallyTarget). Auch diese Rallyes sind gesperrt. */
export function isSettlementRallyTarget(target: unknown): boolean {
  const t = target && typeof target === 'object' ? (target as { targetId?: unknown; icon?: unknown }) : {};
  return (typeof t.targetId === 'string' && t.targetId.startsWith('settlement_')) || t.icon === 'settlement';
}
