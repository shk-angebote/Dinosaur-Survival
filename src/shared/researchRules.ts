/**
 * Forschungs-Regeln (M4a): einzige Quelle für Kosten, Dauer und Voraussetzungen.
 * Browser (gameRuntime.js) und Server (economyCommands.ts) benutzen dieselbe Tabelle.
 * Anzeigetexte (Name, Wirkung) bleiben im Browser.
 */

import { ASH_GREAT_COST, ASH_LEVEL_COSTS } from './volcanicAsh.ts';
import { RESEARCH_GREAT, RESEARCH_LINES, researchBonus } from './researchTree.ts';

export interface ResearchRule {
  tier: number;
  reqWorkshop: number;
  reqTechs: readonly string[];
  cost: Partial<Record<'meat' | 'wood' | 'stone' | 'fur', number>>;
  /** Vulkanasche (liegt im Rucksack, siehe volcanicAsh.ts). */
  ash?: number;
  /** Grunddauer in Sekunden (vor Boni). */
  duration: number;
}

const BASE_RULES: Record<string, ResearchRule> = {
  "smoking": {
    "tier": 1,
    "reqWorkshop": 1,
    "reqTechs": [],
    "cost": {
      "meat": 20,
      "wood": 45,
      "stone": 20
    },
    "duration": 40
  },
  "tanning": {
    "tier": 1,
    "reqWorkshop": 1,
    "reqTechs": [],
    "cost": {
      "wood": 40,
      "fur": 35
    },
    "duration": 55
  },
  "flint": {
    "tier": 2,
    "reqWorkshop": 2,
    "reqTechs": [
      "smoking"
    ],
    "cost": {
      "wood": 80,
      "stone": 65,
      "fur": 30
    },
    "duration": 210
  },
  "axes": {
    "tier": 2,
    "reqWorkshop": 2,
    "reqTechs": [],
    "cost": {
      "wood": 90,
      "stone": 70
    },
    "duration": 240
  },
  "wedges": {
    "tier": 3,
    "reqWorkshop": 3,
    "reqTechs": [
      "axes"
    ],
    "cost": {
      "wood": 160,
      "stone": 145,
      "fur": 45
    },
    "duration": 960
  },
  "traps": {
    "tier": 3,
    "reqWorkshop": 3,
    "reqTechs": [
      "flint"
    ],
    "cost": {
      "wood": 155,
      "stone": 95,
      "fur": 85
    },
    "duration": 1320
  },
  "nets": {
    "tier": 4,
    "reqWorkshop": 4,
    "reqTechs": [
      "traps",
      "tanning"
    ],
    "cost": {
      "wood": 260,
      "stone": 180,
      "fur": 170
    },
    "duration": 4500
  }
};

/** Stufe 1 bis 5 jeder Stufenforschung: Grundzeit, nötige Zelt-Stufe, Vielfaches der Grundkosten. */
const LEVELS = [
  { duration: 20 * 60, reqWorkshop: 3, factor: 1 },
  { duration: 6 * 3600, reqWorkshop: 5, factor: 3 },
  { duration: 18 * 3600, reqWorkshop: 8, factor: 8 },
  { duration: 2 * 86400, reqWorkshop: 12, factor: 18 },
  { duration: 4 * 86400, reqWorkshop: 16, factor: 40 },
];

const GREAT_RULE = {
  tier: 6,
  reqWorkshop: 20,
  cost: { wood: 60000, stone: 45000, fur: 30000, meat: 30000 },
  duration: 40 * 86400,
};

export const RESEARCH_RULES: Record<string, ResearchRule> = {
  ...BASE_RULES,
  ...Object.fromEntries(
    RESEARCH_LINES.flatMap((line) =>
      LEVELS.map((lv, i) => [
        `${line.key}_${i + 1}`,
        {
          tier: i + 1,
          reqWorkshop: lv.reqWorkshop,
          reqTechs: i === 0 ? line.gate : [`${line.key}_${i}`],
          cost: { wood: 400 * lv.factor, stone: 300 * lv.factor, fur: 200 * lv.factor },
          duration: lv.duration,
          ...(ASH_LEVEL_COSTS[i] > 0 ? { ash: ASH_LEVEL_COSTS[i] } : {}),
        },
      ])
    )
  ),
  ...Object.fromEntries(RESEARCH_GREAT.map((g) => [g.key, { ...GREAT_RULE, reqTechs: g.gate, ash: ASH_GREAT_COST }])),
};

/** Dauer nach Boni (wie getResearchDuration im Browser): Schamanen, Helden-Bonus (Anteil, z. B. 0.1), VIP-Prozent und Forscherwissen. */
export function calcResearchDuration(techId: string, shamans: number, heroResearch: number, vipResearchPct: number, completed: readonly string[] = []): number {
  const rule = RESEARCH_RULES[techId];
  if (!rule) return 0;
  const speedMult = 1 + Math.max(0, shamans) * 0.08 + Math.max(0, heroResearch) + Math.max(0, vipResearchPct) / 100 + researchBonus((id) => completed.includes(id)).researchSpeed;
  return Math.max(10, Math.round(rule.duration / speedMult));
}

/** Prüft Werkstatt-Stufe und Vorgänger-Forschungen. Gibt null zurück, wenn alles erfüllt ist, sonst einen Grund. */
export function checkResearchRequirements(techId: string, workshopLevel: number, completed: readonly string[]): string | null {
  const rule = RESEARCH_RULES[techId];
  if (!rule) return 'Unbekannte Forschung.';
  if (completed.includes(techId)) return 'Bereits erforscht.';
  if (workshopLevel < rule.reqWorkshop) return 'Werkstatt-Stufe zu niedrig.';
  for (const req of rule.reqTechs) if (!completed.includes(req)) return 'Vorgänger-Forschung fehlt.';
  return null;
}

/** Belohnung beim Abschluss einer Forschung (wie finishActiveResearch im Browser). */
export const RESEARCH_COMPLETION_REWARD = { sapphires: 5, items: { bones: 1, heroXp: 120 } as Record<string, number> };
