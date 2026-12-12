/**
 * Aktionen gegen andere Siedlungen. Angriff und Verstärkung sind gesperrt, bis der Server sie selbst berechnet:
 * Bisher würfelte nur der Browser des Angreifers, beim Ziel kam nichts an und die Beute entstand aus dem Nichts.
 */
export function isSettlementActionAvailable(action: string): boolean {
  return action === 'scout';
}
