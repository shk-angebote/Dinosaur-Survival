/**
 * Forschungs-Regeln (M4a): einzige Quelle für Kosten, Dauer und Voraussetzungen.
 * Browser (gameRuntime.js) und Server (economyCommands.ts) benutzen dieselbe Tabelle.
 * Anzeigetexte (Name, Wirkung) bleiben im Browser.
 */

export interface ResearchRule {
  tier: number;
  reqWorkshop: number;
  reqTechs: readonly string[];
  cost: Partial<Record<'meat' | 'wood' | 'stone' | 'fur', number>>;
  /** Grunddauer in Sekunden (vor Boni). */
  duration: number;
}

export const RESEARCH_RULES: Record<string, ResearchRule> = {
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

/** Dauer nach Boni (wie getResearchDuration im Browser): Schamanen, Helden-Bonus (Anteil, z. B. 0.1) und VIP-Prozent. */
export function calcResearchDuration(techId: string, shamans: number, heroResearch: number, vipResearchPct: number): number {
  const rule = RESEARCH_RULES[techId];
  if (!rule) return 0;
  const speedMult = 1 + Math.max(0, shamans) * 0.08 + Math.max(0, heroResearch) + Math.max(0, vipResearchPct) / 100;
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
