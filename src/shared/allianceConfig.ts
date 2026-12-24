import type { ResourceKey } from './apiTypes';
import { getResourceDisplayLabel, t } from './i18n';
import { ALLIANCE_HQ_FIELD_SIZE, ALLIANCE_TOTEM_FIELD_SIZE, allianceFieldHalf, allianceFieldSize, type AllianceStructureKind } from './allianceSizes.ts';

export { ALLIANCE_HQ_FIELD_SIZE, ALLIANCE_TOTEM_FIELD_SIZE, allianceFieldHalf, allianceFieldSize };
export type { AllianceStructureKind };

export type AllianceRank = 1 | 2 | 3 | 4 | 5;

export interface AllianceRankMeta {
  rank: AllianceRank;
  code: string;
  name: string;
  shortName: string;
  description: string;
  color: string;
}

/**
 * 5-stufige Allianzhierarchie:
 * Die beiden obersten Ränge sind Anführer (Rang 5) und Vize-Anführer (Rang 4).
 */
export const ALLIANCE_RANKS: Record<AllianceRank, AllianceRankMeta> = {
  5: {
    rank: 5,
    code: 'R5',
    name: 'Anführer',
    shortName: 'Anführer',
    description: 'Oberste Führung: Ränge 1–5 verwalten, Führung übergeben, HQ/Totems bauen & Allianz-Lager einsetzen.',
    color: '#fbbf24',
  },
  4: {
    rank: 4,
    code: 'R4',
    name: 'Vize-Anführer',
    shortName: 'Vize-Anführer',
    description: 'Stellvertretung: Ränge 1–3 verwalten, Mitglieder entfernen, HQ/Totems bauen & Skills aus dem Lager fördern.',
    color: '#fb923c',
  },
  3: {
    rank: 3,
    code: 'R3',
    name: 'Kriegsherr',
    shortName: 'Kriegsherr',
    description: 'Taktiker: Fokus-Skill im Allianz-Skillbaum festlegen und Angriffe koordinieren.',
    color: '#60a5fa',
  },
  2: {
    rank: 2,
    code: 'R2',
    name: 'Jäger',
    shortName: 'Jäger',
    description: 'Bewährtes Mitglied: Voller Zugriff auf Allianzchat, Allianz-Lager-Spenden und Gebietsboni.',
    color: '#4ade80',
  },
  1: {
    rank: 1,
    code: 'R1',
    name: 'Rekrut',
    shortName: 'Rekrut',
    description: 'Neues Mitglied: Zugriff auf Allianzchat, Spenden ins Allianz-Lager und Gebietsboni.',
    color: '#a8a29e',
  },
};

export const ALLIANCE_RANK_LIST: AllianceRankMeta[] = [
  ALLIANCE_RANKS[5],
  ALLIANCE_RANKS[4],
  ALLIANCE_RANKS[3],
  ALLIANCE_RANKS[2],
  ALLIANCE_RANKS[1],
];

for (const rk of [5, 4, 3, 2, 1] as AllianceRank[]) {
  const entry = ALLIANCE_RANKS[rk];
  const fallbackName = entry.name;
  const fallbackDesc = entry.description;
  Object.defineProperties(entry, {
    name: {
      enumerable: true,
      configurable: true,
      get() {
        const tr = t(`ali.rank.${rk}.name`);
        return tr && tr !== `ali.rank.${rk}.name` ? tr : fallbackName;
      },
    },
    shortName: {
      enumerable: true,
      configurable: true,
      get() {
        const tr = t(`ali.rank.${rk}.name`);
        return tr && tr !== `ali.rank.${rk}.name` ? tr : fallbackName;
      },
    },
    description: {
      enumerable: true,
      configurable: true,
      get() {
        const tr = t(`ali.rank.${rk}.desc`);
        return tr && tr !== `ali.rank.${rk}.desc` ? tr : fallbackDesc;
      },
    },
  });
}

export function isValidAllianceRank(val: unknown): val is AllianceRank {
  return val === 1 || val === 2 || val === 3 || val === 4 || val === 5;
}

export const ALLIANCE_TAG_REGEX = /^[A-Z]{3}$/;
export const ALLIANCE_TAG_FORMAT_ERROR = 'Das Kürzel muss genau 3 Großbuchstaben (A-Z) haben';
export const ALLIANCE_DEFAULT_SERVER_ID = 'caldera_s1';

export function normalizeAllianceServerId(serverId: unknown): string {
  if (typeof serverId === 'string') {
    const clean = serverId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    if (clean) return clean;
  }
  return ALLIANCE_DEFAULT_SERVER_ID;
}

export function sanitizeAllianceTagInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
}

export function isValidAllianceTag(tag: unknown): tag is string {
  return typeof tag === 'string' && ALLIANCE_TAG_REGEX.test(tag);
}

export function canEditAllianceSettings(rank: AllianceRank): boolean {
  return rank >= 4;
}

export function canUpgradeAllianceSkill(rank: AllianceRank): boolean {
  return rank >= 4;
}

export function canSpendAllianceWarehouse(rank: AllianceRank): boolean {
  return rank >= 4;
}

export function canBuildAllianceStructure(rank: AllianceRank): boolean {
  return rank >= 4;
}

export function canSetPrioritySkill(rank: AllianceRank): boolean {
  return rank >= 3;
}

export function canKickMember(actorRank: AllianceRank, targetRank: AllianceRank): boolean {
  if (actorRank === 5) return targetRank < 5;
  if (actorRank === 4) return targetRank <= 3;
  return false;
}

export function canAssignRank(
  actorRank: AllianceRank,
  targetCurrentRank: AllianceRank,
  nextRank: AllianceRank
): boolean {
  if (targetCurrentRank === nextRank) return false;
  if (actorRank === 5) {
    // Anführer kann jedes Mitglied auf R1–R4 setzen oder die Führung (R5) übergeben
    return targetCurrentRank < 5 && nextRank >= 1 && nextRank <= 5;
  }
  if (actorRank === 4) {
    // Vize-Anführer kann R1–R3 untereinander befördern/degradieren
    return targetCurrentRank <= 3 && nextRank >= 1 && nextRank <= 3;
  }
  return false;
}

// ==================== ALLIANZ-LAGER, HAUPTSTÜTZPUNKT & 15x15 TOTEMPFÄHLE ====================

export const ALLIANCE_HQ_MIN_MEMBERS = 10;
/** Zweites Hauptquartier (nur im toten Land): mehr Mitglieder, dreifache Kosten. */
export const ALLIANCE_HQ2_MIN_MEMBERS = 25;
/** Totempfahl-Feld (25×25). Die Hauptstützpunkte haben ein größeres Feld (ALLIANCE_HQ_FIELD_SIZE). */
export const ALLIANCE_TERRITORY_FIELD_SIZE = ALLIANCE_TOTEM_FIELD_SIZE;
export const ALLIANCE_TERRITORY_HALF = (ALLIANCE_TOTEM_FIELD_SIZE - 1) / 2;
export const ALLIANCE_STRUCTURE_MIN_SPACING = 3; // Mindestabstand zwischen zwei Bauwerken
export const ALLIANCE_WAREHOUSE_BASE_CAPACITY = 10000;
export const ALLIANCE_WAREHOUSE_CAPACITY_PER_LEVEL = 3500;
export const ALLIANCE_TOTEMS_PER_SKILL_LEVEL = 3;

export const ALLIANCE_HQ_BUILD_COST: Record<ResourceKey, number> = {
  meat: 200,
  wood: 400,
  stone: 400,
  fur: 120,
};

export const ALLIANCE_HQ2_BUILD_COST: Record<ResourceKey, number> = {
  meat: ALLIANCE_HQ_BUILD_COST.meat * 3,
  wood: ALLIANCE_HQ_BUILD_COST.wood * 3,
  stone: ALLIANCE_HQ_BUILD_COST.stone * 3,
  fur: ALLIANCE_HQ_BUILD_COST.fur * 3,
};

export const ALLIANCE_TOTEM_BUILD_COST: Record<ResourceKey, number> = {
  meat: 80,
  wood: 160,
  stone: 140,
  fur: 40,
};

/**
 * Umrechnung von Ressourcen aus dem gemeinsamen Allianz-Lager in Skill-XP.
 * Ermöglicht es der Allianz, teure Skills gemeinsam deutlich schneller freizuschalten.
 */
export const ALLIANCE_WAREHOUSE_XP_PER_UNIT: Record<ResourceKey, number> = {
  meat: 1.2,
  wood: 1.2,
  stone: 1.5,
  fur: 2.2,
};

export const ALLIANCE_RESOURCE_LABELS: Record<ResourceKey, string> = {
  meat: 'Fleisch',
  wood: 'Holz',
  stone: 'Stein',
  fur: 'Fell',
};

for (const rk of ['meat', 'wood', 'stone', 'fur'] as ResourceKey[]) {
  const fallback = ALLIANCE_RESOURCE_LABELS[rk];
  Object.defineProperty(ALLIANCE_RESOURCE_LABELS, rk, {
    enumerable: true,
    configurable: true,
    get() {
      return getResourceDisplayLabel(rk, fallback);
    },
  });
}

export const ALLIANCE_WAREHOUSE_DONATE_PRESETS: number[] = [50, 200, 500];

export function createEmptyWarehouse(): Record<ResourceKey, number> {
  return { meat: 0, wood: 0, stone: 0, fur: 0 };
}

export function hasWarehouseResources(
  warehouse: Record<ResourceKey, number> | undefined,
  cost: Record<ResourceKey, number>
): boolean {
  if (!warehouse) return false;
  return (
    (warehouse.meat || 0) >= (cost.meat || 0) &&
    (warehouse.wood || 0) >= (cost.wood || 0) &&
    (warehouse.stone || 0) >= (cost.stone || 0) &&
    (warehouse.fur || 0) >= (cost.fur || 0)
  );
}

/** Liegt die Kachel in einem Gebietsfeld der Kantenlänge `size` (ungerade) um (centerX, centerY)? */
export function isTileInsideField(tileX: number, tileY: number, centerX: number, centerY: number, size: number): boolean {
  const half = (size - 1) / 2;
  return Math.abs(tileX - centerX) <= half && Math.abs(tileY - centerY) <= half;
}

/** Wie isTileInsideField für ein Totempfahl-Feld (25×25). Der Name stammt noch aus der Zeit mit 15×15 Feldern. */
export function isTileInside15x15Field(tileX: number, tileY: number, centerX: number, centerY: number): boolean {
  return isTileInsideField(tileX, tileY, centerX, centerY, ALLIANCE_TOTEM_FIELD_SIZE);
}

type Anchor = { tileX: number; tileY: number };

/**
 * Die Allianz, deren Gebiet (Hauptstützpunkt, zweites HQ oder Totem) eine Fläche der Größe `size` berühren würde und zu der der
 * Spieler nicht gehört. Server und Browser benutzen dieselbe Prüfung.
 */
export function foreignTerritory<T extends { hq?: Anchor | null; hq2?: Anchor | null; totems?: Anchor[] }>(
  alliances: Iterable<T>,
  isMember: (alliance: T) => boolean,
  tileX: number,
  tileY: number,
  size: number
): T | null {
  for (const a of alliances) {
    if (isMember(a)) continue;
    const fields: Array<[Anchor, number]> = [
      ...(a.hq ? [[a.hq, allianceFieldHalf('hq')] as [Anchor, number]] : []),
      ...(a.hq2 ? [[a.hq2, allianceFieldHalf('hq2')] as [Anchor, number]] : []),
      ...(a.totems || []).map((t) => [t, allianceFieldHalf('totem')] as [Anchor, number]),
    ];
    for (const [c, reach] of fields) {
      if (tileX <= c.tileX + reach && tileX + size - 1 >= c.tileX - reach && tileY <= c.tileY + reach && tileY + size - 1 >= c.tileY - reach) return a;
    }
  }
  return null;
}

/**
 * Berühren oder überlappen sich zwei Gebietsfelder (Kantenlängen sizeA, sizeB)? Damit schließt ein neuer Totempfahl
 * nahtlos an einen Hauptstützpunkt oder ein Totem an.
 */
export function fieldsConnected(ax: number, ay: number, bx: number, by: number, sizeA: number, sizeB: number): boolean {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by)) <= (sizeA + sizeB) / 2;
}

/** Überlappen sich zwei Gebietsfelder? Reines Berühren zählt nicht. */
export function fieldsOverlap(ax: number, ay: number, sizeA: number, bx: number, by: number, sizeB: number): boolean {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by)) < (sizeA + sizeB) / 2;
}

export interface StructureField {
  tileX: number;
  tileY: number;
  size: number;
}

/** Alle Gebietsfelder einer Allianz (Hauptstützpunkt, zweites HQ, Totempfähle) mit Größe. */
export function structureFields(a: { hq?: Anchor | null; hq2?: Anchor | null; totems?: Anchor[] }): StructureField[] {
  return [
    ...(a.hq ? [{ tileX: a.hq.tileX, tileY: a.hq.tileY, size: ALLIANCE_HQ_FIELD_SIZE }] : []),
    ...(a.hq2 ? [{ tileX: a.hq2.tileX, tileY: a.hq2.tileY, size: ALLIANCE_HQ_FIELD_SIZE }] : []),
    ...(a.totems || []).map((t) => ({ tileX: t.tileX, tileY: t.tileY, size: ALLIANCE_TOTEM_FIELD_SIZE })),
  ];
}

/** Aktive Totems: Sie hängen über eine Kette berührender Felder an Hauptstützpunkt oder zweitem HQ. Alle anderen sind inaktiv (ohne Gebietswirkung). */
export function activeTotems<T extends Anchor>(a: { hq?: Anchor | null; hq2?: Anchor | null; totems?: T[] }): T[] {
  return connectedTotems(structureFields({ hq: a.hq, hq2: a.hq2 }), a.totems ?? []);
}

/** Die Totems, die über eine Kette berührender Felder an einem der Anker hängen. */
export function connectedTotems<T extends Anchor>(anchors: StructureField[], totems: T[]): T[] {
  const reached = new Set<T>();
  const frontier: StructureField[] = [...anchors];
  while (frontier.length) {
    const cur = frontier.pop()!;
    for (const t of totems) {
      if (reached.has(t)) continue;
      if (fieldsConnected(cur.tileX, cur.tileY, t.tileX, t.tileY, cur.size, ALLIANCE_TOTEM_FIELD_SIZE)) {
        reached.add(t);
        frontier.push({ tileX: t.tileX, tileY: t.tileY, size: ALLIANCE_TOTEM_FIELD_SIZE });
      }
    }
  }
  return totems.filter((t) => reached.has(t));
}

/** Wie fieldsConnected für zwei Totem-Felder. */
export function are15x15FieldsConnected(ax: number, ay: number, bx: number, by: number): boolean {
  return fieldsConnected(ax, ay, bx, by, ALLIANCE_TOTEM_FIELD_SIZE, ALLIANCE_TOTEM_FIELD_SIZE);
}

export type AllianceSkillBranch = 'territory' | 'economy' | 'warfare';

export interface AllianceSkillDefinition {
  id: string;
  branch: AllianceSkillBranch;
  tier: 1 | 2 | 3 | 4;
  name: string;
  shortEffect: string;
  description: string;
  maxLevel: number;
  baseXpRequired: number;
  xpStepMultiplier: number;
  prerequisite?: {
    skillId: string;
    minLevel: number;
  };
  perLevelValue: number;
  valueUnit: string;
}

export const ALLIANCE_SKILL_BRANCHES: Array<{
  id: AllianceSkillBranch;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'territory',
    title: 'Gebiet & Bauwerke',
    subtitle: 'Mitglieder-Plätze, Hauptstützpunkt & 25×25 Totempfähle freischalten',
  },
  {
    id: 'economy',
    title: 'Lager & Wirtschaft',
    subtitle: 'Allianz-Lagerhaus, Allianz-Sammelstellen & Wärme-Netzwerk ausbauen',
  },
  {
    id: 'warfare',
    title: 'Krieg & Lazarett',
    subtitle: 'Drillplätze, Feldlazarett & Vulkan-Belagerungsboni im Gebiet',
  },
];

for (const br of ALLIANCE_SKILL_BRANCHES) {
  const fallbackTitle = br.title;
  const fallbackSub = br.subtitle;
  Object.defineProperties(br, {
    title: {
      enumerable: true,
      configurable: true,
      get() {
        const tr = t(`ali.branch.${br.id}.title`);
        return tr && tr !== `ali.branch.${br.id}.title` ? tr : fallbackTitle;
      },
    },
    subtitle: {
      enumerable: true,
      configurable: true,
      get() {
        const tr = t(`ali.branch.${br.id}.sub`);
        return tr && tr !== `ali.branch.${br.id}.sub` ? tr : fallbackSub;
      },
    },
  });
}

export const ALLIANCE_SKILLS: AllianceSkillDefinition[] = [
  // Branch 1: Gebiet & Bauwerke
  {
    id: 'territory_capacity',
    branch: 'territory',
    tier: 1,
    name: 'Stammes-Versammlung',
    shortEffect: '+5 Mitglieder-Plätze / St.',
    description: 'Vergrößert das Versammlungslager, damit genügend Stämme für den Hauptstützpunkt (ab 10 Mitgliedern) beitreten können.',
    maxLevel: 5,
    baseXpRequired: 120,
    xpStepMultiplier: 1.5,
    perLevelValue: 5,
    valueUnit: 'Mitglieder-Plätze',
  },
  {
    id: 'territory_hq',
    branch: 'territory',
    tier: 2,
    name: 'Allianz-Hauptstützpunkt',
    shortEffect: 'Schaltet HQ-Bau auf der Karte frei (ab 10 Mitgliedern)',
    description: 'Erlaubt Anführer (R5) & Vize-Anführer (R4), den Allianz-Hauptstützpunkt auf der Weltkarte zu errichten. Voraussetzung für den Bau: mindestens 10 Allianz-Mitglieder.',
    maxLevel: 1,
    baseXpRequired: 260,
    xpStepMultiplier: 1.5,
    prerequisite: { skillId: 'territory_capacity', minLevel: 1 },
    perLevelValue: 1,
    valueUnit: 'Hauptstützpunkt',
  },
  {
    id: 'territory_totems',
    branch: 'territory',
    tier: 3,
    name: 'Allianz-Totempfähle',
    shortEffect: '+3 Totempfähle (je 25×25 Feld) / St.',
    description: 'Schaltet baubare Allianz-Totempfähle frei, die vom Hauptstützpunkt aus errichtet werden und jeweils ein 25×25 Allianz-Gebietsfeld erzeugen. Umschlossene Allianz-Sammelstellen sammeln automatisch fürs Allianz-Lager.',
    maxLevel: 5,
    baseXpRequired: 320,
    xpStepMultiplier: 1.65,
    prerequisite: { skillId: 'territory_hq', minLevel: 1 },
    perLevelValue: ALLIANCE_TOTEMS_PER_SKILL_LEVEL,
    valueUnit: 'Totempfähle (25×25)',
  },
  {
    id: 'territory_deadland',
    branch: 'territory',
    tier: 3,
    name: 'Totes Land',
    shortEffect: 'Allianzgebäude im 2. Gebiet (St. 1) und Kampfbereich (St. 2)',
    description: 'Erforscht, wie sich auf der verbrannten Erde der inneren Gebiete bauen lässt. Stufe 1 erlaubt Hauptstützpunkt und Totempfähle im zweiten Gebiet, Stufe 2 auch im Kampfbereich. Im Vulkan-Bereich bleibt es verboten.',
    maxLevel: 2,
    baseXpRequired: 600,
    xpStepMultiplier: 2,
    prerequisite: { skillId: 'territory_hq', minLevel: 1 },
    perLevelValue: 1,
    valueUnit: 'Gebietsstufe',
  },
  {
    id: 'territory_ancestors',
    branch: 'territory',
    tier: 4,
    name: 'Ahnen-Totems',
    shortEffect: '+2 Totempfähle / St.',
    description: 'Die Ahnen weisen weitere Plätze für Totempfähle. Jede Stufe erlaubt zwei zusätzliche 25×25-Gebietsfelder.',
    maxLevel: 5,
    baseXpRequired: 420,
    xpStepMultiplier: 1.7,
    prerequisite: { skillId: 'territory_totems', minLevel: 5 },
    perLevelValue: 2,
    valueUnit: 'Totempfähle (25×25)',
  },
  {
    id: 'territory_fortress',
    branch: 'territory',
    tier: 4,
    name: 'Basalt-Zitadelle',
    shortEffect: '+15 % Gebiets-Verteidigung / St.',
    description: 'Verstärkt den Hauptstützpunkt und alle Totempfahl-Zonen mit einem Basaltwall für alle verbündeten Garnisonen.',
    maxLevel: 3,
    baseXpRequired: 480,
    xpStepMultiplier: 1.75,
    prerequisite: { skillId: 'territory_totems', minLevel: 1 },
    perLevelValue: 15,
    valueUnit: '% Verteidigung',
  },

  // Branch 2: Lager & Wirtschaft
  {
    id: 'territory_warehouse',
    branch: 'economy',
    tier: 1,
    name: 'Allianz-Lagerhaus',
    shortEffect: '+20 % Sammelstellen-Ertrag & +3.500 Lager / St.',
    description: 'Erweitert das gemeinsame Allianz-Lager und erhöht die automatische Sammelgeschwindigkeit aller angeschlossenen Allianz-Sammelstellen.',
    maxLevel: 5,
    baseXpRequired: 120,
    xpStepMultiplier: 1.55,
    perLevelValue: 20,
    valueUnit: '% Lager-Sammelrate',
  },
  {
    id: 'territory_quarries',
    branch: 'economy',
    tier: 2,
    name: 'Vulkan-Steinbrüche',
    shortEffect: '+6 % Holz & Stein / St.',
    description: 'Erschließt ergiebige Basalt- und Waldflächen im Allianzgebiet für alle Mitglieder.',
    maxLevel: 5,
    baseXpRequired: 180,
    xpStepMultiplier: 1.55,
    prerequisite: { skillId: 'territory_warehouse', minLevel: 1 },
    perLevelValue: 6,
    valueUnit: '% Holz & Stein',
  },
  {
    id: 'territory_hunting',
    branch: 'economy',
    tier: 3,
    name: 'Fruchtbare Jagdgründe',
    shortEffect: '+8 % Fleisch & Fell / St.',
    description: 'Koordinierte Jagdrouten im Allianzgebiet erhöhen Fleisch- und Fell-Erträge deutlich.',
    maxLevel: 5,
    baseXpRequired: 280,
    xpStepMultiplier: 1.65,
    prerequisite: { skillId: 'territory_quarries', minLevel: 1 },
    perLevelValue: 8,
    valueUnit: '% Fleisch & Fell',
  },
  {
    id: 'territory_beacon',
    branch: 'economy',
    tier: 4,
    name: 'Allianz-Signalfeuer',
    shortEffect: '−10 % Feuerholz-Verbrauch / St.',
    description: 'Schaltet das gemeinsame Glutfeld im Allianzgebiet frei und senkt den Brennholzbedarf im Sturm.',
    maxLevel: 3,
    baseXpRequired: 440,
    xpStepMultiplier: 1.75,
    prerequisite: { skillId: 'territory_hunting', minLevel: 2 },
    perLevelValue: 10,
    valueUnit: '% weniger Feuerholz',
  },

  // Branch 3: Krieg & Lazarett
  {
    id: 'territory_barracks',
    branch: 'warfare',
    tier: 1,
    name: 'Gemeinsamer Drillplatz',
    shortEffect: '+6 % Ausbildung & +4 % Kraft / St.',
    description: 'Spezialisierte Übungsplätze im Allianzgebiet beschleunigen die Truppenausbildung aller Mitglieder.',
    maxLevel: 5,
    baseXpRequired: 130,
    xpStepMultiplier: 1.55,
    perLevelValue: 6,
    valueUnit: '% Ausbildungsbonus',
  },
  {
    id: 'territory_infirmary',
    branch: 'warfare',
    tier: 2,
    name: 'Allianz-Feldlazarett',
    shortEffect: '+10 % Heiltempo & Kapazität / St.',
    description: 'Schaltet gemeinsame Kräuterlager im Allianzgebiet frei für schnellere Genesung nach Gefechten.',
    maxLevel: 5,
    baseXpRequired: 240,
    xpStepMultiplier: 1.65,
    prerequisite: { skillId: 'territory_barracks', minLevel: 1 },
    perLevelValue: 10,
    valueUnit: '% Lazarett-Bonus',
  },
  {
    id: 'territory_volcano',
    branch: 'warfare',
    tier: 3,
    name: 'Caldera-Kriegsrat',
    shortEffect: '+10 % Vulkan-Kampfkraft / St.',
    description: 'Schaltet gemeinsame Belagerungsstrategien für den 4-Wochen-Kampf um die Vulkan-Zitadelle frei.',
    maxLevel: 3,
    baseXpRequired: 460,
    xpStepMultiplier: 1.8,
    prerequisite: { skillId: 'territory_infirmary', minLevel: 2 },
    perLevelValue: 10,
    valueUnit: '% Vulkan-Kraft',
  },
];

/** Ohne geerbte Namen: Sonst würde eine Kennung wie "constructor" aus einer Anfrage auch hier etwas finden. */
export const ALLIANCE_SKILL_MAP: Record<string, AllianceSkillDefinition> = Object.assign(
  Object.create(null),
  Object.fromEntries(ALLIANCE_SKILLS.map((s) => [s.id, s]))
);

for (const sk of ALLIANCE_SKILLS) {
  const fallbackName = sk.name;
  const fallbackShort = sk.shortEffect;
  const fallbackDesc = sk.description;
  const fallbackUnit = sk.valueUnit;
  Object.defineProperties(sk, {
    name: {
      enumerable: true,
      configurable: true,
      get() {
        const tr = t(`ali.skill.${sk.id}.name`);
        return tr && tr !== `ali.skill.${sk.id}.name` ? tr : fallbackName;
      },
    },
    shortEffect: {
      enumerable: true,
      configurable: true,
      get() {
        const tr = t(`ali.skill.${sk.id}.short`);
        return tr && tr !== `ali.skill.${sk.id}.short` ? tr : fallbackShort;
      },
    },
    description: {
      enumerable: true,
      configurable: true,
      get() {
        const tr = t(`ali.skill.${sk.id}.desc`);
        return tr && tr !== `ali.skill.${sk.id}.desc` ? tr : fallbackDesc;
      },
    },
    valueUnit: {
      enumerable: true,
      configurable: true,
      get() {
        const tr = t(`ali.skill.${sk.id}.unit`);
        return tr && tr !== `ali.skill.${sk.id}.unit` ? tr : fallbackUnit;
      },
    },
  });
}

export const ALLIANCE_BASE_MEMBER_LIMIT = 20;
export const ALLIANCE_BASE_TERRITORY_RADIUS = 15;

/**
 * Allianzforschung ist eine Langzeitaufgabe: Alle XP-Kosten werden mit diesem Faktor multipliziert
 * (ganzer Baum rund 2 Mio. XP statt 40.000).
 */
export const ALLIANCE_XP_COST_FACTOR = 50;

export function getSkillXpRequiredForNextLevel(skillId: string, currentLevel: number): number {
  const def = ALLIANCE_SKILL_MAP[skillId];
  if (!def) return 999999;
  if (currentLevel >= def.maxLevel) return 0;
  return (
    Math.round(def.baseXpRequired * Math.pow(def.xpStepMultiplier, Math.max(0, currentLevel))) *
    ALLIANCE_XP_COST_FACTOR
  );
}

export function isSkillPrerequisiteMet(
  skillId: string,
  skills: Record<string, { level: number; xp: number }>
): { met: boolean; requiredSkillName?: string; requiredLevel?: number; currentLevel?: number } {
  const def = ALLIANCE_SKILL_MAP[skillId];
  if (!def) return { met: false };
  if (!def.prerequisite) return { met: true };
  const preDef = ALLIANCE_SKILL_MAP[def.prerequisite.skillId];
  const cur = skills[def.prerequisite.skillId]?.level || 0;
  return {
    met: cur >= def.prerequisite.minLevel,
    requiredSkillName: preDef?.name || def.prerequisite.skillId,
    requiredLevel: def.prerequisite.minLevel,
    currentLevel: cur,
  };
}

export interface AllianceContributionPack {
  resource: ResourceKey;
  label: string;
  amount: number;
  xpGain: number;
}

export const ALLIANCE_CONTRIBUTION_PACKS: AllianceContributionPack[] = [
  { resource: 'meat', label: 'Fleisch', amount: 40, xpGain: 30 },
  { resource: 'wood', label: 'Holz', amount: 40, xpGain: 30 },
  { resource: 'stone', label: 'Stein', amount: 30, xpGain: 35 },
  { resource: 'fur', label: 'Fell', amount: 20, xpGain: 45 },
];

for (const pack of ALLIANCE_CONTRIBUTION_PACKS) {
  const fallbackLabel = pack.label;
  Object.defineProperty(pack, 'label', {
    enumerable: true,
    configurable: true,
    get() {
      return getResourceDisplayLabel(pack.resource, fallbackLabel);
    },
  });
}

export interface AllianceTerritoryStats {
  territoryRadius: number;
  memberLimit: number;
  totalSkillLevels: number;
  hqUnlocked: boolean;
  totemUnlocked: boolean;
  /** Forschung „Totes Land“: 0 = nur Startgebiet, 1 = auch 2. Gebiet, 2 = auch Kampfbereich. */
  deadLandLevel: number;
  maxTotems: number;
  warehouseCapacity: number;
  allianceNodeYieldBonusPct: number;
  defenseBonusPct: number;
  woodStoneBonusPct: number;
  meatFurBonusPct: number;
  firewoodSavePct: number;
  trainingBonusPct: number;
  healingBonusPct: number;
  volcanoPowerBonusPct: number;
}

export function computeAllianceTerritoryStats(
  skills: Record<string, { level: number; xp: number }> | undefined
): AllianceTerritoryStats {
  const lvl = (id: string) => Math.max(0, Math.floor(Number(skills?.[id]?.level || 0)));
  const totalSkillLevels = ALLIANCE_SKILLS.reduce((sum, s) => sum + lvl(s.id), 0);
  const hqLevel = lvl('territory_hq');
  const totemLevel = lvl('territory_totems');
  const warehouseLevel = lvl('territory_warehouse');
  const legacyOutpost = lvl('territory_outpost');

  return {
    territoryRadius:
      ALLIANCE_BASE_TERRITORY_RADIUS +
      hqLevel * 15 +
      totemLevel * 15 +
      legacyOutpost * 10,
    memberLimit: ALLIANCE_BASE_MEMBER_LIMIT + lvl('territory_capacity') * 5,
    totalSkillLevels,
    hqUnlocked: hqLevel >= 1,
    totemUnlocked: totemLevel >= 1,
    deadLandLevel: Math.min(2, lvl('territory_deadland')),
    maxTotems: totemLevel * ALLIANCE_TOTEMS_PER_SKILL_LEVEL + lvl('territory_ancestors') * 2,
    warehouseCapacity:
      ALLIANCE_WAREHOUSE_BASE_CAPACITY + warehouseLevel * ALLIANCE_WAREHOUSE_CAPACITY_PER_LEVEL,
    allianceNodeYieldBonusPct: warehouseLevel * 20,
    defenseBonusPct: lvl('territory_fortress') * 15,
    woodStoneBonusPct: lvl('territory_quarries') * 6,
    meatFurBonusPct: lvl('territory_hunting') * 8,
    firewoodSavePct: lvl('territory_beacon') * 10,
    trainingBonusPct: lvl('territory_barracks') * 6,
    healingBonusPct: lvl('territory_infirmary') * 10,
    volcanoPowerBonusPct: lvl('territory_volcano') * 10,
  };
}

export const ALLIANCE_EMBLEM_COLORS: Array<{ id: string; label: string; hex: string }> = [
  { id: 'ember', label: 'Glut-Orange', hex: '#ea580c' },
  { id: 'crimson', label: 'Vulkan-Rot', hex: '#dc2626' },
  { id: 'amber', label: 'Bernstein', hex: '#d97706' },
  { id: 'jade', label: 'Urwald-Grün', hex: '#16a34a' },
  { id: 'slate', label: 'Obsidian-Blau', hex: '#2563eb' },
];

for (const col of ALLIANCE_EMBLEM_COLORS) {
  const fallbackLabel = col.label;
  Object.defineProperty(col, 'label', {
    enumerable: true,
    configurable: true,
    get() {
      const tr = t(`ali.color.${col.id}`);
      return tr && tr !== `ali.color.${col.id}` ? tr : fallbackLabel;
    },
  });
}

/** Wappen-Symbole der Allianzen (selbst gezeichnete Linien-Symbole im 24er Raster). */
export const ALLIANCE_EMBLEM_SYMBOLS: Array<{ id: string; path: string }> = [
  { id: 'flame', path: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 2-2 2-5 1-8z' },
  { id: 'volcano', path: 'M3 21l6-11h6l6 11zM9 10l2 3 1-2 2 3 1-4M10 3v3M14 4l-1 3' },
  { id: 'claw', path: 'M5 3c3 5 4 11 3 18M11 3c3 5 4 11 3 18M17 3c3 5 3 10 1 16' },
  { id: 'fang', path: 'M4 5c5 2 11 2 16 0-1 4-3 5-5 5l-1 10-2-9-2 9-1-10c-2 0-4-1-5-5z' },
  { id: 'skull', path: 'M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14zM9 11h.01M15 11h.01M11 20v-2M13 20v-2' },
  { id: 'spear', path: 'M4 20L15 9M14 4h6v6l-5-1zM6 15l3 3' },
  { id: 'shield', path: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 7v10M8 11h8' },
  { id: 'footprint', path: 'M12 21c-3 0-4-2-4-4l2-4h4l2 4c0 2-1 4-4 4zM10 13L5 5M12 13V3M14 13l5-8' },
  { id: 'mountain', path: 'M2 20l7-13 4 7 3-4 6 10zM18 5a2 2 0 1 0 .01 0' },
  { id: 'crown', path: 'M4 18L3 7l5 4 4-7 4 7 5-4-1 11zM4 21h16' },
];

export const DEFAULT_EMBLEM_SYMBOL = 'flame';

export function sanitizeEmblemSymbol(raw: unknown): string {
  return ALLIANCE_EMBLEM_SYMBOLS.some((sym) => sym.id === raw) ? (raw as string) : DEFAULT_EMBLEM_SYMBOL;
}

export const emblemPath = (symbol: unknown): string =>
  ALLIANCE_EMBLEM_SYMBOLS.find((sym) => sym.id === sanitizeEmblemSymbol(symbol))!.path;

/** Für die HTML-Zeichenketten der Weltkarte; die Farbe kommt von `currentColor`. */
export const emblemSvgMarkup = (symbol: unknown, size = 14): string =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${emblemPath(symbol)}"/></svg>`;
