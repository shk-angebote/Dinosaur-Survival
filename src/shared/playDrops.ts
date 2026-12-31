/**
 * Zufallsfunde beim normalen Spielen: Beschleuniger und Siedlungs-Teleport aus Jagd, Sammeln und Expeditionen.
 * Hier gilt auch das Tageslimit für Goldene Knochen aus diesen drei Quellen.
 * Gewürfelt wird nur auf dem Server. HIER ANPASSEN: alle Chancen und Tageslimits.
 */
export const SPEEDUP_TARGETS = ['build', 'research', 'train', 'heal', 'general'] as const;
export type SpeedupSpan = '1h' | '8h' | '24h';
export const TELEPORT_ITEM = 'teleportItem';

/** Beschleuniger, dessen Sorte reihum wechselt (z. B. je Woche). */
export const speedupInTurn = (turn: number, span: SpeedupSpan): string => {
  const n = SPEEDUP_TARGETS.length;
  return `speedup_${SPEEDUP_TARGETS[((Math.floor(turn) % n) + n) % n]}_${span}`;
};

export interface DropChance { speedup: number; teleport: number }

export const PLAY_DROPS = {
  /** Gewonnene Dinojagd. */
  hunt: { speedup: 0.08, teleport: 0.006 } as DropChance,
  /** Je Stufe der Sammelstelle, wenn der Trupp sie ganz leert; wer weniger holt, hat anteilig weniger Chance. */
  gatherPerLevel: { speedup: 0.012, teleport: 0.001 } as DropChance,
  expedition: {
    amber_river: { speedup: 0.01, teleport: 0.001 },
    raptor_nest: { speedup: 0.04, teleport: 0.004 },
    mammoth_grave: { speedup: 0.12, teleport: 0.012 },
    obsidian_crater: { speedup: 0.3, teleport: 0.03 },
  } as Record<string, DropChance>,
  /** Dauer eines gefundenen Beschleunigers. */
  spans: { '24h': 0.04, '8h': 0.16 },
  /** Höchstens so viele Funde je Spieler und Tag (Weltzeit), alle Quellen zusammen. */
  perDay: { speedups: 3, teleports: 1, goldenBones: 8 },
};

const NOTHING: DropChance = { speedup: 0, teleport: 0 };
export const huntDrop = (): DropChance => PLAY_DROPS.hunt;
export const expeditionDrop = (id: string): DropChance => (Object.hasOwn(PLAY_DROPS.expedition, id) ? PLAY_DROPS.expedition[id] : NOTHING);
export const gatherDrop = (level: number, share: number): DropChance => {
  const f = Math.max(0, level) * Math.max(0, Math.min(1, share));
  return { speedup: PLAY_DROPS.gatherPerLevel.speedup * f, teleport: PLAY_DROPS.gatherPerLevel.teleport * f };
};

export interface PlayDropTally { day: number; speedups: number; teleports: number; goldenBones?: number }

export function sanitizeDropTally(raw: unknown): PlayDropTally | undefined {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const n = (v: unknown) => Math.max(0, Math.min(1_000_000, Math.floor(Number(v)) || 0));
  return r && n(r.day) > 0 ? { day: n(r.day), speedups: n(r.speedups), teleports: n(r.teleports), goldenBones: n(r.goldenBones) } : undefined;
}

/** Kürzt Goldene Knochen auf den Rest des Tages, würfelt die Funde einer Tätigkeit, legt sie zu `items` und zählt sie im Buch für das Tageslimit. */
export function addPlayDrop(book: { playDrops?: PlayDropTally }, items: Record<string, number>, chance: DropChance, nowMs: number, rand: () => number): void {
  const day = Math.floor(nowMs / 86_400_000);
  const tally = book.playDrops?.day === day ? { ...book.playDrops } : { day, speedups: 0, teleports: 0 };
  const add = (id: string) => { items[id] = (items[id] ?? 0) + 1; };
  if (tally.speedups < PLAY_DROPS.perDay.speedups && rand() < chance.speedup) {
    const r = rand();
    const { spans } = PLAY_DROPS;
    add(speedupInTurn(rand() * SPEEDUP_TARGETS.length, r < spans['24h'] ? '24h' : r < spans['24h'] + spans['8h'] ? '8h' : '1h'));
    tally.speedups += 1;
  }
  if (tally.teleports < PLAY_DROPS.perDay.teleports && rand() < chance.teleport) {
    add(TELEPORT_ITEM);
    tally.teleports += 1;
  }
  if (items.goldenBones) {
    const found = tally.goldenBones ?? 0;
    const granted = Math.min(items.goldenBones, Math.max(0, PLAY_DROPS.perDay.goldenBones - found));
    if (granted) items.goldenBones = granted;
    else delete items.goldenBones;
    tally.goldenBones = found + granted;
  }
  if (tally.speedups || tally.teleports || tally.goldenBones) book.playDrops = tally;
}

/** Zeile für die Anzeige, z. B. „Zufallsfund: 8 % Beschleuniger · 0,6 % Siedlungs-Teleport“. */
export function dropHint(chance: DropChance): string {
  const pct = (x: number) => (Math.round(x * 1000) / 10).toLocaleString('de-DE');
  return `Zufallsfund: ${pct(chance.speedup)} % Beschleuniger · ${pct(chance.teleport)} % Siedlungs-Teleport`;
}

export const goldenBoneHint = (): string => `Goldene Knochen: höchstens ${PLAY_DROPS.perDay.goldenBones} am Tag aus Jagd, Sammeln und Expeditionen`;

/** Ab diesem Signalfeuer liegt einmalig ein Namens-Token im Rucksack. */
export const NAME_TOKEN_GIFT = { bonfire: 5, code: 'NAMENSGESCHENK' } as const;
