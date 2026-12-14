/** Feuerwall-Schutzschild: Dauer und Saphir-Preis. Server und Browser benutzen dieselbe Liste. */
export const SHIELD_ITEMS: Record<string, { seconds: number; sapphires: number; label: string }> = {
  shield_30m: { seconds: 30 * 60, sapphires: 50, label: '30m' },
  shield_1h: { seconds: 3600, sapphires: 80, label: '1h' },
  shield_8h: { seconds: 8 * 3600, sapphires: 300, label: '8h' },
  shield_12h: { seconds: 12 * 3600, sapphires: 400, label: '12h' },
  shield_24h: { seconds: 24 * 3600, sapphires: 600, label: '24h' },
  shield_72h: { seconds: 72 * 3600, sapphires: 1500, label: '72h' },
};

export function shieldRemainingMs(shieldUntil: number | undefined | null, nowMs: number): number {
  return Math.max(0, (Number(shieldUntil) || 0) - nowMs);
}
