/**
 * Kammern der Dino-Höhlen (docs/superpowers/specs/2026-12-25-dino-hoehlen-design.md).
 * Reine Regeln, einzige Quelle für Browser und Server. HIER ANPASSEN: DELVE, CHAMBERS, LOOT und BONES.
 */
import { CAVE_BATTLE } from './caveBattle.ts';
import type { TroopCounts } from './combatPower.ts';
import { DINO_SPECIES, getDinoCombatPower, type DinoSpeciesRule } from './dinoRules.ts';

export const DELVE = {
  /** So lange dauert jede Kammer, die der Trupp betritt. */
  chamberMs: 60_000,
  /** Halb so stark wie die Bewohner: keine Chance. Gleich stark: sicher. Dazwischen steigt sie gleichmäßig. */
  hopelessRatio: 0.5,
  /** Verwundete je gewonnener Kammer: (unhurtRatio − Verhältnis) × hurtFactor, höchstens maxHurt. Ab unhurtRatio keine. */
  unhurtRatio: 1.35,
  hurtFactor: 0.32,
  maxHurt: 0.22,
  /** Wer scheitert, bringt jeden vierten Soldaten des Trupps verwundet heim. */
  failLoss: 0.25,
};

/** Wer nicht hineindarf, liest im Fenster denselben Satz wie in der Absage des Servers. */
export const CAVE_ENTRY = {
  notOwner: 'Hinein darf nur die Allianz, der diese Dino-Höhle gehört.',
  joinedLate: 'Hinein darf nur, wer beim Ende des letzten Kampfs schon in der Allianz war.',
};

/** Bewohner von Kammer 1 bis 10: dieselben Dinos wie auf der Karte. */
const CHAMBERS: [speciesId: string, level: number][] = [
  ['velociraptor', 3], ['velociraptor', 4], ['velociraptor', 5], ['dilophosaurus', 6], ['dilophosaurus', 8],
  ['stegosaurus', 9], ['stegosaurus', 11], ['triceratops', 13], ['triceratops', 16], ['ankylosaurus', 19],
];
export const CHAMBER_COUNT = CHAMBERS.length;

type Loot = Record<string, number>;

/** Beute von Kammer 1 bis 10. */
const LOOT: Record<string, Loot[]> = {
  cave_north: [
    { amethystLarge: 2 }, { amethystLarge: 2 }, { amethystLarge: 3 }, { amethystLarge: 3 }, { gearChest: 4 },
    { amethystLarge: 5 }, { gearChest: 4 }, { amethystLarge: 8 }, { gearChest: 6 }, { gearChest: 10 },
  ],
  cave_south: [
    { hero_shard_rare: 5 }, { hero_shard_rare: 5 }, { hero_shard_rare: 5 }, { hero_shard_rare: 5 }, { hero_shard_epic: 3 },
    { hero_shard_epic: 4 }, { hero_shard_epic: 5 }, { hero_shard_legendary: 1 }, { hero_shard_legendary: 1 }, { hero_shard_legendary: 3 },
  ],
  cave_west: [
    { pvePaint: 5 }, { pvpPaint: 5 }, { pvePaint: 6 }, { pvpPaint: 6 }, { pvePaint: 6, pvpPaint: 6 },
    { pvePaint: 8 }, { pvpPaint: 8 }, { pvePaint: 10 }, { pvpPaint: 10 }, { pvePaint: 15, pvpPaint: 15 },
  ],
  cave_east: [
    { speedup15m: 2 }, { speedup15m: 2 }, { speedup_general_1h: 1 }, { speedup_general_1h: 1 }, { speedup_general_1h: 1 },
    { march_boost_25: 1 }, { speedup_general_1h: 1 }, { march_boost_50: 1 }, { speedup_general_1h: 2 }, { speedup_general_1h: 3 },
  ],
};
/** Schatzkammern: Goldene Knochen dazu, in jeder Höhle. */
const BONES: Record<number, number> = { 5: 1, 10: 2 };

export interface Chamber {
  species: DinoSpeciesRule;
  level: number;
  treasure: boolean;
}

export function chamberAt(chamber: number): Chamber {
  const [id, level] = CHAMBERS[chamber - 1];
  return { species: DINO_SPECIES.find((s) => s.id === id)!, level, treasure: chamber in BONES };
}

/** Stärke der Bewohner. `easy`: Testschalter CAVE_EASY. */
export function chamberPower(chamber: number, easy = false): number {
  const { species, level } = chamberAt(chamber);
  return Math.round(getDinoCombatPower(species, level) / (easy ? CAVE_BATTLE.easyDivisor : 1));
}

/** Beute der Kammern `from` bis `to` zusammen. */
export function delveLoot(caveId: string, from: number, to: number): Loot {
  const sum: Loot = {};
  for (let n = from; n <= to; n++) {
    const all = { ...LOOT[caveId][n - 1], ...(n in BONES ? { goldenBones: BONES[n] } : {}) };
    for (const [id, qty] of Object.entries(all)) sum[id] = (sum[id] ?? 0) + qty;
  }
  return sum;
}

export const chamberLoot = (caveId: string, chamber: number): Loot => delveLoot(caveId, chamber, chamber);

/** Chance auf den Sieg in einer Kammer. `ratio`: Stärke des Trupps geteilt durch die der Bewohner. */
export const delveChance = (ratio: number): number =>
  Math.max(0, Math.min(1, (ratio - DELVE.hopelessRatio) / (1 - DELVE.hopelessRatio)));

export interface DelveStep {
  chamber: number;
  power: number;
  /** Stärke des Trupps, mit der er in diese Kammer geht. */
  squadPower: number;
  chance: number;
  /** Soldaten, die nach einem Sieg hier noch stehen. */
  standing: TroopCounts;
}

/**
 * Der Weg durch die Kammern `from` bis `to`, solange der Trupp jede gewinnt. Verwundete kämpfen in der nächsten nicht mehr mit.
 * Vorschau im Spiel und Ergebnis auf dem Server rechnen hiermit. `lossFactor`: Forschung „Schildwall“.
 */
export function planDelve(run: {
  from: number;
  to: number;
  troops: TroopCounts;
  powerOf: (troops: TroopCounts, species: DinoSpeciesRule) => number;
  lossFactor: number;
  easy?: boolean;
}): DelveStep[] {
  const steps: DelveStep[] = [];
  let troops = run.troops;
  for (let chamber = run.from; chamber <= run.to; chamber++) {
    const power = chamberPower(chamber, run.easy);
    const squadPower = run.powerOf(troops, chamberAt(chamber).species);
    const ratio = squadPower / power;
    const hurt = Math.max(0, Math.min(DELVE.maxHurt, (DELVE.unhurtRatio - ratio) * DELVE.hurtFactor)) * run.lossFactor;
    const left = (n: number) => n - Math.floor(n * hurt);
    troops = { slinger: left(troops.slinger), clubman: left(troops.clubman), dinorider: left(troops.dinorider) };
    steps.push({ chamber, power, squadPower, chance: delveChance(ratio), standing: troops });
  }
  return steps;
}

/** Verwundete des ganzen Zugs. `standing`: wer nach der letzten gewonnenen Kammer noch steht. */
export function delveWounded(troops: TroopCounts, standing: TroopCounts, victory: boolean, lossFactor: number): TroopCounts {
  const hurt = (t: keyof TroopCounts) => Math.max(troops[t] - standing[t], victory ? 0 : Math.floor(troops[t] * DELVE.failLoss * lossFactor));
  return { slinger: hurt('slinger'), clubman: hurt('clubman'), dinorider: hurt('dinorider') };
}

/** Geräumte Kammern eines Spielers. `fight`: der Kampf, zu dem der Stand gehört (Beginn, zugleich seine Kennung). */
export interface ChamberProgress {
  fight: number;
  cleared: number;
}

/** So viele Kammern hat der Spieler in dieser Höhle seit dem Kampf `fight` geräumt. */
export function clearedChambers(progress: Record<string, ChamberProgress> | undefined, caveId: string, fight: number): number {
  const p = progress?.[caveId];
  return p?.fight === fight ? p.cleared : 0;
}
