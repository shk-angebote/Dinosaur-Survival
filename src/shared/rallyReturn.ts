import type { RallyParticipantOutcomeDTO } from './rallyEngine.ts';

/**
 * Änderung am Dorf-Bestand bei der Rückkehr. Blieben die Soldaten während der Rallye im Bestand (gebunden),
 * gehen nur Verwundete und Gefallene ab. Bei älteren Rallyes waren sie abgezogen, dann kommen die Überlebenden zurück.
 */
export function rallyTroopDelta(outcome: Partial<RallyParticipantOutcomeDTO>, stayed: boolean): { slinger: number; clubman: number; dinorider: number } {
  const n = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const pick = (key: 'slinger' | 'rider' | 'clubber') =>
    outcome.serverBooked ? 0 : stayed ? 0 - n(outcome.wounded?.[key]) - n(outcome.dead?.[key]) : n(outcome.surviving?.[key]);
  return { slinger: pick('slinger'), clubman: pick('clubber'), dinorider: pick('rider') };
}
