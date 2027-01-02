/**
 * Allianz-Rally-Engine (geteilt zwischen Client, Firestore-Transaktionen und Server-Fallback).
 * Enthält strikte Datenstrukturen, Truppentyp-Mapping, Weltkarten-Bossziele und
 * die deterministische Kampf-, Verlust- und Beuteaufteilungsformel.
 */

import { isLateJoiner, participantReturnAt } from './rallyJoin.ts';
import { DINO_SPECIES, getDinoCombatPower } from './dinoRules.ts';
import { rallyCombatPower } from './rallyHeroes.ts';
import type { ResourceKey, TroopKey } from './apiTypes';
import { getTroopDisplayMeta } from './i18n';

export const DEFAULT_ACTIVE_SERVER_ID = 'caldera_s1';
export const DEFAULT_RALLY_MAX_CAPACITY = 150000;
export const DEFAULT_RALLY_MARCH_MS = 60000;
export const DEFAULT_RALLY_RETURN_MS = 60000;

export type RallyStatus = 'gathering' | 'marching' | 'evaluating' | 'resolved';
export type RallyTroopKey = 'slinger' | 'rider' | 'clubber';
export type RallyTargetType = 'dino_boss' | 'titan' | 'nest' | 'volcano' | 'dodo';

export interface RallyTroopsDTO {
  slinger: number; // Steinschleuderer (Fernkampf / Ranged)
  rider: number;   // Dinoreiter (Tank)
  clubber: number; // Keulenschwinger (Nahkampf / Melee)
}

export interface RallyTargetDTO {
  targetId: string;
  targetName: string;
  type: RallyTargetType;
  icon: string;
  x: number;
  y: number;
  level: number;
  power: number;
  hpMax: number;
  hpCurrent: number;
  rewardResources: Record<ResourceKey, number>;
}

export interface RallyParticipantDTO {
  /** Nur Mitstreiter: Weg zum Starter und das eigene Dorf beim Beitritt. */
  travelMs?: number;
  /** Durch Tempo-Items eingesparte Zeit auf Hin- und Heimweg. */
  outCutMs?: number;
  backCutMs?: number;
  from?: { tileX: number; tileY: number };
  playerId: string;
  /** Mitgeschickte Helden; der erste ist der Startheld. Werte setzt der Server (shared/rallyHeroes.ts). */
  heroIds?: string[];
  heroNames?: string[];
  skillPct?: number;
  leadSkillPct?: number;
  leadHeroPower?: number;
  /** Heldenkraft des Marsches (vom Server) und Rudelführerin-Aura, siehe shared/heroAura.ts. */
  heroBase?: number;
  auraPct?: number;
  leadAuraPct?: number;
  /** VIP-Bonus des Spielers, steckt schon in `power`. */
  vipPct?: number;
  /** Mitziehender Begleiter aus dem Stall, vom Server geprüft. Steckt schon in `power` und `lossFactor`. */
  companion?: import('./companionRules.ts').CompanionMarchDTO;
  /** Vom Server gesetzt: die Soldaten bleiben im Dorf-Bestand und sind bis zur Abholung gebunden. */
  reserved?: boolean;
  /** Vom Server gesetzt: Anteil der Verluste nach der Forschung „Schildwall“ (0.7 = 30 % weniger). */
  lossFactor?: number;
  name: string;
  troops: RallyTroopsDTO;
  totalTroops: number;
  power: number;
  joinedAt: number;
  claimed: boolean;
  /** Vom Server gesetzt: über den Autobeitritt dazugekommen. */
  auto?: boolean;
  /** Vom Server gesetzt: aus der Rallye entfernt, der Trupp kehrt ab diesem Zeitpunkt um. */
  kickedAt?: number;
}

export interface RallyParticipantOutcomeDTO {
  /** Soldaten waren während der Rallye nicht vom Bestand abgezogen. */
  troopsStayed?: boolean;
  /** Verluste und Beute hat der Server gebucht; sie kommen mit dem nächsten Abgleich. */
  serverBooked?: boolean;
  /** Zu spät gekommen: kein Kampf. */
  missed?: boolean;
  /** Rallye storniert: kein Kampf. */
  cancelled?: boolean;
  /** Zu spät beim Starter: nicht dabei gewesen. */
  late?: boolean;
  /** Der Server hat den Bericht schon ins Postfach gelegt. */
  reported?: boolean;
  surviving: RallyTroopsDTO;
  wounded: RallyTroopsDTO;
  dead: RallyTroopsDTO;
  loot: Record<ResourceKey, number>;
  /** Beute für den Rucksack (Vulkan-Zitadelle). */
  items?: Record<string, number>;
}

/** Meldung nach der Rückkehr: Beute nur nennen, wenn es welche gab. `stayed`: gewonnen und als Besatzung eingezogen, zurück ist dann niemand. */
export function rallyReturnMessage(loot: Partial<Record<ResourceKey, number>> | undefined, targetName: string, stayed = false): string {
  const hasLoot = Object.values(loot ?? {}).some((n) => Number(n) > 0);
  if (stayed) return `Deine Truppen haben „${targetName}“ besetzt.`;
  return hasLoot ? `Truppen & Beute aus „${targetName}“ sind eingebucht.` : `Deine Truppen aus „${targetName}“ sind zurück.`;
}

export interface RallyBattleResultDTO {
  victory: boolean;
  /** Boss war bei der Ankunft schon weg: kein Kampf. */
  missed?: boolean;
  /** Nur der Starter nach der Sammelzeit: storniert. */
  cancelled?: boolean;
  /** Das Ziel gehörte schon der eigenen Seite: kein Kampf, die Trupps füllen die Besatzung auf. */
  reinforced?: boolean;
  totalRallyPower: number;
  targetPower: number;
  lossRate: number;
  battleTimestamp: number;
  returnEndsAt: number;
  /** Vulkan, Nest, Dino-Höhle: Begleiter beider Seiten. Bei Bossen stehen sie nur bei den Teilnehmern. */
  companions?: import('./companionReport.ts').FightCompanion[];
  participantOutcomes: Record<string, RallyParticipantOutcomeDTO>;
  /** Nur Dodo-Jagd: Schaden und Helden je Teilnehmer. */
  ranking?: import('./rallyRanking.ts').DamageRank[];
}

export interface RallyDTO {
  /** Dorf des Starters beim Start: dorthin laufen die Mitstreiter. */
  gatherTile?: { tileX: number; tileY: number };
  /** Boss-Rallye: Erscheinung des Bosses beim Start (server). */
  bossSpawn?: number;
  /** Vulkan-Rally ausgewertet: Verluste, Beute und Besatzung hat der Server schon gebucht. */
  volcanoBooked?: boolean;
  /** Allianz-EP für den Sieg sind schon gebucht (nur Server). */
  epBooked?: boolean;
  rallyId: string;
  serverId: string;
  allianceId: string;
  leaderId: string;
  leaderName: string;
  target: RallyTargetDTO;
  status: RallyStatus;
  createdAt: number;
  gatherEndsAt: number;
  marchDurationMs: number;
  returnDurationMs: number;
  /** Rallye-Tempo auf dem Hinweg / auf dem Heimweg schon eingesetzt. */
  boosted?: { out?: true; back?: true };
  maxTroopCapacity: number;
  currentTroopCount: number;
  participants: RallyParticipantDTO[];
  battleResult: RallyBattleResultDTO | null;
}

export const RALLY_TROOP_META: Record<
  RallyTroopKey,
  {
    key: RallyTroopKey;
    runtimeKey: TroopKey;
    label: string;
    role: string;
    basePower: number;
    accent: string;
  }
> = {
  slinger: {
    key: 'slinger',
    runtimeKey: 'slinger',
    label: 'Steinschleuderer',
    role: 'Fernkampf',
    basePower: 10,
    accent: '#38bdf8',
  },
  rider: {
    key: 'rider',
    runtimeKey: 'dinorider',
    label: 'Dinoreiter',
    role: 'Tank',
    basePower: 22,
    accent: '#f59e0b',
  },
  clubber: {
    key: 'clubber',
    runtimeKey: 'clubman',
    label: 'Keulenschwinger',
    role: 'Nahkampf',
    basePower: 12,
    accent: '#f97316',
  },
};

export const RALLY_TROOP_KEYS: RallyTroopKey[] = ['slinger', 'rider', 'clubber'];

for (const rKey of RALLY_TROOP_KEYS) {
  const entry = RALLY_TROOP_META[rKey];
  const baseLabel = entry.label;
  const baseRole = entry.role;
  Object.defineProperties(entry, {
    label: {
      enumerable: true,
      configurable: true,
      get() {
        return getTroopDisplayMeta(entry.runtimeKey, { name: baseLabel }).name || baseLabel;
      },
    },
    role: {
      enumerable: true,
      configurable: true,
      get() {
        return getTroopDisplayMeta(entry.runtimeKey, { role: baseRole }).role || baseRole;
      },
    },
  });
}

export const RALLY_GATHER_PRESETS: Array<{ label: string; durationMs: number; hint: string }> = [
  { label: '1 Min', durationMs: 60 * 1000, hint: 'Schnellangriff' },
  { label: '3 Min', durationMs: 3 * 60 * 1000, hint: 'Standard-Rally' },
  { label: '5 Min', durationMs: 5 * 60 * 1000, hint: 'Großangriff' },
];

/** Stärke eines Bosses: die eines normalen Dinos seiner Art (`icon`) auf seiner Stufe, dieselbe Formel wie auf der Karte. */
function bossType(boss: Omit<RallyTargetDTO, 'power' | 'hpMax' | 'hpCurrent'>): RallyTargetDTO {
  const power = getDinoCombatPower(DINO_SPECIES.find((s) => s.id === boss.icon), boss.level);
  return { ...boss, power, hpMax: power * 5, hpCurrent: power * 5 };
}

/**
 * Boss-Dinos und Urzeit-Titanen der Weltkarte (nur per Allianz-Rallye).
 * HIER ANPASSEN: `level` macht einen Boss leichter oder schwerer, `rewardResources` ist die Beute für alle zusammen.
 * Wann und wie viele Bosse erscheinen, steht in bossRules.ts.
 */
export const WORLD_RALLY_TARGETS: RallyTargetDTO[] = [
  bossType({
    targetId: 'boss_alpha_raptor',
    targetName: 'Alpha-Raptor-Rudel',
    type: 'dino_boss',
    icon: 'velociraptor',
    x: 412,
    y: 785,
    level: 10,
    rewardResources: { meat: 21_500, wood: 18_500, stone: 13_500, fur: 6_500 },
  }),
  bossType({
    targetId: 'boss_obsidian_stego',
    targetName: 'Obsidian-Stegosaurus',
    type: 'dino_boss',
    icon: 'stegosaurus',
    x: 648,
    y: 842,
    level: 17,
    rewardResources: { meat: 80_000, wood: 70_000, stone: 50_000, fur: 25_000 },
  }),
  bossType({
    targetId: 'boss_magma_ankylo',
    targetName: 'Magma-Ankylosaurus',
    type: 'dino_boss',
    icon: 'ankylosaurus',
    x: 915,
    y: 342,
    level: 23,
    rewardResources: { meat: 142_000, wood: 124_500, stone: 89_000, fur: 44_500 },
  }),
  bossType({
    targetId: 'titan_spino_caldera',
    targetName: 'Caldera-Spinosaurus',
    type: 'titan',
    icon: 'spinosaurus',
    x: 736,
    y: 238,
    level: 29,
    rewardResources: { meat: 249_000, wood: 218_000, stone: 155_500, fur: 77_500 },
  }),
  bossType({
    targetId: 'titan_ash_rex',
    targetName: 'Urzeit-Titan Tyrannosaurus',
    type: 'titan',
    icon: 'tyrannosaurus',
    x: 600,
    y: 372,
    level: 36,
    rewardResources: { meat: 533_500, wood: 466_500, stone: 333_000, fur: 167_000 },
  }),
];

export function emptyRallyTroops(): RallyTroopsDTO {
  return { slinger: 0, rider: 0, clubber: 0 };
}

export function sanitizeRallyTroops(raw: Partial<RallyTroopsDTO> | null | undefined): RallyTroopsDTO {
  return {
    slinger: Math.max(0, Math.floor(Number(raw?.slinger || 0))),
    rider: Math.max(0, Math.floor(Number(raw?.rider || 0))),
    clubber: Math.max(0, Math.floor(Number(raw?.clubber || 0))),
  };
}

export function sumRallyTroops(troops: RallyTroopsDTO): number {
  return (
    Math.max(0, Math.floor(troops.slinger || 0)) +
    Math.max(0, Math.floor(troops.rider || 0)) +
    Math.max(0, Math.floor(troops.clubber || 0))
  );
}

/**
 * Konvertiert Rally-Truppenkeys ({ slinger, rider, clubber }) in Runtime-Keys ({ slinger, clubman, dinorider }).
 */
export function rallyTroopsToRuntime(troops: RallyTroopsDTO): Record<TroopKey, number> {
  const clean = sanitizeRallyTroops(troops);
  return {
    slinger: clean.slinger,
    clubman: clean.clubber,
    dinorider: clean.rider,
  };
}

/**
 * Konvertiert Runtime-Truppenkeys ({ slinger, clubman, dinorider }) in Rally-Keys ({ slinger, rider, clubber }).
 */
export function runtimeTroopsToRally(troops: Partial<Record<TroopKey, number>> | null | undefined): RallyTroopsDTO {
  return {
    slinger: Math.max(0, Math.floor(Number(troops?.slinger || 0))),
    rider: Math.max(0, Math.floor(Number(troops?.dinorider || 0))),
    clubber: Math.max(0, Math.floor(Number(troops?.clubman || 0))),
  };
}

export type RallyMatchupRating = 'counter' | 'synergy' | 'standard';

export interface RallyTroopMatchupEntry {
  key: RallyTroopKey;
  label: string;
  role: string;
  accent: string;
  selectedCount: number;
  unitBasePower: number;
  targetTypeBonusPct: number;
  counterBonusPct: number;
  synergyBonusPct: number;
  vipBonusPct: number;
  totalBonusPct: number;
  effectiveUnitPower: number;
  selectedBasePower: number;
  selectedBonusPower: number;
  selectedTotalPower: number;
  shareOfSelectedPowerPct: number;
  rating: RallyMatchupRating;
  ratingLabel: string;
  tacticalNote: string;
}

export interface RallyTargetMatchupSummary {
  targetTypeLabel: string;
  targetCategoryDesc: string;
  primaryCounterRole: string;
  recommendedTroopKey: RallyTroopKey;
  combinedArmsActive: boolean;
  combinedArmsBonusPct: number;
  totalSelectedBasePower: number;
  totalSelectedBonusPower: number;
  totalSelectedEffectivePower: number;
  effectiveBonusPct: number;
  entries: Record<RallyTroopKey, RallyTroopMatchupEntry>;
}

const RALLY_TARGET_TYPE_META: Record<
  RallyTargetType,
  {
    label: string;
    desc: string;
    bonuses: Record<RallyTroopKey, { pct: number; note: string }>;
  }
> = {
  dodo: { label: 'Dodo', desc: '', bonuses: { slinger: { pct: 0, note: '' }, rider: { pct: 0, note: '' }, clubber: { pct: 0, note: '' } } },
  volcano: { label: 'Vulkan', desc: 'Kampf um die Vulkan-Zitadelle', bonuses: { slinger: { pct: 0, note: '' }, rider: { pct: 0, note: '' }, clubber: { pct: 0, note: '' } } },
  dino_boss: {
    label: 'Dino-Boss (Einzelkoloss)',
    desc: 'Schwer gepanzerter Raub- oder Plattensaurier. Fernkämpfer treffen Schwachstellen, Tanks binden den Ansturm.',
    bonuses: {
      slinger: { pct: 12, note: 'Trifft Gelenke & Panzerlücken aus sicherer Distanz' },
      rider: { pct: 10, note: 'Blockt Prankenhiebe & schützt die Schützenlinie' },
      clubber: { pct: 6, note: 'Stürmt verwundete Flanken im Nahkampf' },
    },
  },
  titan: {
    label: 'Urzeit-Titan (Endgame-Apex)',
    desc: 'Kolossale Caldera-Bestie mit Flächenangriffen. Erfordert massive Tank-Frontlinie und kombinierte Waffen.',
    bonuses: {
      slinger: { pct: 10, note: 'Konstanter Distanzbeschuss außerhalb des Kiefer-Radius' },
      rider: { pct: 16, note: 'Unverzichtbarer Schildwall gegen Zermalmungs-Angriffe' },
      clubber: { pct: 8, note: 'Hoher Durchbruchsschaden an den Hinterläufen' },
    },
  },
  nest: {
    label: 'Saurier-Brutnest (Schwarmziel)',
    desc: 'Verzweigtes Gelege voller flinker Rudeljäger. Nahkämpfer räumen Engpässe, Fernkämpfer geben Deckung.',
    bonuses: {
      slinger: { pct: 8, note: 'Unterdrückt ausbrechende Jungtiere am Nestrand' },
      rider: { pct: 6, note: 'Sichert den Rückzugsweg des Trupps' },
      clubber: { pct: 15, note: 'Dominiert im engen Nest-Nahkampf gegen Schwärme' },
    },
  },
};

const SPECIES_COUNTER_MAP: Record<
  string,
  {
    counterTroop: RallyTroopKey;
    counterRole: string;
    counterBonusPct: number;
    counterReason: string;
  }
> = {
  compsognathus: {
    counterTroop: 'clubber',
    counterRole: 'Nahkampf',
    counterBonusPct: 10,
    counterReason: 'Keulenschwinger zerschlagen flinke Rudelschwärme (+10% Konter)',
  },
  velociraptor: {
    counterTroop: 'rider',
    counterRole: 'Tank',
    counterBonusPct: 12,
    counterReason: 'Dinoreiter brechen den tödlichen Flanken-Ansturm der Raptoren (+12% Konter)',
  },
  dilophosaurus: {
    counterTroop: 'slinger',
    counterRole: 'Fernkampf',
    counterBonusPct: 12,
    counterReason: 'Steinschleuderer schalten Giftspucker außerhalb der Säurereichweite aus (+12% Konter)',
  },
  stegosaurus: {
    counterTroop: 'slinger',
    counterRole: 'Fernkampf',
    counterBonusPct: 14,
    counterReason: 'Steinschleuderer umgehen den Stachelschwanz und treffen Rückenplatten-Lücken (+14% Konter)',
  },
  triceratops: {
    counterTroop: 'clubber',
    counterRole: 'Nahkampf',
    counterBonusPct: 14,
    counterReason: 'Keulenschwinger umgehen den frontalen Nackenschild über die Flanke (+14% Konter)',
  },
  ankylosaurus: {
    counterTroop: 'slinger',
    counterRole: 'Fernkampf',
    counterBonusPct: 15,
    counterReason: 'Steinschleuderer durchschlagen Magma-Gelenke statt am Panzer abzuprallen (+15% Konter)',
  },
  spinosaurus: {
    counterTroop: 'rider',
    counterRole: 'Tank',
    counterBonusPct: 16,
    counterReason: 'Dinoreiter widerstehen dem Hitzewellen-Brüllen und Doppelbiss (+16% Konter)',
  },
  tyrannosaurus: {
    counterTroop: 'rider',
    counterRole: 'Tank',
    counterBonusPct: 18,
    counterReason: 'Dinoreiter halten den zermalmenden Kieferbiss des Alpha-Tyrannosaurus auf (+18% Konter)',
  },
};

/**
 * Berechnet detaillierte Kampfboni und Effektivitäts-Vergleiche jedes Truppentyps
 * gegen den spezifischen Typ und die Spezies des anvisierten Weltkarten-Ziels.
 */
export function computeRallyTargetMatchup(
  target: RallyTargetDTO,
  troops: RallyTroopsDTO,
  opts?: {
    unitPower?: Partial<RallyTroopsDTO>;
    bonusPct?: number;
  }
): RallyTargetMatchupSummary {
  const clean = sanitizeRallyTroops(troops);
  const vipBonusPct = Math.max(0, Number(opts?.bonusPct || 0));
  const typeMeta = RALLY_TARGET_TYPE_META[target.type] || RALLY_TARGET_TYPE_META.dino_boss;
  // Am Vulkan zählen Helden und PvP-Fähigkeiten, keine Truppen-Konter
  const speciesInfo = target.type === 'volcano' ? { counterTroop: 'slinger' as const, counterRole: '-', counterBonusPct: 0, counterReason: '' } : SPECIES_COUNTER_MAP[target.icon] || {
    counterTroop: target.type === 'titan' ? 'rider' : target.type === 'nest' ? 'clubber' : 'slinger',
    counterRole: target.type === 'titan' ? 'Tank' : target.type === 'nest' ? 'Nahkampf' : 'Fernkampf',
    counterBonusPct: 12,
    counterReason: 'Spezifischer Klassen-Konter gegen dieses Weltkarten-Ziel (+12% Konter)',
  };

  // Kombinierte-Waffen-Synergie: Wenn alle 3 Truppentypen im Aufgebot vertreten sind (besonders stark gegen Titanen)
  const activeTypesCount = RALLY_TROOP_KEYS.filter((tk) => clean[tk] > 0).length;
  const combinedArmsActive = activeTypesCount === 3;
  const combinedArmsBonusPct = combinedArmsActive && target.type !== 'volcano' ? (target.type === 'titan' ? 8 : 5) : 0;

  let totalSelectedBasePower = 0;
  let totalSelectedEffectivePower = 0;

  const partialEntries: Record<string, Omit<RallyTroopMatchupEntry, 'shareOfSelectedPowerPct'>> = {};

  for (const tk of RALLY_TROOP_KEYS) {
    const meta = RALLY_TROOP_META[tk];
    const selectedCount = clean[tk];
    const unitBasePower = Math.max(1, Number(opts?.unitPower?.[tk] || meta.basePower));
    const typeBonus = typeMeta.bonuses[tk] || { pct: 6, note: 'Solider Kampfeinsatz' };
    const isPrimaryCounter = speciesInfo.counterTroop === tk;
    const counterBonusPct = isPrimaryCounter ? speciesInfo.counterBonusPct : 0;
    const synergyBonusPct = selectedCount > 0 ? combinedArmsBonusPct : 0;
    const totalBonusPct = typeBonus.pct + counterBonusPct + synergyBonusPct + vipBonusPct;

    const effectiveUnitPower = Math.round(unitBasePower * (1 + totalBonusPct / 100) * 10) / 10;
    const selectedBasePower = Math.round(selectedCount * unitBasePower);
    const selectedTotalPower = Math.round(selectedCount * unitBasePower * (1 + totalBonusPct / 100));
    const selectedBonusPower = Math.max(0, selectedTotalPower - selectedBasePower);

    totalSelectedBasePower += selectedBasePower;
    totalSelectedEffectivePower += selectedTotalPower;

    const rating: RallyMatchupRating = isPrimaryCounter
      ? 'counter'
      : typeBonus.pct >= 10
      ? 'synergy'
      : 'standard';

    const ratingLabel =
      rating === 'counter'
        ? 'Optimaler Konter'
        : rating === 'synergy'
        ? 'Stark geeignet'
        : 'Unterstützung';

    partialEntries[tk] = {
      key: tk,
      label: meta.label,
      role: meta.role,
      accent: meta.accent,
      selectedCount,
      unitBasePower,
      targetTypeBonusPct: typeBonus.pct,
      counterBonusPct,
      synergyBonusPct,
      vipBonusPct,
      totalBonusPct,
      effectiveUnitPower,
      selectedBasePower,
      selectedBonusPower,
      selectedTotalPower,
      rating,
      ratingLabel,
      tacticalNote: isPrimaryCounter ? speciesInfo.counterReason : typeBonus.note,
    };
  }

  const entries = {} as Record<RallyTroopKey, RallyTroopMatchupEntry>;
  for (const tk of RALLY_TROOP_KEYS) {
    const e = partialEntries[tk];
    entries[tk] = {
      ...e,
      shareOfSelectedPowerPct:
        totalSelectedEffectivePower > 0
          ? Math.round((e.selectedTotalPower / totalSelectedEffectivePower) * 100)
          : 0,
    };
  }

  const totalSelectedBonusPower = Math.max(0, totalSelectedEffectivePower - totalSelectedBasePower);
  const effectiveBonusPct =
    totalSelectedBasePower > 0
      ? Math.round(((totalSelectedEffectivePower - totalSelectedBasePower) / totalSelectedBasePower) * 100)
      : 0;

  return {
    targetTypeLabel: typeMeta.label,
    targetCategoryDesc: typeMeta.desc,
    primaryCounterRole: speciesInfo.counterRole,
    recommendedTroopKey: speciesInfo.counterTroop,
    combinedArmsActive,
    combinedArmsBonusPct,
    totalSelectedBasePower,
    totalSelectedBonusPower,
    totalSelectedEffectivePower,
    effectiveBonusPct,
    entries,
  };
}

/**
 * Berechnet die gewichtete Kampfkraft einer Truppenauswahl inkl. optionaler Einheitenkraft, VIP- und Ziel-Konter-Boni.
 */
export function computeRallyTroopPower(
  troops: RallyTroopsDTO,
  opts?: {
    unitPower?: Partial<RallyTroopsDTO>;
    bonusPct?: number;
    target?: RallyTargetDTO | null;
  }
): number {
  if (opts?.target) {
    return computeRallyTargetMatchup(opts.target, troops, opts).totalSelectedEffectivePower;
  }
  const clean = sanitizeRallyTroops(troops);
  const pSlinger = Math.max(1, Number(opts?.unitPower?.slinger || RALLY_TROOP_META.slinger.basePower));
  const pRider = Math.max(1, Number(opts?.unitPower?.rider || RALLY_TROOP_META.rider.basePower));
  const pClubber = Math.max(1, Number(opts?.unitPower?.clubber || RALLY_TROOP_META.clubber.basePower));
  const rawPower = clean.slinger * pSlinger + clean.rider * pRider + clean.clubber * pClubber;
  const mult = 1 + Math.max(0, Number(opts?.bonusPct || 0)) / 100;
  return Math.max(0, Math.round(rawPower * mult));
}

/**
 * Bestimmt die visuelle Phase einer Rally rein lokal aus den Zeitstempeln (ohne Firestore-Writes).
 */
export type RallyVisualPhase = 'gathering' | 'marching' | 'evaluating' | 'returning' | 'completed';

export function getRallyVisualPhase(rally: RallyDTO, nowMs = Date.now()): RallyVisualPhase {
  if (rally.status === 'resolved' && rally.battleResult) {
    return nowMs < rally.battleResult.returnEndsAt ? 'returning' : 'completed';
  }
  if (rally.status === 'evaluating') {
    return 'evaluating';
  }
  if (nowMs < rally.gatherEndsAt) {
    return 'gathering';
  }
  if (nowMs < rally.gatherEndsAt + rally.marchDurationMs) {
    return 'marching';
  }
  return 'evaluating';
}

/**
 * Prüft, ob die Rally lokal bereit für die einmalige atomare Kampfauswertung (Phase B) ist.
 */
export function isRallyDueForResolution(rally: RallyDTO, nowMs = Date.now()): boolean {
  if (rally.status !== 'gathering' && rally.status !== 'marching') return false;
  return nowMs >= rallyArrivesAt(rally);
}

/** Ankunft am Ziel: erst sammeln, dann marschieren. */
export const rallyArrivesAt = (rally: Pick<RallyDTO, 'gatherEndsAt' | 'marchDurationMs'>): number => rally.gatherEndsAt + rally.marchDurationMs;

/**
 * Prüft, ob ein Teilnehmer nach Rückkehr (Phase C) noch eine nicht abgeholte Belohnung/Rückkehr hat.
 */
export function canPlayerClaimRally(rally: RallyDTO, playerId: string, nowMs = Date.now()): boolean {
  const participant = rally.participants.find((p) => p.playerId === playerId);
  if (!participant || participant.claimed) return false;
  const returnAt = participantReturnAt(rally, participant);
  if (returnAt === null || nowMs < returnAt) return false;
  // Wer zu spät kam, war nicht dabei und wartet auf kein Ergebnis
  if (isLateJoiner(rally, participant)) return true;
  return rally.status === 'resolved' && Boolean(rally.battleResult?.participantOutcomes[playerId]);
}

/**
 * Deterministische Kampfauswertung für Phase B (wird genau einmal in einer atomaren Transaktion ausgeführt).
 *
 * Formel:
 * - P_rally = Summe aller Teilnehmerstärken (Fallback über Truppengewichte)
 * - r = P_rally / Math.max(target.power, 1)
 * - victory = r >= 1.0
 * - lossRate: Sieg 0.05..0.15, Niederlage 0.35..0.60, strikt geklemmt auf [0.0, 1.0]
 * - Pro Teilnehmer: Gewicht w_i = participant.power / P_rally
 *   - Pro Truppentyp: totalLoss = Math.min(sent, Math.floor(sent * lossRate))
 *   - wounded = Math.floor(totalLoss * 0.70) (Krankenzelt)
 *   - dead = totalLoss - wounded (Friedhof)
 *   - surviving = sent - totalLoss
 *   - Beute bei Sieg: Math.floor(target.rewardResources[res] * w_i)
 */
export function evaluateRallyCombat(
  rally: RallyDTO,
  nowMs = Date.now()
): {
  battleResult: RallyBattleResultDTO;
  updatedTarget: RallyTargetDTO;
} {
  const targetPower = Math.max(1, Math.round(Number(rally.target.power || 1)));

  let totalRallyPower = 0;
  const normalizedPowers = rally.participants.map((p) => {
    const pwr =
      Number(p.power) > 0
        ? Math.round(Number(p.power))
        : computeRallyTroopPower(sanitizeRallyTroops(p.troops));
    totalRallyPower += pwr;
    return pwr;
  });

  // Heldenfähigkeiten stärken die ganze Rally; die Beute teilt sich weiter nach Marschstärke
  const boostedPower = rallyCombatPower(rally.participants.map((p, i) => ({ ...p, power: normalizedPowers[i] })), rally.leaderId, false);
  const ratio = boostedPower / targetPower;
  const victory = ratio >= 1.0;

  // Gesamtverlustrate deterministisch und fair skaliert
  let rawLossRate: number;
  if (victory) {
    // r = 1.0 -> 0.15, r >= 2.0 -> 0.05
    const t = Math.min(1, Math.max(0, ratio - 1.0));
    rawLossRate = 0.15 - t * 0.1;
  } else {
    // r -> 1.0 -> 0.35, r <= 0.25 -> 0.60
    const t = Math.min(1, Math.max(0, (1.0 - ratio) / 0.75));
    rawLossRate = 0.35 + t * 0.25;
  }
  const lossRate = Math.min(1.0, Math.max(0.0, Math.round(rawLossRate * 1000) / 1000));

  const participantOutcomes: Record<string, RallyParticipantOutcomeDTO> = {};
  const rewardBase = rally.target.rewardResources || { meat: 0, wood: 0, stone: 0, fur: 0 };

  rally.participants.forEach((participant, idx) => {
    const sent = sanitizeRallyTroops(participant.troops);
    const pPower = normalizedPowers[idx] || 0;
    const weight = totalRallyPower > 0 ? pPower / totalRallyPower : 0;

    const surviving = emptyRallyTroops();
    const wounded = emptyRallyTroops();
    const dead = emptyRallyTroops();

    for (const tk of RALLY_TROOP_KEYS) {
      const sentCount = sent[tk];
      const totalLoss = Math.min(sentCount, Math.floor(sentCount * lossRate * (participant.lossFactor ?? 1)));
      const woundedCount = Math.floor(totalLoss * 0.7);
      const deadCount = totalLoss - woundedCount;
      const survivingCount = sentCount - totalLoss;

      surviving[tk] = survivingCount;
      wounded[tk] = woundedCount;
      dead[tk] = deadCount;
    }

    const loot: Record<ResourceKey, number> = {
      meat: victory ? Math.max(0, Math.floor((rewardBase.meat || 0) * weight)) : 0,
      wood: victory ? Math.max(0, Math.floor((rewardBase.wood || 0) * weight)) : 0,
      stone: victory ? Math.max(0, Math.floor((rewardBase.stone || 0) * weight)) : 0,
      fur: victory ? Math.max(0, Math.floor((rewardBase.fur || 0) * weight)) : 0,
    };

    participantOutcomes[participant.playerId] = {
      surviving,
      wounded,
      dead,
      loot,
    };
  });

  const returnEndsAt = nowMs + Math.max(5000, Math.round(Number(rally.returnDurationMs || DEFAULT_RALLY_RETURN_MS)));

  const hpMax = Math.max(100, Math.round(Number(rally.target.hpMax || targetPower * 5)));
  const hpCurrent = victory
    ? 0
    : Math.max(1, Math.round(hpMax * Math.max(0.12, 1 - ratio * 0.82)));

  const updatedTarget: RallyTargetDTO = {
    ...rally.target,
    hpMax,
    hpCurrent,
  };

  const battleResult: RallyBattleResultDTO = {
    victory,
    totalRallyPower: boostedPower,
    targetPower,
    lossRate,
    battleTimestamp: nowMs,
    returnEndsAt,
    participantOutcomes,
  };

  return { battleResult, updatedTarget };
}

/**
 * Formatiert eine lokale Restzeit in Millisekunden als MM:SS (oder HH:MM:SS).
 */
export function formatRallyCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
