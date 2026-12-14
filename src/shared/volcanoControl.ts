/**
 * Besetzungszeit am Vulkan (docs/vulkan.md): Sie wird während der Schlacht je Seite addiert,
 * Seite ist die Allianz, ohne Allianz der Spieler. Die meiste Zeit gewinnt.
 */
export interface VolcanoSide {
  key: string;
  name: string;
}

export interface VolcanoControl {
  phase: 'battle' | 'peace' | string;
  battleEndsAt: number;
  holds?: Record<string, { name: string; ms: number }>;
  /** Seite, die gerade drin sitzt. */
  holderSide?: string | null;
  /** Bis zu diesem Zeitpunkt ist ihre Zeit schon gutgeschrieben. */
  holdCreditedAt?: number;
}

export function volcanoSide(uid: string, tribeName: string, alliance: { allianceId: string; tag: string; name: string } | null | undefined): VolcanoSide {
  return alliance ? { key: `a:${alliance.allianceId}`, name: `[${alliance.tag}] ${alliance.name}` } : { key: `u:${uid}`, name: tribeName };
}

function pendingMs(v: VolcanoControl, nowMs: number): number {
  if (v.phase !== 'battle' || !v.holderSide) return 0;
  return Math.max(0, Math.min(nowMs, v.battleEndsAt) - (v.holdCreditedAt ?? nowMs));
}

export function creditHold(v: VolcanoControl, nowMs: number): void {
  const entry = v.holderSide ? v.holds?.[v.holderSide] : undefined;
  if (!entry) return;
  entry.ms += pendingMs(v, nowMs);
  v.holdCreditedAt = Math.min(nowMs, v.battleEndsAt);
}

/** Besitzerwechsel: bisherige Seite abrechnen, ab jetzt zählt die neue. */
export function takeHold(v: VolcanoControl, side: VolcanoSide, nowMs: number): void {
  creditHold(v, nowMs);
  v.holds ??= {};
  (v.holds[side.key] ??= { name: side.name, ms: 0 }).name = side.name;
  v.holderSide = side.key;
  v.holdCreditedAt = nowMs;
}

/** Rangliste inklusive der gerade laufenden Zeit. */
export function holdStandings(v: VolcanoControl, nowMs: number): { key: string; name: string; ms: number }[] {
  return Object.entries(v.holds ?? {})
    .map(([key, e]) => ({ key, name: e.name, ms: e.ms + (key === v.holderSide ? pendingMs(v, nowMs) : 0) }))
    .sort((a, b) => b.ms - a.ms);
}

export function volcanoWinner(v: VolcanoControl): { key: string; name: string; ms: number } | null {
  const list = holdStandings(v, v.battleEndsAt).filter((e) => e.ms > 0);
  if (list.length === 0) return null;
  return list.find((e) => e.ms === list[0].ms && e.key === v.holderSide) ?? list[0];
}
