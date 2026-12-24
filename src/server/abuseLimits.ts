/**
 * Obergrenzen gegen Missbrauch durch viele Konten oder übergroße Anfragen (Sicherheitsfunde M2 und M3).
 * Reine Funktionen ohne Netzwerk, damit sie einfach testbar sind.
 */

/** Marsch-Zeiten dürfen höchstens so weit in der Zukunft liegen bzw. in der Vergangenheit beginnen. */
export const MARCH_MAX_SPAN_MS = 24 * 60 * 60 * 1000;
/** Höchstens so viele gleichzeitige Märsche je Spieler. */
export const MAX_MARCHES_PER_PLAYER = 20;
/** Größe eines geteilten Berichts im Chat (als JSON-Text). */
export const MAX_SHARED_REPORT_CHARS = 16 * 1024;

/** Begrenzt Start und Ende eines Marsches auf einen sinnvollen Zeitraum um "jetzt". */
export function clampMarchTimes(startedAt: number, endsAt: number, nowMs: number): { startedAt: number; endsAt: number } {
  const s = Number.isFinite(startedAt) ? startedAt : nowMs;
  const e = Number.isFinite(endsAt) ? endsAt : nowMs + 15000;
  const start = Math.min(nowMs + 60_000, Math.max(nowMs - MARCH_MAX_SPAN_MS, s));
  const end = Math.min(nowMs + MARCH_MAX_SPAN_MS, Math.max(start, e));
  return { startedAt: start, endsAt: end };
}

/** Darf der Spieler einen weiteren (neuen) Marsch anlegen? */
export function canAddMarch(marches: Iterable<{ uid: string; status?: string }>, uid: string): boolean {
  let n = 0;
  for (const m of marches) {
    if (m.uid === uid && m.status !== 'completed') n++;
  }
  return n < MAX_MARCHES_PER_PLAYER;
}

/** Offene Handelsangebote: höchstens 10 je Absender und 20 je Empfänger (gegen Spam an fremde Spieler). */
export const MAX_OPEN_TRADES_PER_SENDER = 10;
export const MAX_OPEN_TRADES_PER_RECIPIENT = 20;
export function canProposeTrade(
  trades: Iterable<{ fromUid: string; toUid: string; status?: string; createdAt?: number }>,
  fromUid: string,
  toUid: string,
  nowMs: number = Date.now()
): boolean {
  let sent = 0;
  let received = 0;
  for (const t of trades) {
    if (t.status !== 'pending') continue;
    // Angebote, die über einen Tag unbeantwortet liegen, zählen nicht mehr (sonst bliebe man dauerhaft gesperrt)
    if (typeof t.createdAt === 'number' && nowMs - t.createdAt > 24 * 60 * 60_000) continue;
    if (t.fromUid === fromUid) sent++;
    if (t.toUid === toUid) received++;
  }
  return sent < MAX_OPEN_TRADES_PER_SENDER && received < MAX_OPEN_TRADES_PER_RECIPIENT;
}

/** Geteilter Bericht: nur ein einfaches Objekt bis zur Höchstgröße, sonst weglassen. */
export function limitSharedReport<T>(raw: unknown, maxChars = MAX_SHARED_REPORT_CHARS): T | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  try {
    return JSON.stringify(raw).length <= maxChars ? (raw as T) : undefined;
  } catch {
    return undefined;
  }
}

/** Zählt Ereignisse je Schlüssel in einem Zeitfenster. true = erlaubt. */
export function createHitLimiter(windowMs: number, max: number, now: () => number = Date.now): (key: string) => boolean {
  const buckets = new Map<string, { count: number; resetAtMs: number }>();
  let lastSweep = 0;
  return (key: string) => {
    const t = now();
    if (t - lastSweep > windowMs) {
      lastSweep = t;
      for (const [k, b] of buckets) if (b.resetAtMs <= t) buckets.delete(k);
      if (buckets.size > 50_000) buckets.clear();
    }
    let b = buckets.get(key);
    if (!b || b.resetAtMs <= t) {
      b = { count: 0, resetAtMs: t + windowMs };
      buckets.set(key, b);
    }
    b.count++;
    return b.count <= max;
  };
}

/** Merkt sich ein Ergebnis für kurze Zeit. Die Rechnung läuft höchstens einmal je Zeitfenster. */
export function createTtlMemo<T>(ttlMs: number, now: () => number = Date.now): (compute: () => T) => T {
  let value: T | undefined;
  let at = -Infinity;
  return (compute: () => T) => {
    const t = now();
    if (value === undefined || t - at >= ttlMs || t < at) {
      value = compute();
      at = t;
    }
    return value;
  };
}
