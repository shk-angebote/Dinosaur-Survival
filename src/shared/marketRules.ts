/**
 * Handelsposten (18.12.2026): offener Marktstand für alle Spieler. Regeln für Browser und Server.
 * HIER ANPASSEN: Mengen, Zahl der Angebote, Laufzeit und das erlaubte Tauschverhältnis.
 */

/** Handel ist ab der Freischaltung der Allianzen offen (Signalfeuer Stufe 6). */
export const TRADE_MIN_BONFIRE = 6;

export const MARKET_POST_RULES = {
  minAmount: 10,
  maxAmount: 25_000,
  /** Offene Angebote je Spieler und insgesamt. */
  maxOpenPerPlayer: 3,
  maxOpenTotal: 100,
  /** Ein Angebot verfällt nach dieser Zeit, die hinterlegte Ware geht zurück. */
  lifetimeMs: 3 * 86_400_000,
  /** Gewünschte Menge im Verhältnis zur angebotenen: höchstens halb so viel bis doppelt so viel (1:2 bis 2:1). */
  minRatio: 0.5,
  maxRatio: 2,
  /** Wie lange abgeschlossene Angebote noch in der Liste bleiben. */
  closedKeepMs: 86_400_000,
  maxClosedKept: 50,
} as const;

/** Liegt das Verhältnis im erlaubten Rahmen? */
export function isFairRatio(offerAmount: number, requestAmount: number): boolean {
  if (!(offerAmount > 0) || !(requestAmount > 0)) return false;
  const ratio = requestAmount / offerAmount;
  return ratio >= MARKET_POST_RULES.minRatio - 1e-9 && ratio <= MARKET_POST_RULES.maxRatio + 1e-9;
}
