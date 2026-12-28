/**
 * Stufe und Kampfkraft eines Dorfs, wie andere sie sehen: auf der Karte, in der Allianz und im Chat.
 * Sie kommen aus dem Server-Buch. Nur wenn der Server kein Buch führt (Feuerschalter), gilt die Meldung des Browsers.
 */
import { INITIAL_SETTLEMENT_BONFIRE_LEVEL, INITIAL_SETTLEMENT_POWER, type EconomyLedgerDTO } from '../shared/apiTypes.ts';
import { playerPower } from '../shared/powerRules.ts';

export interface VillageValues { bonfireLevel: number; power: number }

const level = (raw: unknown) => Math.max(1, Math.min(25, Math.floor(Number(raw) || 0)));

/** Ohne Buch ist es ein neues Dorf, das noch nichts vorzuweisen hat. */
export function ledgerVillage(ledger: EconomyLedgerDTO | undefined): VillageValues {
  if (!ledger) return { bonfireLevel: INITIAL_SETTLEMENT_BONFIRE_LEVEL, power: INITIAL_SETTLEMENT_POWER };
  return { bonfireLevel: level(ledger.buildings?.bonfire?.level), power: playerPower(ledger).total };
}

export function reportedVillage(body: { bonfireLevel?: unknown; power?: unknown }): VillageValues {
  return { bonfireLevel: level(body.bonfireLevel), power: Math.max(0, Math.min(100_000_000, Math.floor(Number(body.power) || 0))) };
}
