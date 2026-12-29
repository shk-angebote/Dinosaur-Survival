/**
 * PvP-Monatsrangliste: reine Regeln. Der Server zählt nach jedem Kampf um eine Siedlung.
 * Alle Zahlen stehen in PVP_RANK.
 */
import { isSameAccount } from './characterRules.ts';

export const PVP_RANK = {
  /** Punkte für einen Sieg gegen einen gleich starken Gegner. */
  attackPoints: 100,
  defencePoints: 60,
  /** Gegner unter diesem Anteil der eigenen Kampfkraft bringt nichts. */
  minRatio: 0.5,
  /** Stärkere Gegner zählen mehr, höchstens so viel wie dieses Vielfache. */
  maxRatio: 2,
  /** Dasselbe Paar zählt nur einmal in dieser Zeit. */
  pairCooldownMs: 24 * 3_600_000,
  /** Wertung desselben Paars im Monat: 1., 2., 3. Mal; danach nichts. */
  pairShares: [1, 0.5, 0.25],
  maxPerDay: 10,
  /** Ein Angriff zählt nur, wenn so viele Soldaten des Verteidigers zu Hause sind (gegen Leerdorf-Siege). */
  minHomeShare: 0.25,
  previousTop: 3,
} as const;

export interface PvpScores {
  season: string;
  scores: Record<string, number>;
  /** Wann und wie oft ein Paar gezählt hat (Schlüssel "kleinere|größere" Kennung). */
  pairs: Record<string, { at: number; n: number }>;
  /** Gewertete Siege je Spieler am jüngsten Tag (UTC). */
  days: Record<string, { day: string; n: number }>;
  previous?: { season: string; top: { uid: string; points: number }[] };
}

export const pvpSeason = (nowMs: number) => new Date(nowMs).toISOString().slice(0, 7);
export const emptyPvpScores = (nowMs: number): PvpScores => ({ season: pvpSeason(nowMs), scores: {}, pairs: {}, days: {} });

export function pvpPoints(ownPower: number, enemyPower: number, attack: boolean): number {
  const ratio = Math.max(0, enemyPower) / Math.max(1, ownPower);
  if (ratio < PVP_RANK.minRatio) return 0;
  return Math.round((attack ? PVP_RANK.attackPoints : PVP_RANK.defencePoints) * Math.min(PVP_RANK.maxRatio, ratio));
}

/** Zum Monatswechsel neu beginnen und die Besten des alten Monats merken. */
export function scoresOfSeason(s: PvpScores, nowMs: number): PvpScores {
  const season = pvpSeason(nowMs);
  if (s.season === season) return s;
  const top = Object.entries(s.scores)
    .map(([uid, points]) => ({ uid, points }))
    .sort((a, b) => b.points - a.points || a.uid.localeCompare(b.uid))
    .slice(0, PVP_RANK.previousTop);
  return { season, scores: {}, pairs: {}, days: {}, previous: top.length ? { season: s.season, top } : s.previous };
}

export interface PvpBattle {
  attackerUid: string;
  defenderUid: string;
  /** Hat der Angreifer gewonnen? */
  won: boolean;
  /** Gesamte Kampfkraft beider Spieler (nicht nur der Trupp), gegen Mini-Trupp-Tricks. */
  attackerTotal: number;
  defenderTotal: number;
  /** Stärke des angreifenden Trupps und der Verteidigung in diesem Kampf. */
  squadPower: number;
  defencePower: number;
  /** Anteil der Soldaten des Verteidigers, die zu Hause waren. */
  defenderHomeShare: number;
  nowMs: number;
}

export function recordPvpBattle(state: PvpScores, b: PvpBattle): PvpScores {
  const s = scoresOfSeason(state, b.nowMs);
  if (isSameAccount(b.attackerUid, b.defenderUid)) return s;
  // Angriff: kein Sieg über ein leeres Dorf. Verteidigung: nur gegen einen ernsthaften Angriff.
  if (b.won ? b.defenderHomeShare < PVP_RANK.minHomeShare : b.squadPower < PVP_RANK.minRatio * b.defencePower) return s;
  const key = pairKey(b.attackerUid, b.defenderUid);
  const pair = s.pairs[key];
  if (pair && b.nowMs - pair.at < PVP_RANK.pairCooldownMs) return s;
  const winner = b.won ? b.attackerUid : b.defenderUid;
  const day = new Date(b.nowMs).toISOString().slice(0, 10);
  const today = s.days[winner]?.day === day ? s.days[winner].n : 0;
  if (today >= PVP_RANK.maxPerDay) return s;
  const base = b.won ? pvpPoints(b.attackerTotal, b.defenderTotal, true) : pvpPoints(b.defenderTotal, b.attackerTotal, false);
  const points = Math.round(base * (PVP_RANK.pairShares[pair?.n ?? 0] ?? 0));
  if (points <= 0) return s;
  return {
    ...s,
    scores: { ...s.scores, [winner]: (s.scores[winner] ?? 0) + points },
    pairs: { ...s.pairs, [key]: { at: b.nowMs, n: (pair?.n ?? 0) + 1 } },
    days: { ...s.days, [winner]: { day, n: today + 1 } },
  };
}

const pairKey = (a: string, b: string) => [a, b].sort().join('|');

/** Gast wird Google-Konto: Kennung auch in den Paar-Schlüsseln ersetzen. */
export function renamePvpUid(s: PvpScores, from: string, to: string): void {
  const move = <T>(o: Record<string, T>, a: string, b: string) => {
    if (a === b || !(a in o)) return;
    o[b] = o[a];
    delete o[a];
  };
  move(s.scores, from, to);
  move(s.days, from, to);
  for (const key of Object.keys(s.pairs)) {
    const [a, b] = key.split('|');
    if (a === from || b === from) move(s.pairs, key, pairKey(a === from ? to : a, b === from ? to : b));
  }
  for (const e of s.previous?.top ?? []) if (e.uid === from) e.uid = to;
}

export function loadPvpScores(raw: unknown, nowMs: number): PvpScores {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PvpScores>;
  const pick = <T>(o: unknown, ok: (v: any) => boolean) =>
    Object.fromEntries(Object.entries((o ?? {}) as Record<string, unknown>).filter(([, v]) => ok(v))) as Record<string, T>;
  const pos = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const top = Array.isArray(r.previous?.top) ? r.previous!.top.filter((e) => e && typeof e.uid === 'string' && Number(e.points) > 0).slice(0, PVP_RANK.previousTop) : [];
  return {
    season: typeof r.season === 'string' ? r.season : pvpSeason(nowMs),
    scores: pick<number>(r.scores, pos),
    pairs: pick<{ at: number; n: number }>(r.pairs, (v) => pos(v?.at) && pos(v?.n)),
    days: pick<{ day: string; n: number }>(r.days, (v) => typeof v?.day === 'string' && pos(v?.n)),
    previous: top.length ? { season: String(r.previous!.season), top } : undefined,
  };
}
