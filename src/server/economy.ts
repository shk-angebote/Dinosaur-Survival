/**
 * Serverseitige Wirtschaftsdaten pro Spieler.
 *
 * Diese Datei enthält keine laufenden Server-Instanzen.
 * Alle Funktionen sind rein – man kann sie ohne WebSocket oder Express testen.
 */

import type { EconomyStateDTO } from '../shared/apiTypes.ts';

const EMPTY_RESOURCES = { wood: 160, stone: 50, meat: 100, fur: 35 };

export function createEmptyEconomyState(nowMs: number): EconomyStateDTO {
  return {
    resources: { ...EMPTY_RESOURCES },
    buildings: {},
    queues: { builds: [] },
    lastUpdatedAt: nowMs,
  };
}

export function getPlayerEconomyState(
  economy: EconomyStateDTO | undefined,
  nowMs: number
): EconomyStateDTO {
  if (economy) return economy;
  return createEmptyEconomyState(nowMs);
}

/**
 * Schreibt einen neuen Wirtschaftszustand.
 * In 9a wird dies noch von keinem Endpunkt aufgerufen.
 * Der Rückgabewert ist der gespeicherte Zustand.
 */
export function setPlayerEconomyState(
  existing: EconomyStateDTO | undefined,
  next: EconomyStateDTO
): EconomyStateDTO {
  return { ...next, lastUpdatedAt: Date.now() };
}
