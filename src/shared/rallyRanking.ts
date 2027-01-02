/** Schadensrangliste einer Dodo-Rallye, wie sie in Bericht und Postfach steht. Geschrieben wird sie vom Server (battleFighters.ts). */
export interface DamageRank {
  rank: number;
  uid: string;
  name: string;
  tag?: string;
  damage: number;
  /** Mitgeschickte Helden mit Stand zum Zeitpunkt des Kampfes. */
  heroes: { id: string; level: number; stars: number }[];
  wounded?: number;
}

/** So viele Plätze stehen höchstens in einem Brief, dazu immer der Empfänger. */
export const RANKING_IN_MAIL = 30;
export const rankingFor = (list: readonly DamageRank[], uid: string): DamageRank[] =>
  list.filter((r, i) => i < RANKING_IN_MAIL || r.uid === uid);
