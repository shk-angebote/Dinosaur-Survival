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
}

import type {
  RallyParticipantOutcomeDTO,
  RallyTargetDTO,
  RallyTroopsDTO,
} from '../shared/rallyEngine';

export interface RallyTroopSnapshot {
  available: RallyTroopsDTO;
  inRally: RallyTroopsDTO;
  unitPower: RallyTroopsDTO;
  vipPowerPct: number;
  infirmaryLevel: number;
  graveyardLevel: number;
}

export interface RallyReservationResult {
  ok: boolean;
  message?: string;
}

export interface GameRuntimeHandle {
  jumpToWorldTile: (tileX: number, tileY: number) => void;
  focusVolcano: () => void;
  openVolcano: () => void;
  adjustVolcanoMobilizationTroop: (troopType: TroopKey, delta: number) => void;
  fillAllVolcanoMobilization: () => void;
  clearVolcanoMobilization: () => void;
  trainMultipleTroops: (orders: Partial<Record<TroopKey, number>>) => BatchTrainResult;
  upgradeTroops: (troopType: TroopKey, fromTier: number, count: number) => BatchTrainResult;
  accelerateWithSapphires: (kind: 'build' | 'research' | 'train' | 'heal', targetId?: string) => boolean;
  openBarracksBuilding: (troopType: TroopKey) => void;
  visitSettlement: (target: VisitSettlementTarget) => void;
  tradeResourcesWithNeighbor: (req: NeighborTradeRequest) => NeighborActionResult;
  supportNeighborBonfire: (target: VisitSettlementTarget) => NeighborActionResult;
  spendResources: (cost: Partial<ResourceStock>) => boolean;
  refundResources: (refund: Partial<ResourceStock>) => void;
  startAlliancePlacement: (kind: 'hq' | 'totem') => void;
  getRallyTroopSnapshot: () => RallyTroopSnapshot;
  reserveTroopsForRally: (rallyId: string, troops: RallyTroopsDTO) => RallyReservationResult;
  rollbackRallyReservation: (rallyId: string) => void;
  applyRallyReturn: (rallyId: string, outcome: RallyParticipantOutcomeDTO, targetName?: string) => boolean;
  dispatchSettlementAction: (
    action: 'scout' | 'reinforce' | 'attack',
    target: WorldPlayerTarget,
    troops?: RallyTroopsDTO
  ) => NeighborActionResult;
  forceSave: () => void;
}

export interface GameRuntimeHooks {
  onSnapshot?: (snapshot: GameRuntimeSnapshot) => void;
  onRequestStartRallyFromMap?: (target: RallyTargetDTO) => void;
  onSelectPlayerSettlement?: (target: WorldPlayerTarget) => void;
}

export function initGameRuntime(hooks?: GameRuntimeHooks): GameRuntimeHandle;

