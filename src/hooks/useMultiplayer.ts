import { useCallback, useEffect, useState } from 'react';
import bridge, {
  type ConnectionDiagnostics,
  type DiagnosticLogEntry,
  type PlayerSession,
} from '../multiplayerBridge';
import type {
  AllianceChatMessageDTO,
  AllianceDTO,
  JoinRequestViewDTO,
  AllianceRank,
  AllianceSummaryDTO,
  CavesDTO,
  ResourceKey,
  WorldAllianceNodeDTO,
  WorldChatMessageDTO,
  WorldMarchDTO,
  WorldSettlementDTO,
  WorldTradeDTO,
  WorldVolcanoStateDTO,
} from '../shared/apiTypes';
import type { PlannedEvents } from '../shared/eventCalendar';
import type { FireRainDTO } from '../shared/fireRain';

export interface MultiplayerSnapshot {
  session: PlayerSession;
  settlements: WorldSettlementDTO[];
  marches: WorldMarchDTO[];
  chat: WorldChatMessageDTO[];
  trades: WorldTradeDTO[];
  volcano: WorldVolcanoStateDTO | null;
  alliances: AllianceSummaryDTO[];
  allianceNodes: WorldAllianceNodeDTO[];
  myAlliance: AllianceDTO | null;
  joinRequests: JoinRequestViewDTO;
  allianceChat: AllianceChatMessageDTO[];
  onlinePlayers: number;
  /** Zeitpunkt, an dem neue Boss-Dinos erscheinen (null = keine mehr). */
  nextBossUnlockAt: number | null;
  /** Glutregen: Zeiten und Brocken (null = auf dem Server abgeschaltet). */
  fireRain: FireRainDTO | null;
  /** Kampf um die Dino-Höhlen (null = auf dem Server abgeschaltet). */
  caves: CavesDTO | null;
  /** Von der Verwaltung geänderte Termine für den Kalender. */
  plannedEvents: PlannedEvents;
  diagnostics: ConnectionDiagnostics;
  logs: DiagnosticLogEntry[];
}

function readSnapshot(): MultiplayerSnapshot {
  const session = bridge.getSession();
  const world = bridge.getWorldData();
  return {
    session,
    settlements: world.settlements,
    marches: world.marches,
    chat: world.chat,
    trades: world.trades,
    volcano: world.volcano,
    alliances: world.alliances,
    allianceNodes: world.allianceNodes,
    myAlliance: world.myAlliance,
    joinRequests: world.joinRequests,
    allianceChat: world.allianceChat,
    onlinePlayers: world.onlinePlayers,
    nextBossUnlockAt: world.nextBossUnlockAt ?? null,
    fireRain: world.fireRain ?? null,
    caves: world.caves ?? null,
    plannedEvents: world.plannedEvents ?? {},
    diagnostics: bridge.getDiagnostics(),
    logs: bridge.getLogs(),
  };
}

export function useMultiplayer() {
  const [snapshot, setSnapshot] = useState<MultiplayerSnapshot>(readSnapshot);

  useEffect(() => {
    const sync = () => setSnapshot(readSnapshot());
    sync();
    return bridge.subscribe(sync);
  }, []);

  const sendChat = useCallback(
    async (
      text: string,
      bonfireLevel: number,
      sharedReport?: WorldChatMessageDTO['sharedReport']
    ) => {
      return bridge.sendChat(text, bonfireLevel, sharedReport);
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    return bridge.signInWithGoogle();
  }, []);

  const signOut = useCallback(async () => {
    return bridge.signOut();
  }, []);

  const renameTribe = useCallback((name: string) => {
    return bridge.renameTribe(name, 'free');
  }, []);

  const runDiagnostics = useCallback(async () => {
    return bridge.runConnectionDiagnostics();
  }, []);

  const clearLogs = useCallback(() => {
    bridge.clearLogs();
  }, []);

  const refreshVolcanoState = useCallback(async () => {
    return bridge.refreshVolcanoState();
  }, []);

  const proposeTrade = useCallback(
    async (req: {
      toUid: string;
      toTribeName: string;
      offerResource: ResourceKey;
      offerAmount: number;
      requestResource: ResourceKey;
      requestAmount: number;
    }) => bridge.proposeTrade(req),
    []
  );

  const confirmTrade = useCallback(async (tradeId: string) => {
    return bridge.confirmTrade(tradeId);
  }, []);

  const cancelTrade = useCallback(async (tradeId: string) => {
    return bridge.cancelTrade(tradeId);
  }, []);

  const fetchWeekly = useCallback(async () => bridge.fetchWeekly(), []);

  const refreshMyAlliance = useCallback(async () => {
    return bridge.refreshMyAlliance();
  }, []);

  const searchAlliances = useCallback(
    async (params?: { q?: string; onlyOpen?: boolean; sort?: 'power' | 'members' | 'newest' }) => {
      return bridge.searchAlliances(params);
    },
    []
  );

  const createAlliance = useCallback(
    async (payload: {
      name: string;
      tag: string;
      description: string;
      emblemSymbol?: string;
      emblemColor: string;
      openJoin: boolean;
      minBonfire?: number;
      minPower?: number;
      bonfireLevel?: number;
      power?: number;
      tileX?: number;
      tileY?: number;
    }) => bridge.createAlliance(payload),
    []
  );

  const joinAlliance = useCallback(
    async (allianceId: string, opts?: { bonfireLevel?: number; power?: number }) => {
      return bridge.joinAlliance(allianceId, opts);
    },
    []
  );

  const joinRequest = useCallback(async (...args: Parameters<typeof bridge.joinRequest>) => bridge.joinRequest(...args), []);

  const leaveAlliance = useCallback(async () => {
    return bridge.leaveAlliance();
  }, []);

  const setAllianceMemberRank = useCallback(async (targetUid: string, nextRank: AllianceRank) => {
    return bridge.setAllianceMemberRank(targetUid, nextRank);
  }, []);

  const kickAllianceMember = useCallback(async (targetUid: string) => {
    return bridge.kickAllianceMember(targetUid);
  }, []);

  const updateAllianceSettings = useCallback(
    async (payload: {
      description?: string;
      notice?: string;
      openJoin?: boolean;
      minBonfire?: number;
      minPower?: number;
      emblemSymbol?: string;
      emblemColor?: string;
      prioritySkillId?: string | null;
    }) => bridge.updateAllianceSettings(payload),
    []
  );

  const sendAllianceChat = useCallback(
    async (text: string, sharedReport?: AllianceChatMessageDTO['sharedReport']) => {
      return bridge.sendAllianceChat(text, sharedReport);
    },
    []
  );

  const contributeAllianceSkill = useCallback(async (skillId: string, resource: ResourceKey, packs = 1) => {
    return bridge.contributeAllianceSkill(skillId, resource, packs);
  }, []);

  const upgradeAllianceSkill = useCallback(async (skillId: string) => {
    return bridge.upgradeAllianceSkill(skillId);
  }, []);

  const donateToAllianceWarehouse = useCallback(async (resource: ResourceKey, amount: number) => {
    return bridge.donateToAllianceWarehouse(resource, amount);
  }, []);

  const fundAllianceSkillFromWarehouse = useCallback(
    async (payload: { skillId: string; resource?: ResourceKey; amount?: number; autoFill?: boolean }) => {
      return bridge.fundAllianceSkillFromWarehouse(payload);
    },
    []
  );

  const buildAllianceHQ = useCallback(async (tileX: number, tileY: number) => {
    return bridge.buildAllianceHQ(tileX, tileY);
  }, []);

  const sendConstructionTroops = useCallback(async (troops: { slinger: number; clubman: number; dinorider: number }, heroIds: string[] = [], target = 'site') => bridge.sendConstructionTroops(troops, heroIds, target), []);
  const cancelConstruction = useCallback(async () => bridge.cancelConstruction(), []);

  const dismantleAllianceHQ = useCallback(async () => {
    return bridge.dismantleAllianceHQ();
  }, []);

  const buildAllianceTotem = useCallback(async (tileX: number, tileY: number) => {
    return bridge.buildAllianceTotem(tileX, tileY);
  }, []);

  const upgradeAllianceNest = useCallback(async () => bridge.upgradeAllianceNest(), []);
  const startAllianceDodo = useCallback(async () => bridge.startAllianceDodo(), []);
  const planAllianceDodo = useCallback(async (startAt: number | null, repeat = false) => bridge.planAllianceDodo(startAt, repeat), []);
  const dismantleAllianceNest = useCallback(async () => bridge.dismantleAllianceNest(), []);

  const dismantleAllianceTotem = useCallback(async (totemId: string) => {
    return bridge.dismantleAllianceTotem(totemId);
  }, []);

  const createAllianceTradePost = useCallback(
    async (payload: {
      requestResource: ResourceKey;
      requestAmount: number;
      offerResource: ResourceKey;
      offerAmount: number;
      note?: string;
    }) => {
      return bridge.createAllianceTradePost(payload);
    },
    []
  );

  const acceptAllianceTradePost = useCallback(async (postId: string) => {
    return bridge.acceptAllianceTradePost(postId);
  }, []);

  const cancelAllianceTradePost = useCallback(async (postId: string) => {
    return bridge.cancelAllianceTradePost(postId);
  }, []);

  return {
    ...snapshot,
    sendChat,
    signInWithGoogle,
    signOut,
    renameTribe,
    runDiagnostics,
    clearLogs,
    refreshVolcanoState,
    proposeTrade,
    confirmTrade,
    cancelTrade,
    refreshMyAlliance,
    fetchWeekly,
    searchAlliances,
    createAlliance,
    joinAlliance,
    joinRequest,
    leaveAlliance,
    setAllianceMemberRank,
    kickAllianceMember,
    updateAllianceSettings,
    sendAllianceChat,
    contributeAllianceSkill,
    upgradeAllianceSkill,
    donateToAllianceWarehouse,
    fundAllianceSkillFromWarehouse,
    buildAllianceHQ,
    dismantleAllianceHQ,
    sendConstructionTroops,
    cancelConstruction,
    buildAllianceTotem,
    dismantleAllianceTotem,
    upgradeAllianceNest,
    startAllianceDodo,
    planAllianceDodo,
    dismantleAllianceNest,
    createAllianceTradePost,
    acceptAllianceTradePost,
    cancelAllianceTradePost,
  };
}
