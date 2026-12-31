/**
 * Erkundung (Stufen-Kampagne im Stil der Whiteout-Survival-Erkundung).
 *
 * Single Source of Truth für Server & Web-Client: Gegner pro Stufe, Erstbelohnung
 * und die Idle-Beute, die sich pro Stunde ansammelt. Alles hier ist deterministisch
 * (kein Zufall), damit Server und Client exakt dasselbe berechnen.
 */

import { huntWinChance } from './huntRules.ts';
import { speedupInTurn, TELEPORT_ITEM } from './playDrops.ts';
import { ASH_ITEM, idleAshPerHour } from './volcanicAsh.ts';
import type { HeroRole, ResourceKey } from './apiTypes.ts';
import { DINO_SPECIES_CONFIG } from './gameConfig.ts';

export const EXPLORATION_MAX_STAGE = 200;
export const EXPLORATION_STAGES_PER_AREA = 10;
/** Durchgang der Erkundung. Wer in einem älteren Durchgang gespielt hat, fängt wieder bei Stufe 1 an (2: nur noch Helden kämpfen). */
export const EXPLORATION_SEASON = 2;
/** Ab diesem Verhältnis von Trupp zu Gegner ist ein Sieg möglich. */
export const EXPLORATION_CLOSE_RATIO = 0.72;
/** Idle-Beute sammelt sich höchstens für so viele Stunden an. */
export const EXPLORATION_IDLE_CAP_HOURS = 12;
/** Ab dieser angesammelten Menge (Stunden) zeigt das Spiel einen Hinweispunkt am Wildnis-Tab. */
export const EXPLORATION_IDLE_HINT_HOURS = 1;

const AREA_NAMES: readonly string[] = [
  'Aschetal',
  'Basaltpfad',
  'Schwefelsumpf',
  'Knochenfeld',
  'Obsidianklippen',
  'Geysir-Ebene',
  'Lavadelta',
  'Nebelwald',
  'Magma-Schlucht',
  'Klauengrat',
  'Donnerhochland',
  'Calderarand',
  'Rauchgrat',
  'Glutwüste',
  'Splitterfelder',
  'Kratersee',
  'Schwefelzinnen',
  'Aschesturm-Pass',
  'Magmakamm',
  'Urwald der Alten'
];

/** Welche Saurierart in welchem Gebiet (je 10 Stufen) auftritt. */
const AREA_SPECIES_IDS: readonly string[] = [
  'compsognathus',
  'velociraptor',
  'velociraptor',
  'dilophosaurus',
  'stegosaurus',
  'triceratops',
  'ankylosaurus',
  'spinosaurus',
  'spinosaurus',
  'tyrannosaurus',
  'tyrannosaurus',
  'tyrannosaurus',
  'ankylosaurus',
  'spinosaurus',
  'spinosaurus',
  'tyrannosaurus',
  'tyrannosaurus',
  'tyrannosaurus',
  'tyrannosaurus',
  'tyrannosaurus'
];

export interface ExplorationRewards {
  resources: Partial<Record<ResourceKey, number>>;
  items: Record<string, number>;
}

export interface ExplorationStageInfo {
  stage: number;
  area: number;
  areaName: string;
  /** 1..10 innerhalb des Gebiets */
  stageInArea: number;
  isBoss: boolean;
  speciesId: string;
  speciesName: string;
  tier: string;
  counterRole: HeroRole;
  accent: string;
  enemyName: string;
  enemyPower: number;
  /** Einmalige Belohnung für den ersten Sieg auf dieser Stufe. */
  rewards: ExplorationRewards;
}

export function clampExplorationStage(stage: number): number {
  const n = Math.floor(Number(stage));
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(EXPLORATION_MAX_STAGE, n));
}

/**
 * Stärke der Gegner (Entscheidung des Auftraggebers, 31.12.2026): In der Erkundung kämpfen nur Helden. Stufe 1 schafft
 * ein neuer Held, Stufe 100 liegt bei rund 120.000, Stufe 200 bei rund 7,4 Mio. (Abschlussstufen eines Gebiets 25 % stärker).
 * Mit den heutigen Helden ist auch voll ausgebaut deutlich vor Stufe 200 Schluss (tests/explorationHeroes.test.ts). Kommen
 * stärkere Helden dazu, reicht der Weg weiter.
 */
export function getExplorationEnemyPower(stage: number): number {
  const n = clampExplorationStage(stage);
  const isBoss = n % EXPLORATION_STAGES_PER_AREA === 0;
  return Math.round((120 + n * n * Math.exp(n / 40)) * (isBoss ? 1.25 : 1));
}

/** Siegchance: ab gleicher Kraft sicher, knapp darunter möglich. Darunter keine Chance, denn ein Versuch kostet nichts. */
export const explorationWinChance = (ratio: number): number => (ratio >= EXPLORATION_CLOSE_RATIO ? huntWinChance(ratio) : 0);

export function getExplorationStage(stageInput: number): ExplorationStageInfo {
  const stage = clampExplorationStage(stageInput);
  const area = Math.ceil(stage / EXPLORATION_STAGES_PER_AREA);
  const stageInArea = ((stage - 1) % EXPLORATION_STAGES_PER_AREA) + 1;
  const isBoss = stageInArea === EXPLORATION_STAGES_PER_AREA;
  const speciesId = AREA_SPECIES_IDS[Math.min(AREA_SPECIES_IDS.length, area) - 1] || 'compsognathus';
  const species = DINO_SPECIES_CONFIG.find((s) => s.id === speciesId) || DINO_SPECIES_CONFIG[0];
  const bossMult = isBoss ? 3 : 1;

  const resources: Partial<Record<ResourceKey, number>> = {
    meat: Math.round((40 + stage * 14) * bossMult),
    wood: Math.round((30 + stage * 11) * bossMult),
    stone: Math.round((22 + stage * 9) * bossMult),
    fur: Math.round((14 + stage * 6) * bossMult)
  };

  const items: Record<string, number> = {
    bones: 1 + Math.floor(stage / 15),
    heroXp: Math.round(stage * 14 * (isBoss ? 2 : 1))
  };
  if (stage % 3 === 0) items.pvePaint = 1 + Math.floor(stage / 30);
  if (stage % 5 === 0) items.gearChest = 1 + Math.floor(stage / 40);
  if (isBoss) {
    items.goldenBones = 1 + Math.floor(stage / 50);
    items.amethystSmall = 2 + Math.floor(stage / 20);
    items[speedupInTurn(area - 1, '8h')] = 1;
  } else if (stage % 5 === 0) {
    items[speedupInTurn(area - 1, '1h')] = 1;
  }
  if (stage % 50 === 0) {
    items[speedupInTurn(stage / 50 - 1, '24h')] = 1;
    items[TELEPORT_ITEM] = 1;
  }

  return {
    stage,
    area,
    areaName: AREA_NAMES[Math.min(AREA_NAMES.length, area) - 1] || AREA_NAMES[0],
    stageInArea,
    isBoss,
    speciesId: species.id,
    speciesName: species.name,
    tier: species.tier,
    counterRole: species.counterRole,
    accent: species.accent,
    enemyName: isBoss ? `Alpha ${species.name}` : species.name,
    enemyPower: getExplorationEnemyPower(stage),
    rewards: { resources, items }
  };
}

export interface ExplorationIdleRates {
  resources: Record<ResourceKey, number>;
  items: Record<string, number>;
}

/** Idle-Ertrag pro Stunde, abhängig von der höchsten besiegten Stufe (0 = noch nichts besiegt). */
export function getExplorationIdleRatesPerHour(highestCleared: number): ExplorationIdleRates {
  const h = Math.max(0, Math.min(EXPLORATION_MAX_STAGE, Math.floor(Number(highestCleared) || 0)));
  if (h <= 0) {
    return { resources: { meat: 0, wood: 0, stone: 0, fur: 0 }, items: { bones: 0, heroXp: 0 } };
  }
  return {
    resources: {
      meat: 24 + h * 7.5,
      wood: 18 + h * 5.5,
      stone: 12 + h * 4.5,
      fur: 8 + h * 3.2
    },
    items: {
      bones: 0.4 + h * 0.02,
      heroXp: 12 + h * 2.2
    }
  };
}

export interface ExplorationIdleResult {
  /** Wie viele Stunden Beute aktuell bereitliegen (auf das Limit gekappt). */
  hours: number;
  capped: boolean;
  resources: Record<ResourceKey, number>;
  items: Record<string, number>;
  /** Angefangene Vulkanasche, die für die nächste Abholung stehen bleibt. */
  ashCarry: number;
  /** true, wenn überhaupt etwas abholbar ist. */
  hasLoot: boolean;
}

/** Angesammelte Idle-Beute seit `sinceMs` (ganze Einheiten, abgerundet). */
export function calcExplorationIdle(highestCleared: number, sinceMs: number, nowMs: number, carry = 0): ExplorationIdleResult {
  const rates = getExplorationIdleRatesPerHour(highestCleared);
  const rawHours = Math.max(0, (nowMs - sinceMs) / 3_600_000);
  const hours = Math.min(EXPLORATION_IDLE_CAP_HOURS, rawHours);
  const resources = {
    meat: Math.floor(rates.resources.meat * hours),
    wood: Math.floor(rates.resources.wood * hours),
    stone: Math.floor(rates.resources.stone * hours),
    fur: Math.floor(rates.resources.fur * hours)
  };
  const ash = idleAshPerHour(highestCleared) * hours + Math.max(0, Math.min(0.999, carry));
  const items: Record<string, number> = {
    [ASH_ITEM]: Math.floor(ash + 1e-9),
    bones: Math.floor(rates.items.bones * hours),
    heroXp: Math.floor(rates.items.heroXp * hours)
  };
  const hasLoot =
    resources.meat + resources.wood + resources.stone + resources.fur + items.bones + items.heroXp + items[ASH_ITEM] > 0;
  const ashCarry = Math.max(0, Math.round((ash - items[ASH_ITEM]) * 1000) / 1000);
  return { hours, capped: rawHours >= EXPLORATION_IDLE_CAP_HOURS, resources, items, ashCarry, hasLoot };
}
