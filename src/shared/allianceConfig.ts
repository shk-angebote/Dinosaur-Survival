import type { ResourceKey } from './apiTypes';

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
    description: 'Oberste Führung: Ränge 1–5 verwalten, Führung übergeben, Gebiet & Skills freischalten.',
    color: '#fbbf24',
  },
  4: {
    rank: 4,
    code: 'R4',
    name: 'Vize-Anführer',
    shortName: 'Vize-Anführer',
    description: 'Stellvertretung: Ränge 1–3 verwalten, Mitglieder entfernen, Bekanntmachung & Skills ausbauen.',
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
    description: 'Bewährtes Mitglied: Voller Zugriff auf Allianzchat, Spenden und Gebietsboni.',
    color: '#4ade80',
  },
  1: {
    rank: 1,
    code: 'R1',
    name: 'Rekrut',
    shortName: 'Rekrut',
    description: 'Neues Mitglied: Zugriff auf Allianzchat, Ressourcenspenden und Gebietsboni.',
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

export function isValidAllianceRank(val: unknown): val is AllianceRank {
  return val === 1 || val === 2 || val === 3 || val === 4 || val === 5;
}

export function canEditAllianceSettings(rank: AllianceRank): boolean {
  return rank >= 4;
}

export function canUpgradeAllianceSkill(rank: AllianceRank): boolean {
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

export type AllianceSkillBranch = 'territory' | 'economy' | 'warfare';

export interface AllianceSkillDefinition {
  id: string;
  branch: AllianceSkillBranch;
  tier: 1 | 2 | 3;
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
    title: 'Allianzgebiet',
    subtitle: 'Grenzen erweitern, Plätze erhöhen & Schutzwall freischalten',
  },
  {
    id: 'economy',
    title: 'Gebiets-Wirtschaft',
    subtitle: 'Rohstoffausbeute, Jagdgründe & gemeinsames Wärme-Netzwerk',
  },
  {
    id: 'warfare',
    title: 'Krieg & Lazarett',
    subtitle: 'Drillplätze, Feldlazarett & Vulkan-Belagerungsboni im Gebiet',
  },
];

export const ALLIANCE_SKILLS: AllianceSkillDefinition[] = [
  // Branch 1: Allianzgebiet (Territorium)
  {
    id: 'territory_outpost',
    branch: 'territory',
    tier: 1,
    name: 'Allianz-Grenzpfähle',
    shortEffect: '+20 Kacheln Gebiets-Radius / St.',
    description: 'Erweitert den Einflussradius des Allianzgebiets auf der Weltkarte und sichert neue Bau- & Sammelzonen.',
    maxLevel: 5,
    baseXpRequired: 120,
    xpStepMultiplier: 1.55,
    perLevelValue: 20,
    valueUnit: 'Kacheln Radius',
  },
  {
    id: 'territory_capacity',
    branch: 'territory',
    tier: 2,
    name: 'Stammes-Versammlung',
    shortEffect: '+5 Mitglieder-Plätze / St.',
    description: 'Vergrößert das zentrale Versammlungslager im Allianzgebiet für mehr verbündete Stämme.',
    maxLevel: 5,
    baseXpRequired: 200,
    xpStepMultiplier: 1.6,
    prerequisite: { skillId: 'territory_outpost', minLevel: 1 },
    perLevelValue: 5,
    valueUnit: 'Mitglieder-Plätze',
  },
  {
    id: 'territory_fortress',
    branch: 'territory',
    tier: 3,
    name: 'Basalt-Zitadelle',
    shortEffect: '+15 % Gebiets-Verteidigung / St.',
    description: 'Schaltet den verstärkten Basaltwall im Allianzgebiet frei und stärkt alle verbündeten Garnisonen.',
    maxLevel: 3,
    baseXpRequired: 360,
    xpStepMultiplier: 1.75,
    prerequisite: { skillId: 'territory_capacity', minLevel: 2 },
    perLevelValue: 15,
    valueUnit: '% Verteidigung',
  },

  // Branch 2: Gebiets-Wirtschaft
  {
    id: 'territory_quarries',
    branch: 'economy',
    tier: 1,
    name: 'Vulkan-Steinbrüche',
    shortEffect: '+6 % Holz & Stein / St.',
    description: 'Erschließt ergiebige Basalt- und Waldflächen im Allianzgebiet für alle Mitglieder.',
    maxLevel: 5,
    baseXpRequired: 120,
    xpStepMultiplier: 1.55,
    perLevelValue: 6,
    valueUnit: '% Holz & Stein',
  },
  {
    id: 'territory_hunting',
    branch: 'economy',
    tier: 2,
    name: 'Fruchtbare Jagdgründe',
    shortEffect: '+8 % Fleisch & Fell / St.',
    description: 'Koordinierte Jagdrouten im Allianzgebiet erhöhen Fleisch- und Fell-Erträge deutlich.',
    maxLevel: 5,
    baseXpRequired: 200,
    xpStepMultiplier: 1.6,
    prerequisite: { skillId: 'territory_quarries', minLevel: 1 },
    perLevelValue: 8,
    valueUnit: '% Fleisch & Fell',
  },
  {
    id: 'territory_beacon',
    branch: 'economy',
    tier: 3,
    name: 'Allianz-Signalfeuer',
    shortEffect: '−10 % Feuerholz-Verbrauch / St.',
    description: 'Schaltet das gemeinsame Glutfeld im Allianzgebiet frei und senkt den Brennholzbedarf im Sturm.',
    maxLevel: 3,
    baseXpRequired: 360,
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
    baseXpRequired: 220,
    xpStepMultiplier: 1.6,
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
    baseXpRequired: 400,
    xpStepMultiplier: 1.8,
    prerequisite: { skillId: 'territory_infirmary', minLevel: 2 },
    perLevelValue: 10,
    valueUnit: '% Vulkan-Kraft',
  },
];

export const ALLIANCE_SKILL_MAP: Record<string, AllianceSkillDefinition> = Object.fromEntries(
  ALLIANCE_SKILLS.map((s) => [s.id, s])
);

export const ALLIANCE_BASE_MEMBER_LIMIT = 20;
export const ALLIANCE_BASE_TERRITORY_RADIUS = 45;

export function getSkillXpRequiredForNextLevel(skillId: string, currentLevel: number): number {
  const def = ALLIANCE_SKILL_MAP[skillId];
  if (!def) return 999999;
  if (currentLevel >= def.maxLevel) return 0;
  return Math.round(def.baseXpRequired * Math.pow(def.xpStepMultiplier, Math.max(0, currentLevel)));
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

export interface AllianceTerritoryStats {
  territoryRadius: number;
  memberLimit: number;
  totalSkillLevels: number;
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
  return {
    territoryRadius: ALLIANCE_BASE_TERRITORY_RADIUS + lvl('territory_outpost') * 20,
    memberLimit: ALLIANCE_BASE_MEMBER_LIMIT + lvl('territory_capacity') * 5,
    totalSkillLevels,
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
