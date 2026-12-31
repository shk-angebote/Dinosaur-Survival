import { useCallback, useEffect, useRef, useState } from 'react';
import { AllianceDashboard } from './components/AllianceDashboard';
import { GameShell } from './components/GameShell';
import { LeftQueueDrawer } from './components/LeftQueueDrawer';
import { MissionBar } from './components/MissionBar';
import { WelcomeCards } from './components/WelcomeCards';
import { MailboxDrawer } from './components/MailboxDrawer';
import { MultiplayerHubDrawer } from './components/MultiplayerHubDrawer';
import { devToolsEnabled } from './services/devTools';
import {
  OffersShopWidget,
  type OffersExternalOpenRequest,
} from './components/OffersShopWidget';
import { PlayerPowerStatsModal } from './components/PlayerPowerStatsModal';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { RallyAlert } from './components/RallyAlert';
import { RallyTroopModal } from './components/RallyTroopModal';
import { SecondBuildQueueModal } from './components/SecondBuildQueueModal';
import { VillageTrainingWidget } from './components/VillageTrainingWidget';
import { VolcanoStatusWidget } from './components/VolcanoStatusWidget';
import { RankingWidget } from './components/RankingWidget';
import { StableModal } from './components/StableModal';
import { WorldBossModal } from './components/WorldBossModal';
import { WorldChatDrawer } from './components/WorldChatDrawer';
import {
  WorldPlayerTargetModal,
  type SettlementTargetAction,
} from './components/WorldPlayerTargetModal';
import { useAllianceRallies } from './hooks/useAllianceRallies';
import { useMultiplayer } from './hooks/useMultiplayer';
import type {
  BatchTrainResult,
  GameRuntimeHandle,
  GameRuntimeSnapshot,
  LeftDrawerQueuesSnapshot,
  MailRewardGrantPayload,
  NeighborActionResult,
  PlayerProfileAndPowerSnapshot,
  ProfileAvatarUpdateInput,
  RallyReservationResult,
  RallyTroopSnapshot,
  ResourceStock,
  TroopKey,
  TroopTrainingSnapshot,
  VisitSettlementTarget,
  VolcanoMobilizationSnapshot,
  WorldPlayerTarget,
} from './game/gameRuntime';
import {
  DEFAULT_ACTIVE_SERVER_ID,
  type RallyDTO,
  type RallyParticipantDTO,
  type RallyParticipantOutcomeDTO,
  type RallyTargetDTO,
  type RallyTroopsDTO,
} from './shared/rallyEngine';
import { isCaveId } from './shared/caveSpots';
import { SECOND_BUILD_QUEUE_OFFER_ID, type OfferTabId } from './shared/offersCatalog';
import type { MarchSkinId, SettlementSkinId } from './shared/settlementSkins';

const DEFAULT_RESOURCES: ResourceStock = { meat: 0, wood: 0, stone: 0, fur: 0 };
const EMPTY_RALLY_TROOP_SNAPSHOT: RallyTroopSnapshot = {
  available: { slinger: 0, rider: 0, clubber: 0 },
  inRally: { slinger: 0, rider: 0, clubber: 0 },
  unitPower: { slinger: 10, rider: 22, clubber: 12 },
  troopTiers: undefined,
  vipPowerPct: 0,
  volcanoPowerPct: 0,
  heroes: [],
  heroState: {},
  completedTechs: [],
  rallyCapacity: 0,
  tavernLevel: 0,
  marchSpeed: 1,
  infirmaryLevel: 0,
  graveyardLevel: 0,
};

function isSameMobilization(
  a: VolcanoMobilizationSnapshot | null,
  b: VolcanoMobilizationSnapshot | undefined
): boolean {
  if (!b) return a === null;
  if (!a) return false;
  const ag = a.garrison;
  const bg = b.garrison;
  const sameGarrison =
    Boolean(ag?.active) === Boolean(bg?.active) &&
    (ag?.totalTroops || 0) === (bg?.totalTroops || 0) &&
    (ag?.squadPower || 0) === (bg?.squadPower || 0) &&
    (ag?.troops?.slinger || 0) === (bg?.troops?.slinger || 0) &&
    (ag?.troops?.clubman || 0) === (bg?.troops?.clubman || 0) &&
    (ag?.troops?.dinorider || 0) === (bg?.troops?.dinorider || 0) &&
    (ag?.heroNames?.length || 0) === (bg?.heroNames?.length || 0) &&
    (ag?.heroNames || []).every((n, i) => n === (bg?.heroNames || [])[i]);
  return (
    sameGarrison &&
    (a.injuredTotal || 0) === (b.injuredTotal || 0) &&
    a.status === b.status &&
    a.marchPhase === b.marchPhase &&
    a.assignedTotal === b.assignedTotal &&
    a.availableTotal === b.availableTotal &&
    a.assignableTotal === b.assignableTotal &&
    a.assignedHeroes === b.assignedHeroes &&
    a.maxHeroes === b.maxHeroes &&
    a.squadPower === b.squadPower &&
    a.assignedTroops.slinger === b.assignedTroops.slinger &&
    a.assignedTroops.clubman === b.assignedTroops.clubman &&
    a.assignedTroops.dinorider === b.assignedTroops.dinorider &&
    a.availableTroops.slinger === b.availableTroops.slinger &&
    a.availableTroops.clubman === b.availableTroops.clubman &&
    a.availableTroops.dinorider === b.availableTroops.dinorider &&
    a.assignedHeroNames.length === b.assignedHeroNames.length &&
    a.assignedHeroNames.every((name, idx) => name === b.assignedHeroNames[idx])
  );
}

function isSameTroopTraining(
  a: TroopTrainingSnapshot | null,
  b: TroopTrainingSnapshot | undefined
): boolean {
  if (!b) return a === null;
  if (!a) return false;
  if (a.activeCount !== b.activeCount || a.totalPower !== b.totalPower) return false;
  const keys: TroopKey[] = ['slinger', 'clubman', 'dinorider'];
  for (const tk of keys) {
    const sa = a.slots[tk];
    const sb = b.slots[tk];
    if (!sa || !sb) return false;
    if (
      sa.buildingLevel !== sb.buildingLevel ||
      sa.ownedCount !== sb.ownedCount ||
      (sa.maxTier || 1) !== (sb.maxTier || 1) ||
      (sa.lowerTierTotal || 0) !== (sb.lowerTierTotal || 0) ||
      (sa.upgradeAvailable || 0) !== (sb.upgradeAvailable || 0) ||
      sa.baseBatch !== sb.baseBatch ||
      sa.maxBatch !== sb.maxBatch ||
      sa.baseDurationSec !== sb.baseDurationSec ||
      Boolean(sa.activeJob) !== Boolean(sb.activeJob) ||
      (sa.activeJob?.count || 0) !== (sb.activeJob?.count || 0) ||
      (sa.activeJob?.mode || 'train') !== (sb.activeJob?.mode || 'train') ||
      (sa.activeJob?.endsAt || 0) !== (sb.activeJob?.endsAt || 0)
    ) {
      return false;
    }
  }
  return true;
}

export default function App() {
  const [showDevTools] = useState<boolean>(() => devToolsEnabled());
  const [bonfireLevel, setBonfireLevel] = useState<number>(1);
  const [power, setPower] = useState<number>(120);
  const [activeTab, setActiveTab] = useState<string>('village');
  const [started, setStarted] = useState<boolean>(false);
  const [homeTile, setHomeTile] = useState<{ x: number; y: number }>({ x: 240, y: 940 });
  const [resources, setResources] = useState<ResourceStock>(DEFAULT_RESOURCES);
  const [sapphires, setSapphires] = useState<number>(120);
  const [volcanoMobilization, setVolcanoMobilization] = useState<VolcanoMobilizationSnapshot | null>(null);
  const [troopTraining, setTroopTraining] = useState<TroopTrainingSnapshot | null>(null);
  const [leftDrawerQueues, setLeftDrawerQueues] = useState<LeftDrawerQueuesSnapshot | null>(null);
  const runtimeRef = useRef<GameRuntimeHandle | null>(null);

  const handleSnapshot = useCallback((snapshot: GameRuntimeSnapshot) => {
    setBonfireLevel((prev) => (prev === snapshot.bonfireLevel ? prev : snapshot.bonfireLevel));
    setPower((prev) => (prev === snapshot.power ? prev : snapshot.power));
    setActiveTab((prev) => (prev === snapshot.activeTab ? prev : snapshot.activeTab));
    setStarted((prev) => (prev === snapshot.started ? prev : snapshot.started));
    if (typeof snapshot.sapphires === 'number') {
      setSapphires((prev) => (prev === snapshot.sapphires ? prev : snapshot.sapphires));
    }
    if (snapshot.homeTile) {
      setHomeTile((prev) =>
        prev.x === snapshot.homeTile.x && prev.y === snapshot.homeTile.y ? prev : snapshot.homeTile
      );
    }
    if (snapshot.resources) {
      setResources((prev) =>
        prev.meat === snapshot.resources.meat &&
        prev.wood === snapshot.resources.wood &&
        prev.stone === snapshot.resources.stone &&
        prev.fur === snapshot.resources.fur
          ? prev
          : snapshot.resources
      );
    }
    if (snapshot.volcanoMobilization) {
      const nextMob = snapshot.volcanoMobilization;
      setVolcanoMobilization((prev) => (isSameMobilization(prev, nextMob) ? prev : nextMob));
    }
    if (snapshot.troopTraining) {
      const nextTr = snapshot.troopTraining;
      setTroopTraining((prev) => (isSameTroopTraining(prev, nextTr) ? prev : nextTr));
    }
    if (snapshot.leftDrawerQueues) {
      setLeftDrawerQueues(snapshot.leftDrawerQueues);
    }
  }, []);

  const handleRuntimeReady = useCallback((handle: GameRuntimeHandle) => {
    runtimeRef.current = handle;
  }, []);

  const handleJumpToTile = useCallback((tileX: number, tileY: number) => {
    runtimeRef.current?.jumpToWorldTile(tileX, tileY);
  }, []);

  const handleFocusVolcano = useCallback(() => {
    runtimeRef.current?.focusVolcano();
  }, []);

  const handleOpenVolcano = useCallback(() => {
    runtimeRef.current?.openVolcano();
  }, []);

  const handleAdjustVolcanoTroop = useCallback((troopType: TroopKey, delta: number) => {
    runtimeRef.current?.adjustVolcanoMobilizationTroop(troopType, delta);
  }, []);

  const handleFillAllVolcanoTroops = useCallback(() => {
    runtimeRef.current?.fillAllVolcanoMobilization();
  }, []);

  const handleClearVolcanoTroops = useCallback(() => {
    runtimeRef.current?.clearVolcanoMobilization();
  }, []);

  const handleTrainMultipleTroops = useCallback(
    (orders: Partial<Record<TroopKey, number>>): BatchTrainResult => {
      if (!runtimeRef.current) {
        return { ok: false, started: [], message: 'Spiel-Runtime noch nicht bereit.' };
      }
      return runtimeRef.current.trainMultipleTroops(orders);
    },
    []
  );

  const handleUpgradeTroops = useCallback(
    (troopType: TroopKey, fromTier: number, count: number): BatchTrainResult => {
      if (!runtimeRef.current) {
        return { ok: false, started: [], message: 'Spiel-Runtime noch nicht bereit.' };
      }
      return runtimeRef.current.upgradeTroops(troopType, fromTier, count);
    },
    []
  );

  const handleOpenBarracks = useCallback((troopType: TroopKey) => {
    runtimeRef.current?.openBarracksBuilding(troopType);
  }, []);

  const handleOpenBuildingFromDrawer = useCallback((buildingId?: string, subTab?: string) => {
    runtimeRef.current?.openBuildingFromDrawer(buildingId, subTab);
  }, []);

  const handleOpenResearchFromDrawer = useCallback(() => {
    runtimeRef.current?.openResearchFromDrawer();
  }, []);

  const handleOpenWorldMapFromDrawer = useCallback((tileX?: number, tileY?: number) => {
    runtimeRef.current?.openWorldMapFromDrawer(tileX, tileY);
  }, []);

  const handleOpenHuntFromMission = useCallback(() => {
    runtimeRef.current?.openHuntFromMission();
  }, []);

  const handleOpenAllianceFromMission = useCallback(() => {
    runtimeRef.current?.openAllianceFromDrawer();
  }, []);

  const handleClaimWeekly = useCallback(async (tier: number) => {
    return (await runtimeRef.current?.claimWeeklyReward(tier)) ?? { ok: false, error: 'Spiel nicht bereit.' };
  }, []);

  const handleOpenDailyLoginFromDrawer = useCallback(() => {
    runtimeRef.current?.openDailyLoginFromDrawer();
  }, []);

  const handleOpenVipFromDrawer = useCallback(() => {
    runtimeRef.current?.openVipFromDrawer();
  }, []);

  const handleOpenSettingsFromProfile = useCallback(() => {
    setProfileModalOpen(false);
    runtimeRef.current?.openSettingsModal();
  }, []);

  const handleAccelerateTraining = useCallback((troopType: TroopKey): boolean => {
    if (!runtimeRef.current) return false;
    return runtimeRef.current.accelerateWithSapphires('train', troopType);
  }, []);

  const handleOpenSpeedupModal = useCallback(
    (kind: 'build' | 'research' | 'train' | 'heal', targetId?: string) => {
      runtimeRef.current?.openSpeedupModal(kind, targetId);
    },
    []
  );

  const handleVisitSettlement = useCallback((target: VisitSettlementTarget) => {
    runtimeRef.current?.visitSettlement(target);
  }, []);

  const handleSupportBonfire = useCallback((target: VisitSettlementTarget): NeighborActionResult => {
    if (!runtimeRef.current) {
      return { ok: false, message: 'Spiel-Runtime noch nicht bereit.' };
    }
    return runtimeRef.current.supportNeighborBonfire(target);
  }, []);

  const handleForceSave = useCallback(() => {
    runtimeRef.current?.forceSave();
  }, []);

  const handleRefundResources = useCallback((refund: Partial<ResourceStock>) => {
    runtimeRef.current?.refundResources(refund);
  }, []);

  const handleGetShopState = useCallback(() => runtimeRef.current?.getShopState(), []);
  const handleBuyOffer = useCallback(async (offerId: string) => runtimeRef.current?.buyOffer(offerId), []);

  const handleGrantMailRewards = useCallback((payload: MailRewardGrantPayload) => {
    runtimeRef.current?.grantMailboxRewards(payload);
  }, []);

  const [mapRallyTarget, setMapRallyTarget] = useState<RallyTargetDTO | null>(null);
  const [squadAttack, setSquadAttack] = useState<{ target: RallyTargetDTO; own: boolean } | null>(null);
  const [selectedPlayerTarget, setSelectedPlayerTarget] = useState<WorldPlayerTarget | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);
  const [powerStatsModalOpen, setPowerStatsModalOpen] = useState<boolean>(false);
  const [secondQueueModalOpen, setSecondQueueModalOpen] = useState<boolean>(false);
  const [offersExternalOpen, setOffersExternalOpen] = useState<OffersExternalOpenRequest | null>(null);
  const [profileAndPowerData, setProfileAndPowerData] =
    useState<PlayerProfileAndPowerSnapshot | null>(null);
  const { session, myAlliance, sendChat, sendAllianceChat } = useMultiplayer();

  const handleOpenSecondQueueModal = useCallback(() => {
    setSecondQueueModalOpen(true);
  }, []);

  const handleUnlockSecondQueueWithSapphires = useCallback(() => {
    if (!runtimeRef.current) {
      return { ok: false, message: 'Spiel-Runtime noch nicht bereit.' };
    }
    return runtimeRef.current.unlockSecondBuildQueueWithSapphires();
  }, []);

  // Der Laden (gameRuntime.js) öffnet hier das Angebote-Fenster
  useEffect(() => {
    const open = (e: Event) => setOffersExternalOpen({ tab: (e as CustomEvent<{ tab: OfferTabId }>).detail.tab, nonce: Date.now() });
    window.addEventListener('ashvale:open-offers', open);
    return () => window.removeEventListener('ashvale:open-offers', open);
  }, []);

  const handleOpenPermanentSecondQueueOffer = useCallback(() => {
    setSecondQueueModalOpen(false);
    setOffersExternalOpen({
      tab: 'special',
      highlightPackageId: SECOND_BUILD_QUEUE_OFFER_ID,
      nonce: Date.now(),
    });
  }, []);

  const handlePermanentSecondQueueUnlocked = useCallback(() => {
    runtimeRef.current?.activatePermanentSecondBuildQueue();
  }, []);

  const refreshProfileAndPowerData = useCallback(() => {
    if (runtimeRef.current) {
      setProfileAndPowerData(runtimeRef.current.getPlayerProfileAndPowerSnapshot());
    }
  }, []);

  const handleOpenProfileModal = useCallback(() => {
    refreshProfileAndPowerData();
    setPowerStatsModalOpen(false);
    setProfileModalOpen(true);
  }, [refreshProfileAndPowerData]);

  const handleOpenPowerStatsModal = useCallback(() => {
    refreshProfileAndPowerData();
    setProfileModalOpen(false);
    setPowerStatsModalOpen(true);
  }, [refreshProfileAndPowerData]);

  const handleUpdateProfileAvatar = useCallback(
    (avatar: ProfileAvatarUpdateInput): NeighborActionResult => {
      if (!runtimeRef.current) {
        return { ok: false, message: 'Spiel-Runtime noch nicht bereit.' };
      }
      const res = runtimeRef.current.setProfileAvatar(avatar);
      refreshProfileAndPowerData();
      return res;
    },
    [refreshProfileAndPowerData]
  );

  const handleChangeDisplayName = useCallback(
    (newName: string, paymentMethod: 'sapphires' | 'token'): NeighborActionResult => {
      if (!runtimeRef.current) {
        return { ok: false, message: 'Spiel-Runtime noch nicht bereit.' };
      }
      const res = runtimeRef.current.changePlayerDisplayName(newName, paymentMethod);
      refreshProfileAndPowerData();
      return res;
    },
    [refreshProfileAndPowerData]
  );

  const handleSelectSettlementSkin = useCallback(
    (skinId: SettlementSkinId): NeighborActionResult => {
      if (!runtimeRef.current) {
        return { ok: false, message: 'Spiel-Runtime noch nicht bereit.' };
      }
      const res = runtimeRef.current.setSettlementSkin(skinId);
      refreshProfileAndPowerData();
      return res;
    },
    [refreshProfileAndPowerData]
  );

  const handleSelectMarchSkin = useCallback(
    (skinId: MarchSkinId): NeighborActionResult => {
      if (!runtimeRef.current) {
        return { ok: false, message: 'Spiel-Runtime noch nicht bereit.' };
      }
      const res = runtimeRef.current.setMarchSkin(skinId);
      refreshProfileAndPowerData();
      return res;
    },
    [refreshProfileAndPowerData]
  );

  const handleSelectPlayerSettlement = useCallback((target: WorldPlayerTarget) => {
    setSelectedPlayerTarget(target);
  }, []);

  const handleDispatchSettlementAction = useCallback(
    (
      action: SettlementTargetAction,
      target: WorldPlayerTarget,
      troops?: RallyTroopsDTO
    ): NeighborActionResult => {
      if (!runtimeRef.current) {
        return { ok: false, message: 'Spiel-Runtime noch nicht bereit.' };
      }
      return runtimeRef.current.dispatchSettlementAction(action, target, troops);
    },
    []
  );

  const handleScoutPlayer = useCallback(
    async (target: WorldPlayerTarget) => runtimeRef.current?.launchPvpScout(target.uid) ?? { ok: false, message: 'Spiel-Runtime noch nicht bereit.' },
    []
  );

  const handleAttackPlayer = useCallback(
    async (target: WorldPlayerTarget, troops: RallyTroopsDTO, heroIds: string[]) =>
      runtimeRef.current?.launchPvpAttack(target.uid, heroIds, troops) ?? { ok: false, message: 'Spiel-Runtime noch nicht bereit.' },
    []
  );

  const handleStartAlliancePlacement = useCallback((kind: 'hq' | 'hq2' | 'totem' | 'nest') => {
    runtimeRef.current?.startAlliancePlacement(kind);
  }, []);

  const handleGetRallyTroopSnapshot = useCallback((): RallyTroopSnapshot => {
    return runtimeRef.current?.getRallyTroopSnapshot() || EMPTY_RALLY_TROOP_SNAPSHOT;
  }, []);

  const handleReserveTroopsForRally = useCallback(
    (rallyId: string, troops: RallyTroopsDTO, heroIds?: string[]): RallyReservationResult => {
      if (!runtimeRef.current) {
        return { ok: false, message: 'Spiel-Runtime noch nicht bereit.' };
      }
      return runtimeRef.current.reserveTroopsForRally(rallyId, troops, heroIds);
    },
    []
  );

  const handleRollbackRallyReservation = useCallback((rallyId: string) => {
    runtimeRef.current?.rollbackRallyReservation(rallyId);
  }, []);

  const handleBindAutoRally = useCallback((rallyId: string, troops: RallyTroopsDTO, heroIds?: string[]) => {
    runtimeRef.current?.bindAutoRally(rallyId, troops, heroIds);
  }, []);

  const handleReleaseRally = useCallback((rallyId: string) => runtimeRef.current?.releaseRally(rallyId) ?? false, []);

  const handleApplyRallyReturn = useCallback((rally: RallyDTO, me: RallyParticipantDTO, outcome: RallyParticipantOutcomeDTO) => {
    runtimeRef.current?.applyRallyReturn(rally, me, outcome);
  }, []);

  const handleRequestStartRallyFromMap = useCallback((target: RallyTargetDTO) => {
    setMapRallyTarget(target);
  }, []);
  const handleRequestSquadAttack = useCallback((target: RallyTargetDTO, own: boolean) => {
    setSquadAttack({ target, own });
  }, []);

  const rallyState = useAllianceRallies({
    serverId: DEFAULT_ACTIVE_SERVER_ID,
    allianceId: myAlliance?.allianceId || null,
    playerId: session.uid,
    playerName: session.tribeName,
    autoClaimEnabled: started,
    getTroopSnapshot: handleGetRallyTroopSnapshot,
    reserveTroops: handleReserveTroopsForRally,
    rollbackReservation: handleRollbackRallyReservation,
    releaseReturned: handleReleaseRally,
    bindAuto: handleBindAutoRally,
    applyReturnOutcome: handleApplyRallyReturn,
  });

  return (
    <>
      <GameShell
        onSnapshot={handleSnapshot}
        onRuntimeReady={handleRuntimeReady}
        onRequestStartRallyFromMap={handleRequestStartRallyFromMap}
        onRequestSquadAttack={handleRequestSquadAttack}
        onSelectPlayerSettlement={handleSelectPlayerSettlement}
        onOpenProfileModal={handleOpenProfileModal}
        onOpenPowerStatsModal={handleOpenPowerStatsModal}
        onOpenSecondBuildQueueModal={handleOpenSecondQueueModal}
      />
      <PlayerProfileModal
        open={profileModalOpen}
        profile={profileAndPowerData?.profile || null}
        power={profileAndPowerData?.powerStats.powerBreakdown.total}
        onOpenPower={handleOpenPowerStatsModal}
        onClose={() => setProfileModalOpen(false)}
        onUpdateAvatar={handleUpdateProfileAvatar}
        onChangeDisplayName={handleChangeDisplayName}
        onSelectSettlementSkin={handleSelectSettlementSkin}
        onSelectMarchSkin={handleSelectMarchSkin}
        onOpenSettings={handleOpenSettingsFromProfile}
      />
      <PlayerPowerStatsModal
        open={powerStatsModalOpen}
        stats={profileAndPowerData?.powerStats || null}
        playerName={profileAndPowerData?.profile.displayName}
        onClose={() => setPowerStatsModalOpen(false)}
      />
      <SecondBuildQueueModal
        open={secondQueueModalOpen}
        sapphires={sapphires}
        status={leftDrawerQueues?.secondBuildQueue || null}
        onClose={() => setSecondQueueModalOpen(false)}
        onUnlockWithSapphires={handleUnlockSecondQueueWithSapphires}
        onOpenPermanentOffer={handleOpenPermanentSecondQueueOffer}
      />
      <LeftQueueDrawer
        visible={started && (activeTab === 'village' || activeTab === 'worldmap')}
        queues={leftDrawerQueues}
        training={troopTraining}
        onOpenBuilding={handleOpenBuildingFromDrawer}
        onOpenBarracks={handleOpenBarracks}
        onOpenResearch={handleOpenResearchFromDrawer}
        onOpenWorldMap={handleOpenWorldMapFromDrawer}
        onOpenDailyLogin={handleOpenDailyLoginFromDrawer}
        onOpenVip={handleOpenVipFromDrawer}
        onOpenSpeedup={handleOpenSpeedupModal}
        onOpenSecondQueueUnlock={handleOpenSecondQueueModal}
        onClaimWeekly={handleClaimWeekly}
      />
      <WelcomeCards started={started} bonfireLevel={leftDrawerQueues?.bonfireLevel} />
      <MissionBar
        visible={started && activeTab === 'village'}
        mission={leftDrawerQueues?.mission}
        onOpenBuilding={handleOpenBuildingFromDrawer}
        onOpenResearch={handleOpenResearchFromDrawer}
        onOpenBarracks={handleOpenBarracks}
        onOpenHunt={handleOpenHuntFromMission}
        onOpenAlliance={handleOpenAllianceFromMission}
      />
      <VillageTrainingWidget
        visible={false}
        resources={resources}
        sapphires={sapphires}
        training={troopTraining}
        onTrainMultiple={handleTrainMultipleTroops}
        onUpgradeTroops={handleUpgradeTroops}
        onAccelerateTraining={handleAccelerateTraining}
        onOpenBarracks={handleOpenBarracks}
      />
      <VolcanoStatusWidget
        visible={
          started &&
          (activeTab === 'village' || activeTab === 'worldmap') &&
          !profileModalOpen &&
          !powerStatsModalOpen &&
          !secondQueueModalOpen
        }
        mobilization={volcanoMobilization}
        onClaimWeekly={handleClaimWeekly}
        onFocusVolcano={handleFocusVolcano}
        onOpenVolcano={handleOpenVolcano}
        onAdjustTroop={handleAdjustVolcanoTroop}
        onFillAllTroops={handleFillAllVolcanoTroops}
        onClearTroops={handleClearVolcanoTroops}
      />
      <WorldBossModal started={started} />
      <StableModal started={started} />
      <RankingWidget
        visible={
          started &&
          (activeTab === 'village' || activeTab === 'worldmap') &&
          !profileModalOpen &&
          !powerStatsModalOpen &&
          !secondQueueModalOpen
        }
      />
      <OffersShopWidget
        hideHudButton={activeTab === 'shop'}
        visible={
          started &&
          (activeTab === 'village' || activeTab === 'worldmap' || activeTab === 'shop') &&
          !profileModalOpen &&
          !powerStatsModalOpen &&
          !secondQueueModalOpen
        }
        playerId={session.uid}
        externalOpenRequest={offersExternalOpen}
        onGrantRewards={handleGrantMailRewards}
        getShopState={handleGetShopState}
        onBuyOffer={handleBuyOffer}
        onPermanentSecondQueueUnlocked={handlePermanentSecondQueueUnlocked}
      />
      <AllianceDashboard
        isTabActive={activeTab === 'alliance'}
        bonfireLevel={bonfireLevel}
        power={power}
        homeTile={homeTile}
        resources={resources}
        onJumpToTile={handleJumpToTile}
        onStartAlliancePlacement={handleStartAlliancePlacement}
        rallies={rallyState.rallies}
        activeRallyCount={rallyState.activeCount}
        rallyNowMs={rallyState.nowMs}
        rallyBusyId={rallyState.busyId}
        rallyFeedback={rallyState.feedback}
        onClearRallyFeedback={rallyState.clearFeedback}
        getRallyTroopSnapshot={handleGetRallyTroopSnapshot}
        onStartRally={rallyState.startRally}
        onJoinRally={rallyState.joinRally}
        onClaimRally={rallyState.claimRally}
        onKickFromRally={rallyState.kickMember}
      />
      <RallyAlert
        visible={started && Boolean(myAlliance) && (activeTab === 'village' || activeTab === 'worldmap')}
        rallies={rallyState.rallies}
        playerId={session.uid}
        nowMs={rallyState.nowMs}
        busyId={rallyState.busyId}
        getTroopSnapshot={handleGetRallyTroopSnapshot}
        onJoinRally={rallyState.joinRally}
        rank={myAlliance?.members.find((m) => m.uid === session.uid)?.rank ?? 1}
        onKick={rallyState.kickMember}
      />
      <RallyTroopModal
        open={Boolean(mapRallyTarget && myAlliance)}
        mode="start"
        target={mapRallyTarget}
        troopSnapshot={handleGetRallyTroopSnapshot()}
        busy={rallyState.busyId === 'start'}
        onClose={() => setMapRallyTarget(null)}
        onConfirmStart={async (payload) => {
          const res = await rallyState.startRally(payload);
          if (!res.ok) return res.error;
          setMapRallyTarget(null);
        }}
      />
      <RallyTroopModal
        open={Boolean(squadAttack)}
        mode="attack"
        reinforce={squadAttack?.own}
        target={squadAttack?.target ?? null}
        troopSnapshot={handleGetRallyTroopSnapshot()}
        onClose={() => setSquadAttack(null)}
        onConfirmAttack={async ({ target, troops, heroIds, heroNames }) => {
          const res = isCaveId(target.targetId)
            ? await runtimeRef.current?.launchCaveAttack(target.targetId, heroIds, troops)
            : runtimeRef.current?.launchNestMarch(target.targetId, heroIds, heroNames, troops);
          if (res?.ok) setSquadAttack(null);
          return res?.ok ? undefined : res?.message;
        }}
      />
      <WorldPlayerTargetModal
        open={Boolean(selectedPlayerTarget)}
        target={selectedPlayerTarget}
        myAlliance={myAlliance}
        homeTile={homeTile}
        bonfireLevel={bonfireLevel}
        troopSnapshot={handleGetRallyTroopSnapshot()}
        onClose={() => setSelectedPlayerTarget(null)}
        onStartRally={handleRequestStartRallyFromMap}
        onDispatchAction={handleDispatchSettlementAction}
        onAttack={handleAttackPlayer}
        onScout={handleScoutPlayer}
        onShareToWorldChat={sendChat}
        onShareToAllianceChat={sendAllianceChat}
      />
      <MultiplayerHubDrawer
        visible={started && activeTab !== 'village' && showDevTools}
        homeTile={homeTile}
        resources={resources}
        onJumpToTile={handleJumpToTile}
        onVisitSettlement={handleVisitSettlement}
        onSupportBonfire={handleSupportBonfire}
        onForceSave={handleForceSave}
      />
      <WorldChatDrawer
        bonfireLevel={bonfireLevel}
        onJumpToCoordinates={handleJumpToTile}
        visible={
          started &&
          activeTab !== 'heroes' &&
          activeTab !== 'inventory' &&
          activeTab !== 'wilderness' &&
          activeTab !== 'shop' &&
          activeTab !== 'alliance'
        }
      />
      <MailboxDrawer
        onJumpToCoordinates={handleJumpToTile}
        onGrantResources={handleRefundResources}
        onGrantRewards={handleGrantMailRewards}
        onShareToWorldChat={(text, sharedReport) => sendChat(text, bonfireLevel, sharedReport)}
        onShareToAllianceChat={sendAllianceChat}
        visible={
          started &&
          activeTab !== 'heroes' &&
          activeTab !== 'inventory' &&
          activeTab !== 'wilderness' &&
          activeTab !== 'shop' &&
          activeTab !== 'alliance'
        }
      />
    </>
  );
}
