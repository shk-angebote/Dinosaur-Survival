/**
 * Verdiente Skins (Roulette) und der Vorteil im Umkreis des Obsidianvulkans.
 * Wem ein Skin gehört und wer ihn trägt, steht im Server-Buch (roulette). Auf der Karte steht es an der Siedlung.
 * HIER ANPASSEN: Umkreis und Höhe des Vorteils.
 */
import { ROULETTE, type RouletteState } from './rouletteRules.ts';

export const OBSIDIAN_AURA = {
  /** Umkreis in Feldern von Dorfmitte zu Dorfmitte, als Viereck: nach jeder Seite so weit. */
  radius: 10,
  /** Ausbildung, Heilung und Marsch so viel Prozent schneller. Mehrere Umkreise zählen nicht mehrfach. */
  pct: 5,
} as const;

export interface EarnedSkins { skin?: 'obsidian_volcano'; marchSkin?: 'ruler_march' }

export const ownsObsidianVolcano = (s: RouletteState | undefined): boolean => (s?.fragments ?? 0) >= ROULETTE.fragments;

/** Was gerade getragen wird. Nur was einem auch gehört. */
export const wornSkins = (s: RouletteState | undefined): EarnedSkins => ({
  ...(s?.wearsVolcano && ownsObsidianVolcano(s) ? { skin: 'obsidian_volcano' as const } : {}),
  ...(s?.wearsMarch && s.ownsMarch ? { marchSkin: 'ruler_march' as const } : {}),
});

export type SkinChoice = 'obsidian_volcano' | 'settlement_off' | 'ruler_march' | 'march_off';

/** Neuer Stand nach dem An- oder Ablegen, null wenn einem der Skin nicht gehört. */
export function chooseSkin(s: RouletteState, choice: SkinChoice): RouletteState | null {
  const { wearsVolcano, wearsMarch, ...rest } = s;
  const volcano = choice === 'obsidian_volcano' || (wearsVolcano && choice !== 'settlement_off');
  const march = choice === 'ruler_march' || (wearsMarch && choice !== 'march_off');
  if (choice === 'obsidian_volcano' && !ownsObsidianVolcano(s)) return null;
  if (choice === 'ruler_march' && !s.ownsMarch) return null;
  return { ...rest, ...(volcano ? { wearsVolcano: true as const } : {}), ...(march ? { wearsMarch: true as const } : {}) };
}

export const SKIN_CHOICES: readonly SkinChoice[] = ['obsidian_volcano', 'settlement_off', 'ruler_march', 'march_off'];

interface AuraVillage extends EarnedSkins { tileX: number; tileY: number }

/** Vorteil in Prozent für ein Dorf an dieser Stelle (0 oder 5). Zählt auch für das eigene und für fremde Dörfer. */
export function obsidianAuraPct(tile: { tileX: number; tileY: number }, villages: Iterable<AuraVillage>): number {
  for (const v of villages) {
    if (v.skin === 'obsidian_volcano' && Math.max(Math.abs(v.tileX - tile.tileX), Math.abs(v.tileY - tile.tileY)) <= OBSIDIAN_AURA.radius) return OBSIDIAN_AURA.pct;
  }
  return 0;
}
