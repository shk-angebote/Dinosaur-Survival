/**
 * VIP-Stufen und Tagesbelohnungen (M3c). Muss mit VIP_LEVELS und DAILY_LOGIN_REWARDS in gameRuntime.js übereinstimmen
 * (tests/vipRules.test.ts vergleicht beides mit dem Quelltext).
 */

export interface VipLevelRule {
  level: number;
  reqPoints: number;
  resProdPct: number;
  buildSpeedPct: number;
  researchSpeedPct: number;
  marchSpeedPct: number;
  troopPowerPct: number;
  freeFinishSec: number;
  extraMarchSlot: number;
}

export const VIP_LEVEL_RULES: readonly VipLevelRule[] = [
  {
    "level": 1,
    "reqPoints": 0,
    "resProdPct": 3,
    "buildSpeedPct": 3,
    "researchSpeedPct": 0,
    "marchSpeedPct": 0,
    "troopPowerPct": 0,
    "freeFinishSec": 45,
    "extraMarchSlot": 0
  },
  {
    "level": 2,
    "reqPoints": 1000,
    "resProdPct": 6,
    "buildSpeedPct": 6,
    "researchSpeedPct": 3,
    "marchSpeedPct": 3,
    "troopPowerPct": 1,
    "freeFinishSec": 60,
    "extraMarchSlot": 0
  },
  {
    "level": 3,
    "reqPoints": 3500,
    "resProdPct": 9,
    "buildSpeedPct": 9,
    "researchSpeedPct": 6,
    "marchSpeedPct": 5,
    "troopPowerPct": 2,
    "freeFinishSec": 90,
    "extraMarchSlot": 0
  },
  {
    "level": 4,
    "reqPoints": 8000,
    "resProdPct": 12,
    "buildSpeedPct": 12,
    "researchSpeedPct": 9,
    "marchSpeedPct": 7,
    "troopPowerPct": 3,
    "freeFinishSec": 120,
    "extraMarchSlot": 0
  },
  {
    "level": 5,
    "reqPoints": 18000,
    "resProdPct": 15,
    "buildSpeedPct": 15,
    "researchSpeedPct": 12,
    "marchSpeedPct": 9,
    "troopPowerPct": 4,
    "freeFinishSec": 180,
    "extraMarchSlot": 0
  },
  {
    "level": 6,
    "reqPoints": 35000,
    "resProdPct": 19,
    "buildSpeedPct": 18,
    "researchSpeedPct": 15,
    "marchSpeedPct": 11,
    "troopPowerPct": 6,
    "freeFinishSec": 240,
    "extraMarchSlot": 0
  },
  {
    "level": 7,
    "reqPoints": 65000,
    "resProdPct": 24,
    "buildSpeedPct": 22,
    "researchSpeedPct": 19,
    "marchSpeedPct": 14,
    "troopPowerPct": 8,
    "freeFinishSec": 300,
    "extraMarchSlot": 0
  },
  {
    "level": 8,
    "reqPoints": 110000,
    "resProdPct": 30,
    "buildSpeedPct": 26,
    "researchSpeedPct": 23,
    "marchSpeedPct": 17,
    "troopPowerPct": 10,
    "freeFinishSec": 420,
    "extraMarchSlot": 1
  },
  {
    "level": 9,
    "reqPoints": 180000,
    "resProdPct": 37,
    "buildSpeedPct": 32,
    "researchSpeedPct": 28,
    "marchSpeedPct": 21,
    "troopPowerPct": 12,
    "freeFinishSec": 600,
    "extraMarchSlot": 1
  },
  {
    "level": 10,
    "reqPoints": 300000,
    "resProdPct": 45,
    "buildSpeedPct": 38,
    "researchSpeedPct": 34,
    "marchSpeedPct": 26,
    "troopPowerPct": 15,
    "freeFinishSec": 900,
    "extraMarchSlot": 1
  }
];

export function getVipRule(points: number): VipLevelRule {
  const pts = Math.max(0, Math.floor(Number(points) || 0));
  let current = VIP_LEVEL_RULES[0];
  for (const l of VIP_LEVEL_RULES) {
    if (pts >= l.reqPoints) current = l;
    else break;
  }
  return current;
}

export function vipPointsNeededForNext(points: number): number {
  const cur = getVipRule(points);
  const next = VIP_LEVEL_RULES.find((l) => l.level === cur.level + 1);
  return next ? Math.max(0, next.reqPoints - Math.max(0, Math.floor(Number(points) || 0))) : 0;
}

/** Punkte pro VIP-Token. */
export const VIP_TOKEN_POINTS: Record<string, number> = { vipToken100: 100, vipToken500: 500 };

/** Feste Punktepakete gegen Saphire: Punkte -> Saphir-Preis. */
export const VIP_SAPPHIRE_PACKAGES: Record<number, number> = { 100: 50, 500: 225, 2500: 1000 };

/** Preis für "bis zur nächsten Stufe auffüllen". */
export const vipFillCost = (points: number): number => Math.max(1, Math.ceil(points * 0.45));

export const vipDailyPoints = (level: number): number => 100 + (Math.max(1, level) - 1) * 20;

export interface DailyLoginReward {
  day: number;
  sapphires: number;
  packages: { itemId: string; count: number }[];
}

export const DAILY_LOGIN_REWARD_RULES: readonly DailyLoginReward[] = [
  {
    "day": 1,
    "sapphires": 25,
    "packages": [
      {
        "itemId": "crateMeat",
        "count": 1
      },
      {
        "itemId": "crateWood",
        "count": 1
      }
    ]
  },
  {
    "day": 2,
    "sapphires": 35,
    "packages": [
      {
        "itemId": "crateStone",
        "count": 1
      },
      {
        "itemId": "crateFur",
        "count": 1
      }
    ]
  },
  {
    "day": 3,
    "sapphires": 45,
    "packages": [
      {
        "itemId": "crateMeat",
        "count": 2
      },
      {
        "itemId": "crateWood",
        "count": 2
      }
    ]
  },
  {
    "day": 4,
    "sapphires": 55,
    "packages": [
      {
        "itemId": "crateStone",
        "count": 2
      },
      {
        "itemId": "crateFur",
        "count": 2
      }
    ]
  },
  {
    "day": 5,
    "sapphires": 70,
    "packages": [
      {
        "itemId": "crateMeat",
        "count": 2
      },
      {
        "itemId": "crateWood",
        "count": 2
      },
      {
        "itemId": "crateStone",
        "count": 1
      }
    ]
  },
  {
    "day": 6,
    "sapphires": 85,
    "packages": [
      {
        "itemId": "crateStone",
        "count": 2
      },
      {
        "itemId": "crateFur",
        "count": 2
      },
      {
        "itemId": "speedup5m",
        "count": 1
      }
    ]
  },
  {
    "day": 7,
    "sapphires": 150,
    "packages": [
      {
        "itemId": "crateMeat",
        "count": 2
      },
      {
        "itemId": "crateWood",
        "count": 2
      },
      {
        "itemId": "crateStone",
        "count": 2
      },
      {
        "itemId": "crateFur",
        "count": 2
      },
      {
        "itemId": "goldenBones",
        "count": 1
      }
    ]
  }
];

/** Tageswechsel der Server-Belohnungen: UTC (Entscheidung offen, hier zentral änderbar). */
export const dayKeyUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
