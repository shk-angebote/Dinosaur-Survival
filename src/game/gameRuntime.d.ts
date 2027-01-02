import type { ShopState } from '../components/OffersShopWidget';
import type { TroopTiersDTO } from '../shared/apiTypes';
import type { HeroStateDTO } from '../shared/heroRules';
export type ResourceKey = 'meat' | 'wood' | 'stone' | 'fur';

export interface ResourceStock {
  meat: number;
  wood: number;
  stone: number;
  fur: number;
}

export interface VisitSettlementTarget {
  uid: string;
  tribeName: string;
  bonfireLevel: number;
  power: number;
  tileX: number;
  tileY: number;
}

export interface WorldPlayerTarget {
  uid: string;
  playerName: string;
  bonfireLevel: number;
  power: number;
  tileX: number;
  tileY: number;
  allianceId: string | null;
  allianceTag: string | null;
  allianceName: string | null;
  allianceColor: string | null;
  isAlly: boolean;
  isSelf: boolean;
  /** Trägt den Obsidianvulkan: Vorteil für alle im Umkreis. */
  aura?: boolean;
}

export interface NeighborTradeRequest {
  target: VisitSettlementTarget;
  offerResource: ResourceKey;
  offerAmount: number;
  requestResource: ResourceKey;
  requestAmount: number;
}

export interface NeighborActionResult {
  ok: boolean;
  message: string;
}

export type TroopKey = 'slinger' | 'clubman' | 'dinorider';

export interface TroopCounts {
  slinger: number;
  clubman: number;
  dinorider: number;
}

export interface VolcanoGarrisonSnapshot {
  active: boolean;
  troops: TroopCounts;
  totalTroops: number;
  heroIds: string[];
  heroNames: string[];
  squadPower: number;
  since: number | null;
}

export interface VolcanoMobilizationSnapshot {
  status: 'marching' | 'ready' | 'idle';
  marchPhase?: 'marching_out' | 'attacking' | 'marching_back' | null;
  assignedTroops: TroopCounts;
  availableTroops: TroopCounts;
  totalTroops: TroopCounts;
  assignedTotal: number;
  availableTotal: number;
  /** So viele könnten mit: alle freien Soldaten, höchstens die Marschgröße der gewählten Helden */
  assignableTotal: number;
  assignedHeroes: number;
  assignedHeroNames: string[];
  maxHeroes: number;
  squadPower: number;
  garrison?: VolcanoGarrisonSnapshot;
  injuredTotal?: number;
}

export interface BarracksSlotSnapshot {
  troopType: TroopKey;
  name: string;
  role: string;
  buildingLevel: number;
  ownedCount: number;
  powerPerUnit: number;
  totalTypePower?: number;
  maxTier?: number;
  maxTierTitle?: string;
  maxTierShortName?: string;
  tierCounts?: Record<number, number>;
  tierPowers?: Record<number, number>;
  lowerTierTotal?: number;
  upgradeFromTier?: number;
  upgradeAvailable?: number;
  upgradeMaxSlider?: number;
  upgradeBatchLimit?: number;
  baseBatch: number;
  maxBatch: number;
  baseDurationSec: number;
  baseCost: Partial<ResourceStock>;
  activeJob: {
    count: number;
    mode?: 'train' | 'upgrade';
    fromTier?: number;
    toTier?: number;
    startedAt: number;
    endsAt: number;
  } | null;
}

export interface TroopTrainingSnapshot {
  activeCount: number;
  totalPower: number;
  slots: Record<TroopKey, BarracksSlotSnapshot>;
}

export interface BatchTrainResult {
  ok: boolean;
  started: Array<{ troopType: TroopKey; name: string; count: number }>;
  message: string;
}

export interface LeftDrawerBuildJobSnapshot {
  buildingId: string;
  buildingName: string;
  targetLevel: number;
  startedAt: number;
  endsAt: number;
}

export interface LeftDrawerResearchJobSnapshot {
  techId: string;
  techName: string;
  startedAt: number;
  endsAt: number;
}

export interface LeftDrawerMarchSlotSnapshot {
  id: string;
  kind: string;
  action?: string;
  targetName: string;
  phase: string;
  startedAt: number;
  phaseEndsAt: number;
  /** Trupp steht an einem Allianz-Bauwerk: Text statt Uhr ("Baut mit", "Besatzung"). */
  standing?: string;
  tileX?: number;
  tileY?: number;
}

export interface LeftDrawerDailyTaskSnapshot {
  id: string;
  title: string;
  subtitle: string;
  current: number;
  target: number;
  completed: boolean;
  readyToClaim?: boolean;
  actionKind: 'daily_login' | 'vip' | 'market' | 'building' | 'train' | 'research' | 'worldmap';
  buildingId?: string;
}

export interface LeftDrawerSecondBuildQueueSnapshot {
  isPermanent: boolean;
  unlockedUntil: number | null;
  isUnlocked: boolean;
  sapphireCost: number;
  durationHours: number;
  permanentPriceLabel: string;
}

export interface LeftDrawerQueuesSnapshot {
  nowMs: number;
  bonfireLevel?: number;
  activeBuild: LeftDrawerBuildJobSnapshot | null;
  activeBuild2: LeftDrawerBuildJobSnapshot | null;
  secondBuildQueue: LeftDrawerSecondBuildQueueSnapshot;
  nextUpgradeableBuildingId: string;
  nextUpgradeableBuildingName: string;
  activeResearch: LeftDrawerResearchJobSnapshot | null;
  workshopLevel: number;
  maxMarches: number;
  nextMarchQueueUnlockLevel?: number | null;
  marches: LeftDrawerMarchSlotSnapshot[];
  dailyTasks: LeftDrawerDailyTaskSnapshot[];
  hasSettlementIdleAlert: boolean;
  hasDailyReadyAlert: boolean;
  /** Einsteiger-Ziel (null = alles geschafft). */
  mission?: {
    index: number;
    total: number;
    id: string;
    text: string;
    target:
      | { kind: 'building'; buildingId: string }
      | { kind: 'research' }
      | { kind: 'train'; troopType: 'slinger' | 'clubman' | 'dinorider' }
      | { kind: 'hunt' }
      | { kind: 'alliance' };
  } | null;
}

export interface GameRuntimeSnapshot {
  bonfireLevel: number;
  power: number;
  activeTab: string;
  started: boolean;
  ember: number;
  sapphires: number;
  resources: ResourceStock;
  homeTile: {
    x: number;
    y: number;
  };
  volcanoMobilization?: VolcanoMobilizationSnapshot;
  troopTraining?: TroopTrainingSnapshot;
  leftDrawerQueues?: LeftDrawerQueuesSnapshot;
}

import type {
  RallyDTO,
  RallyParticipantDTO,
  RallyParticipantOutcomeDTO,
  RallyTargetDTO,
  RallyTroopsDTO,
} from '../shared/rallyEngine';
import type { MarchSkinId, SettlementSkinId } from '../shared/settlementSkins';

export interface RallyTroopSnapshot {
  available: RallyTroopsDTO;
  inRally: RallyTroopsDTO;
  unitPower: RallyTroopsDTO;
  troopTiers: TroopTiersDTO | undefined;
  /** Prozent auf die Kampfkraft: VIP, Feuerfürst-Skin und Drillplatz der Allianz. */
  vipPowerPct: number;
  /** Dasselbe an Zitadelle und Dinonestern, dort zählt der Kriegsrat der Allianz mit. */
  volcanoPowerPct: number;
  heroes: { id: string; name: string; power: number }[];
  heroState: Record<string, HeroStateDTO>;
  completedTechs: string[];
  /** Rallye-Tempo im Rucksack. */
  rallyBoosts: { id: string; pct: number; have: number }[];
  rallyCapacity: number;
  tavernLevel: number;
  marchSpeed: number;
  infirmaryLevel: number;
  graveyardLevel: number;
  /** Anfängerschutz-Grenze laut Server (nur im Testbetrieb abweichend). */
  pvpMinBonfire?: number;
}

export interface RallyReservationResult {
  ok: boolean;
  message?: string;
}

export interface HeroAvatarPresetDTO {
  id: string;
  name: string;
  role: string;
  rarity: string;
  portraitUrl: string;
  unlocked: boolean;
}

export interface PlayerProfileSnapshot {
  playerId: string;
  displayName: string;
  allianceTag: string | null;
  avatarUrl: string | null;
  avatarType: 'upload' | 'hero' | 'google' | 'default';
  selectedHeroId: string | null;
  hasGooglePhoto: boolean;
  sapphires: number;
  nameTokens: number;
  renameSapphireCost: number;
  heroPresets: HeroAvatarPresetDTO[];
  activeSettlementSkin: SettlementSkinId;
  activeMarchSkin: MarchSkinId;
  fireLordUnlocked: boolean;
  /** Verdiente Skins aus dem Roulette, die einem gehören. */
  earnedSkins: string[];
}

export interface PlayerPowerSourcesBreakdown {
  total: number;
  heroes: number;
  heroGear: number;
  companions: number;
  buildings: number;
  troops: number;
  research: number;
}

export interface PlayerCombatAndScoutStats {
  battlesWon: number;
  battlesLost: number;
  scoutAttempts: number;
  scoutsSucceeded: number;
}

export interface PlayerPercentagesAndLimits {
  powerBonusPct: number;
  lossCutPct: number;
  villageDefensePct: number;
  marchSpeedPct: number;
  maxRallySize: number;
  maxMarchSize: number;
  maxMarchCount: number;
  maxBuildQueues: number;
}

export interface PlayerTroopsAndHealingStats {
  totalTroops: number;
  troopsByType: TroopCounts;
  totalLosses: number;
  fallenTroops: number;
  injuredTroops: number;
  infirmaryCapacity: number;
  infirmaryLevel: number;
  infirmaryWorkers: number;
  healingSpeedPct: number;
}

export interface PlayerPowerStatsSnapshot {
  powerBreakdown: PlayerPowerSourcesBreakdown;
  combatStats: PlayerCombatAndScoutStats;
  percentagesAndLimits: PlayerPercentagesAndLimits;
  troopsAndHealing: PlayerTroopsAndHealingStats;
}

export interface PlayerProfileAndPowerSnapshot {
  profile: PlayerProfileSnapshot;
  powerStats: PlayerPowerStatsSnapshot;
}

export type ProfileAvatarUpdateInput =
  | { type: 'upload'; src: string }
  | { type: 'hero'; heroId: string }
  | null;

export interface MailRewardGrantPayload {
  resources?: Partial<ResourceStock>;
  sapphires?: number;
  items?: Array<{ id: string; label?: string; quantity: number }>;
}

export interface GameRuntimeHandle {
  /** Besatzung des eigenen Dodonests: Trupps ansehen und entsenden. */
  openNestGarrison: () => void;
  jumpToWorldTile: (tileX: number, tileY: number) => void;
  focusVolcano: () => void;
  openVolcano: () => void;
  adjustVolcanoMobilizationTroop: (troopType: TroopKey, delta: number) => void;
  fillAllVolcanoMobilization: () => void;
  clearVolcanoMobilization: () => void;
  trainMultipleTroops: (orders: Partial<Record<TroopKey, number>>) => BatchTrainResult;
  upgradeTroops: (troopType: TroopKey, fromTier: number, count: number) => BatchTrainResult;
  accelerateWithSapphires: (kind: 'build' | 'research' | 'train' | 'heal', targetId?: string) => boolean;
  openSpeedupModal: (kind: 'build' | 'research' | 'train' | 'heal', targetId?: string) => void;
  openBarracksBuilding: (troopType: TroopKey) => void;
  openSettingsModal: () => void;
  openBuildingFromDrawer: (buildingId?: string, subTab?: string) => void;
  openResearchFromDrawer: () => void;
  openWorldMapFromDrawer: (tileX?: number, tileY?: number) => void;
  openHuntFromMission: () => void;
  openAllianceFromDrawer: () => void;
  claimWeeklyReward: (tier: number) => Promise<{ ok: boolean; error?: string }>;
  openDailyLoginFromDrawer: () => void;
  openVipFromDrawer: () => void;
  visitSettlement: (target: VisitSettlementTarget) => void;
  tradeResourcesWithNeighbor: (req: NeighborTradeRequest) => NeighborActionResult;
  supportNeighborBonfire: (target: VisitSettlementTarget) => NeighborActionResult;
  spendResources: (cost: Partial<ResourceStock>) => boolean;
  refundResources: (refund: Partial<ResourceStock>) => void;
  grantMailboxRewards: (payload: MailRewardGrantPayload) => void;
  getShopState: () => ShopState;
  buyOffer: (offerId: string) => Promise<{ ok: boolean; code?: string; error?: string }>;
  startAlliancePlacement: (kind: 'hq' | 'hq2' | 'totem' | 'nest') => void;
  getRallyTroopSnapshot: () => RallyTroopSnapshot;
  reserveTroopsForRally: (rallyId: string, troops: RallyTroopsDTO, heroIds?: string[]) => RallyReservationResult;
  rollbackRallyReservation: (rallyId: string) => void;
  bindAutoRally: (rallyId: string, troops: RallyTroopsDTO, heroIds?: string[]) => void;
  launchNestMarch: (nestId: string, heroIds: string[], heroNames: string[], troops: RallyTroopsDTO) => RallyReservationResult;
  launchCaveAttack: (caveId: string, heroIds: string[], troops: RallyTroopsDTO) => Promise<RallyReservationResult>;
  launchPvpScout: (targetUid: string) => Promise<RallyReservationResult>;
  launchPvpAttack: (targetUid: string, heroIds: string[], troops: RallyTroopsDTO) => Promise<RallyReservationResult>;
  releaseRally: (rallyId: string) => boolean;
  applyRallyReturn: (rally: RallyDTO, me: RallyParticipantDTO, outcome: RallyParticipantOutcomeDTO) => void;
  dispatchSettlementAction: (
    action: 'scout' | 'reinforce' | 'attack',
    target: WorldPlayerTarget,
    troops?: RallyTroopsDTO
  ) => NeighborActionResult;
  getPlayerProfileAndPowerSnapshot: () => PlayerProfileAndPowerSnapshot;
  setProfileAvatar: (avatar: ProfileAvatarUpdateInput) => NeighborActionResult;
  changePlayerDisplayName: (
    newName: string,
    paymentMethod: 'sapphires' | 'token'
  ) => Promise<NeighborActionResult>;
  unlockSecondBuildQueueWithSapphires: () => NeighborActionResult;
  activatePermanentSecondBuildQueue: () => NeighborActionResult;
  setSettlementSkin: (skinId: SettlementSkinId) => NeighborActionResult;
  setMarchSkin: (skinId: MarchSkinId) => NeighborActionResult;
  forceSave: () => void;
}

export interface GameRuntimeHooks {
  onSnapshot?: (snapshot: GameRuntimeSnapshot) => void;
  onRequestStartRallyFromMap?: (target: RallyTargetDTO) => void;
  /** Einzelner Trupp zu Dinonest oder Dino-Höhle; `own`: die eigene Seite sitzt drin, der Trupp verstärkt. */
  onRequestSquadAttack?: (target: RallyTargetDTO, own: boolean) => void;
  onSelectPlayerSettlement?: (target: WorldPlayerTarget) => void;
  onOpenProfileModal?: () => void;
  onOpenPowerStatsModal?: () => void;
  onOpenSecondBuildQueueModal?: () => void;
}

export function initGameRuntime(hooks?: GameRuntimeHooks): GameRuntimeHandle;


