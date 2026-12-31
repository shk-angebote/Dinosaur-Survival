import { gameNow } from '../game/gameClock';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMultiplayer } from '../hooks/useMultiplayer';
import type { ResourceStock } from '../game/gameRuntime';
import type {
  AllianceActivityCategory,
  AllianceRank,
  AllianceSummaryDTO,
  JoinApplicantDTO,
  AllianceTradePostDTO,
  ResourceKey,
} from '../shared/apiTypes';
import { isSameAccount } from '../shared/characterRules';
import { extractSharedReportFromChatMessage } from '../shared/mailboxStore';
import { ChatSharedReportCard } from './ChatSharedReportCard';
import {
  ALLIANCE_CONTRIBUTION_PACKS,
  ALLIANCE_EMBLEM_COLORS,
  DEFAULT_EMBLEM_SYMBOL,
  sanitizeEmblemSymbol,
  ALLIANCE_HQ_BUILD_COST,
  ALLIANCE_HQ_MIN_MEMBERS,
  ALLIANCE_RANK_LIST,
  ALLIANCE_RANKS,
  ALLIANCE_RESOURCE_LABELS,
  ALLIANCE_SKILL_BRANCHES,
  ALLIANCE_SKILL_MAP,
  ALLIANCE_SKILLS,
  ALLIANCE_TAG_FORMAT_ERROR,
  ALLIANCE_TAG_REGEX,
  ALLIANCE_TERRITORY_FIELD_SIZE,
  ALLIANCE_TOTEM_BUILD_COST,
  ALLIANCE_WAREHOUSE_DONATE_PRESETS,
  ALLIANCE_WAREHOUSE_XP_PER_UNIT,
  canAssignRank,
  canBuildAllianceStructure,
  canEditAllianceSettings,
  canKickMember,
  canSetPrioritySkill,
  canSpendAllianceWarehouse,
  canUpgradeAllianceSkill,
  createEmptyWarehouse,
  getSkillXpRequiredForNextLevel,
  hasWarehouseResources,
  isSkillPrerequisiteMet,
  isTileInside15x15Field,
  isValidAllianceTag,
  sanitizeAllianceTagInput,
  type AllianceSkillBranch,
  type AllianceSkillDefinition,
} from '../shared/allianceConfig';
import { computeVolcanoAllianceBuffs } from '../shared/volcanoBuffs';
import { SwipeableTabStrip, type SwipeableTabItem } from './SwipeableTabStrip';
import { useTabSwipe } from '../hooks/useTabSwipe';
import { RallyPanel } from './RallyPanel';
import { DodoEventCard } from './alliance/DodoEventCard';
import { EMPTY_REQUIREMENTS, RequirementFields, RequirementLine, requirementDraft } from './alliance/AllianceJoinParts';
import { JOIN_RULES, directoryAction, freshest } from '../shared/joinRules';
import { AllianceEmblem, EmblemPicker } from './alliance/AllianceEmblem';
import { PlayerAvatar, VipBadge, useChatAvatars } from './PlayerAvatar';
import { AllianceMembersTab } from './alliance/AllianceMembersTab';
import { AllianceOverviewTab } from './alliance/AllianceOverviewTab';
import { AllianceSkillTreeTab } from './alliance/AllianceSkillTreeTab';
import type { RallyTroopSnapshot } from '../game/gameRuntime';
import type { RallyDTO, RallyTargetDTO, RallyTroopsDTO } from '../shared/rallyEngine';
import { useI18n } from '../shared/i18n';
import { computeAllianceStatsWithLevel } from '../shared/allianceLevel';

const RESOURCE_KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

export interface AllianceDashboardProps {
  isTabActive: boolean;
  bonfireLevel: number;
  power: number;
  homeTile: { x: number; y: number };
  resources: ResourceStock;
  onJumpToTile: (tileX: number, tileY: number) => void;
  onStartAlliancePlacement: (kind: 'hq' | 'hq2' | 'totem' | 'nest') => void;
  rallies: RallyDTO[];
  activeRallyCount: number;
  rallyNowMs: number;
  rallyBusyId: string | null;
  rallyFeedback: { kind: 'ok' | 'err'; text: string } | null;
  onClearRallyFeedback: () => void;
  getRallyTroopSnapshot: () => RallyTroopSnapshot;
  onStartRally: (params: {
    target: RallyTargetDTO;
    troops: RallyTroopsDTO;
    gatherDurationMs: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onJoinRally: (params: {
    rally: RallyDTO;
    troops: RallyTroopsDTO;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClaimRally: (rally: RallyDTO) => Promise<boolean>;
  onKickFromRally: (rally: RallyDTO, uid: string) => Promise<string | undefined>;
}

type DashboardTab =
  | 'members'
  | 'rallies'
  | 'warehouse'
  | 'tradeforum'
  | 'activity'
  | 'discover'
  | 'create'
  | 'skilltree'
  | 'chat';
type ActivityFilter = 'all' | AllianceActivityCategory;

const TRADE_FORUM_PRESETS: Array<{
  requestResource: ResourceKey;
  requestAmount: number;
  offerResource: ResourceKey;
  offerAmount: number;
}> = [
  {
    requestResource: 'stone',
    requestAmount: 500,
    offerResource: 'wood',
    offerAmount: 500,
  },
  {
    requestResource: 'wood',
    requestAmount: 500,
    offerResource: 'stone',
    offerAmount: 500,
  },
  {
    requestResource: 'meat',
    requestAmount: 300,
    offerResource: 'wood',
    offerAmount: 300,
  },
  {
    requestResource: 'fur',
    requestAmount: 200,
    offerResource: 'stone',
    offerAmount: 300,
  },
];

const ACTIVITY_CATEGORY_META: Record<
  AllianceActivityCategory,
  { labelKey: string; color: string; bg: string; border: string }
> = {
  donation: {
    labelKey: 'ali.act.catDonation',
    color: '#fbbf24',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.36)',
  },
  member: {
    labelKey: 'ali.act.catMember',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.36)',
  },
  project: {
    labelKey: 'ali.act.catProject',
    color: '#4ade80',
    bg: 'rgba(34, 197, 94, 0.14)',
    border: 'rgba(34, 197, 94, 0.36)',
  },
  territory: {
    labelKey: 'ali.act.catTerritory',
    color: '#fb923c',
    bg: 'rgba(249, 115, 22, 0.16)',
    border: 'rgba(249, 115, 22, 0.4)',
  },
};

function formatActivityTimestamp(
  ts: number,
  t: (key: string, params?: Record<string, string | number>) => string
): string {
  const dt = new Date(ts || gameNow());
  const now = new Date();
  const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  const isSameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();
  if (isSameDay) return `${t('ali.act.today')} · ${timeStr}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const isYesterday =
    dt.getFullYear() === yesterday.getFullYear() &&
    dt.getMonth() === yesterday.getMonth() &&
    dt.getDate() === yesterday.getDate();
  if (isYesterday) return `${t('ali.act.yesterday')} · ${timeStr}`;
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}. · ${timeStr}`;
}

function renderActivityGlyph(category: AllianceActivityCategory): React.ReactNode {
  switch (category) {
    case 'donation':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      );
    case 'member':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M19 8v6M22 11h-6" />
        </svg>
      );
    case 'project':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      );
    case 'territory':
    default:
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6" />
        </svg>
      );
  }
}

function formatResearchSpan(ms: number): string {
  const totalMin = Math.max(1, Math.round(ms / 60000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

function renderSkillGlyph(skillId: string): React.ReactNode {
  switch (skillId) {
    case 'territory_hq':
    case 'territory_outpost':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 21h18" />
          <path d="M5 21V9l7-5 7 5v12" />
          <path d="M9 21v-6h6v6" />
          <path d="M12 4V2" />
        </svg>
      );
    case 'territory_totems':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="18" rx="1" />
          <path d="M5 8h4M15 8h4M6 13h3M15 13h3M7 21h10" />
        </svg>
      );
    case 'territory_warehouse':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9.5z" />
          <path d="M8 21v-7h8v7M8 17h8" />
        </svg>
      );
    case 'territory_capacity':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="3" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a3 3 0 0 1 0 5.75" />
        </svg>
      );
    case 'territory_deadland':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 20h18" />
          <path d="M12 20V9M12 13l-4-3M12 11l4-3" />
          <path d="M6 20c0-3 2-4 2-6M18 20c0-3-2-4-2-6" />
        </svg>
      );
    case 'territory_ancestors':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v18M8 7h8M8 11h8M9 15h6" />
          <circle cx="12" cy="5" r="1.2" />
        </svg>
      );
    case 'territory_fortress':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    case 'territory_quarries':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14.5 6.5 18 10l-9.5 9.5L5 16l9.5-9.5z" />
          <path d="m12 4 8 8" />
          <path d="m3 21 3-3" />
        </svg>
      );
    case 'territory_hunting':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      );
    case 'territory_beacon':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3c2.5 3.2 5 5.4 5 9a5 5 0 0 1-10 0c0-2.1 1-4.1 2.2-5.6.4 1.4 1.3 2.1 2.1 2.1.5-1.8.4-3.7.7-5.5z" />
          <path d="M6 21h12" />
        </svg>
      );
    case 'territory_barracks':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14.5 17.5 3 6V3h3l11.5 11.5" />
          <path d="M13 19l6-6" />
          <path d="M16 16l4 4" />
          <path d="M19 21l2-2" />
        </svg>
      );
    case 'territory_infirmary':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    default:
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 20 9 7h6l6 13H3z" />
          <path d="M9 7c1-2 2-3 3-3s2 1 3 3" />
        </svg>
      );
  }
}

export const AllianceDashboard: React.FC<AllianceDashboardProps> = ({
  isTabActive,
  bonfireLevel,
  power,
  homeTile,
  resources,
  onJumpToTile,
  onStartAlliancePlacement,
  rallies,
  activeRallyCount,
  rallyNowMs,
  rallyBusyId,
  rallyFeedback,
  onClearRallyFeedback,
  getRallyTroopSnapshot,
  onStartRally,
  onJoinRally,
  onClaimRally,
  onKickFromRally,
}) => {
  const { t, lang } = useI18n();
  const {
    session,
    volcano,
    alliances,
    allianceNodes,
    myAlliance,
    allianceChat,
    refreshMyAlliance,
    searchAlliances,
    createAlliance,
    joinAlliance,
    joinRequest,
    joinRequests,
    leaveAlliance,
    setAllianceMemberRank,
    kickAllianceMember,
    updateAllianceSettings,
    sendAllianceChat,
    contributeAllianceSkill,
    upgradeAllianceSkill,
    donateToAllianceWarehouse,
    fundAllianceSkillFromWarehouse,
    dismantleAllianceHQ,
    sendConstructionTroops,
    cancelConstruction,
    dismantleAllianceTotem,
    upgradeAllianceNest,
    startAllianceDodo,
    createAllianceTradePost,
    acceptAllianceTradePost,
    cancelAllianceTradePost,
  } = useMultiplayer();

  const open = isTabActive;
  const setOpen = (_next: boolean) => {};
  const [mountEl, setMountEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>(myAlliance ? 'members' : 'discover');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');

  // Member list filters
  const [rankFilter, setRankFilter] = useState<AllianceRank | 'all'>('all');
  const [memberSearch, setMemberSearch] = useState('');
  const [showRankGuide, setShowRankGuide] = useState(false);

  // Skill tree selection (default to unlocked Tier 1 skill so donations work immediately)
  const [selectedSkillId, setSelectedSkillId] = useState<string>('territory_capacity');

  // Warehouse donation & structure controls
  const [donateResource, setDonateResource] = useState<ResourceKey>('wood');
  const [donateAmountInput, setDonateAmountInput] = useState<string>('200');
  const [confirmDismantleHq, setConfirmDismantleHq] = useState(false);
  const [confirmDismantleTotemId, setConfirmDismantleTotemId] = useState<string | null>(null);

  // Allianz-Handelsforum state
  const [tradeReqResource, setTradeReqResource] = useState<ResourceKey>('stone');
  const [tradeReqAmountInput, setTradeReqAmountInput] = useState<string>('500');
  const [tradeOfferResource, setTradeOfferResource] = useState<ResourceKey>('wood');
  const [tradeOfferAmountInput, setTradeOfferAmountInput] = useState<string>('500');
  const [tradeNoteInput, setTradeNoteInput] = useState<string>('');
  const [tradeFilterResource, setTradeFilterResource] = useState<'all' | ResourceKey>('all');

  // Search directory state
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'power' | 'members' | 'newest'>('power');
  const [searchResults, setSearchResults] = useState<AllianceSummaryDTO[] | null>(null);
  const [searching, setSearching] = useState(false);

  // Create form state
  const [createName, setCreateName] = useState('');
  const [createTag, setCreateTag] = useState('');
  const [createNameError, setCreateNameError] = useState<string | null>(null);
  const [createTagError, setCreateTagError] = useState<string | null>(null);
  const [createDesc, setCreateDesc] = useState('');
  const [createColor, setCreateColor] = useState(ALLIANCE_EMBLEM_COLORS[0].hex);
  const [createSymbol, setCreateSymbol] = useState(DEFAULT_EMBLEM_SYMBOL);
  const [colorDraft, setColorDraft] = useState(ALLIANCE_EMBLEM_COLORS[0].hex);
  const [symbolDraft, setSymbolDraft] = useState(DEFAULT_EMBLEM_SYMBOL);
  const [createOpenJoin, setCreateOpenJoin] = useState(true);
  const [createRequirements, setCreateRequirements] = useState(EMPTY_REQUIREMENTS);

  // Settings edit state (R5 / R4)
  const [editingSettings, setEditingSettings] = useState(false);
  const [noticeDraft, setNoticeDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [openJoinDraft, setOpenJoinDraft] = useState(true);
  const [requirementsDraft, setRequirementsDraft] = useState(EMPTY_REQUIREMENTS);

  // Private Alliance Chat state
  const [chatDraft, setChatDraft] = useState('');
  const [unreadChat, setUnreadChat] = useState(0);
  const lastSeenMsgRef = useRef<string | null>(null);
  const chatInitRef = useRef(false);
  const chatListRef = useRef<HTMLDivElement | null>(null);

  // Action feedback & inline confirmations
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string; about?: 'request' } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmKickUid, setConfirmKickUid] = useState<string | null>(null);
  const [confirmTransferUid, setConfirmTransferUid] = useState<string | null>(null);

  const myMember = useMemo(
    () => myAlliance?.members.find((m) => m.uid === session.uid) || null,
    [myAlliance, session.uid]
  );
  const myRank: AllianceRank = myMember?.rank ?? 1;
  const myRankMeta = ALLIANCE_RANKS[myRank];

  const territoryStats = useMemo(
    () => computeAllianceStatsWithLevel(myAlliance?.skills, myAlliance?.ep),
    [myAlliance?.skills, myAlliance?.ep]
  );

  const warehouse = useMemo(
    () => myAlliance?.warehouse || createEmptyWarehouse(),
    [myAlliance?.warehouse]
  );

  const myOwnedAllianceNodes = useMemo(() => {
    if (!myAlliance) return [];
    return allianceNodes.filter((n) => n.ownerAllianceId === myAlliance.allianceId);
  }, [allianceNodes, myAlliance]);

  const nearbyFreeAllianceNodes = useMemo(() => {
    const refX = myAlliance?.hq?.tileX ?? myAlliance?.territoryCenter.tileX ?? homeTile.x;
    const refY = myAlliance?.hq?.tileY ?? myAlliance?.territoryCenter.tileY ?? homeTile.y;
    return allianceNodes
      .filter((n) => !n.ownerAllianceId)
      .map((n) => ({
        node: n,
        dist: Math.round(Math.hypot(n.tileX - refX, n.tileY - refY)),
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 6);
  }, [allianceNodes, myAlliance, homeTile.x, homeTile.y]);

  const passiveIncomePerMin = useMemo(() => {
    const rates = createEmptyWarehouse();
    const mult = 1 + territoryStats.allianceNodeYieldBonusPct / 100;
    for (const n of myOwnedAllianceNodes) {
      rates[n.resource] += Math.round(n.ratePerMin * mult * 10) / 10;
    }
    return rates;
  }, [myOwnedAllianceNodes, territoryStats.allianceNodeYieldBonusPct]);

  // Keep priority skill focused on first open if set
  useEffect(() => {
    if (myAlliance?.prioritySkillId && ALLIANCE_SKILL_MAP[myAlliance.prioritySkillId]) {
      setSelectedSkillId(myAlliance.prioritySkillId);
    }
  }, [myAlliance?.allianceId, myAlliance?.prioritySkillId]);

  useEffect(() => {
    let rafId = 0;
    const findMount = () => {
      const el = document.getElementById('allianceTabMount');
      if (el) {
        setMountEl(el);
      } else {
        rafId = window.requestAnimationFrame(findMount);
      }
    };
    findMount();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isTabActive]);

  // Adjust tab strictly when membership changes
  useEffect(() => {
    if (!myAlliance) {
      if (activeTab !== 'discover' && activeTab !== 'create') {
        setActiveTab('discover');
      }
      setConfirmLeave(false);
      setConfirmDismantleHq(false);
      setConfirmDismantleTotemId(null);
      setEditingSettings(false);
    } else if (activeTab === 'discover' || activeTab === 'create') {
      setActiveTab('members');
      // Aufgenommen, während das Fenster offen war: „Anfrage gesendet“ ist damit erledigt
      setFeedback((f) => (f?.about === 'request' ? null : f));
    }
  }, [myAlliance, activeTab]);

  // Unread private chat tracking
  const chatAuthors = useChatAvatars(
    allianceChat.filter((m) => !m.isSystem).map((m) => m.uid),
    open
  );

  useEffect(() => {
    const newest = allianceChat.length > 0 ? allianceChat[allianceChat.length - 1] : null;
    if (!newest) {
      setUnreadChat(0);
      return;
    }
    if (!chatInitRef.current) {
      chatInitRef.current = true;
      lastSeenMsgRef.current = newest.messageId;
      return;
    }
    if (open && activeTab === 'chat') {
      lastSeenMsgRef.current = newest.messageId;
      setUnreadChat(0);
    } else if (newest.messageId !== lastSeenMsgRef.current) {
      setUnreadChat((prev) => prev + 1);
      lastSeenMsgRef.current = newest.messageId;
    }
  }, [allianceChat, open, activeTab]);

  useEffect(() => {
    if (open && activeTab === 'chat' && chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [open, activeTab, allianceChat.length]);

  useEffect(() => {
    const dot = document.getElementById('navAllianceHint');
    if (dot) {
      const news = unreadChat + joinRequests.incoming.length;
      dot.textContent = news > 99 ? '99+' : String(news);
      dot.classList.toggle('visible', !isTabActive && news > 0);
    }
  }, [isTabActive, unreadChat, joinRequests.incoming.length]);

  const runSearch = async (
    q: string,
    openOnly: boolean,
    sort: 'power' | 'members' | 'newest'
  ) => {
    setSearching(true);
    const res = await searchAlliances({ q, onlyOpen: openOnly, sort });
    setSearching(false);
    if (res.ok) {
      setSearchResults(res.alliances);
    } else {
      setSearchResults(null);
      if (res.error) setFeedback({ kind: 'err', text: res.error });
    }
  };

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setCreateNameError(null);
    setCreateTagError(null);
    if (myAlliance && (activeTab === 'discover' || activeTab === 'create')) {
      setActiveTab('members');
    } else if (!myAlliance && activeTab !== 'discover' && activeTab !== 'create') {
      setActiveTab('discover');
    }
    if (activeTab === 'chat') {
      setUnreadChat(0);
    }
    void refreshMyAlliance().then((latest) => {
      if (!latest) {
        void runSearch(searchQuery, onlyOpen, sortBy);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const visibleAlliances = useMemo(() => {
    const base = searchResults ? freshest(searchResults, alliances) : alliances;
    const q = searchQuery.trim().toLowerCase();
    let list = [...base];
    if (onlyOpen) {
      list = list.filter((a) => a.openJoin && a.memberCount < a.memberLimit);
    }
    if (q) {
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.tag.toLowerCase().includes(q) ||
          a.leaderTribeName.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'members') {
      list.sort((a, b) => b.memberCount - a.memberCount || b.totalPower - a.totalPower);
    } else if (sortBy === 'newest') {
      list.sort((a, b) => b.createdAt - a.createdAt);
    } else {
      list.sort((a, b) => b.totalPower - a.totalPower || b.memberCount - a.memberCount);
    }
    return list;
  }, [searchResults, alliances, searchQuery, onlyOpen, sortBy]);

  const filteredMembers = useMemo(() => {
    if (!myAlliance) return [];
    const q = memberSearch.trim().toLowerCase();
    return myAlliance.members.filter((m) => {
      if (rankFilter !== 'all' && m.rank !== rankFilter) return false;
      if (q && !m.tribeName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [myAlliance, rankFilter, memberSearch]);

  const [skillBranchView, setSkillBranchView] = useState<'all' | AllianceSkillBranch>('all');
  const skillInspectorRef = useRef<HTMLElement | null>(null);

  const skillsByBranch = useMemo(() => {
    const map: Record<AllianceSkillBranch, AllianceSkillDefinition[]> = {
      territory: [],
      economy: [],
      warfare: [],
    };
    for (const s of ALLIANCE_SKILLS) {
      map[s.branch].push(s);
    }
    map.territory.sort((a, b) => a.tier - b.tier);
    map.economy.sort((a, b) => a.tier - b.tier);
    map.warfare.sort((a, b) => a.tier - b.tier);
    return map;
  }, []);

  const visibleSkillBranches = useMemo(() => {
    if (skillBranchView === 'all') return ALLIANCE_SKILL_BRANCHES;
    return ALLIANCE_SKILL_BRANCHES.filter((b) => b.id === skillBranchView);
  }, [skillBranchView]);

  const selectedSkillDef: AllianceSkillDefinition =
    ALLIANCE_SKILL_MAP[selectedSkillId] || ALLIANCE_SKILLS[0];
  const selectedSkillState = myAlliance?.skills[selectedSkillDef.id] || { level: 0, xp: 0 };
  const selectedSkillPre = isSkillPrerequisiteMet(
    selectedSkillDef.id,
    myAlliance?.skills || {}
  );
  const selectedSkillIsMax = selectedSkillState.level >= selectedSkillDef.maxLevel;
  const selectedSkillReqXp = getSkillXpRequiredForNextLevel(
    selectedSkillDef.id,
    selectedSkillState.level
  );
  const selectedSkillPct = selectedSkillIsMax
    ? 100
    : selectedSkillReqXp > 0
    ? Math.min(100, Math.round((selectedSkillState.xp / selectedSkillReqXp) * 100))
    : 0;
  const selectedSkillReady =
    Boolean(myAlliance) &&
    !selectedSkillIsMax &&
    selectedSkillPre.met &&
    selectedSkillReqXp > 0 &&
    selectedSkillState.xp >= selectedSkillReqXp;

  const canManageSettings = myMember ? canEditAllianceSettings(myRank) : false;
  const canUpgradeSkills = myMember ? canUpgradeAllianceSkill(myRank) : false;
  const canSpendWarehouse = myMember ? canSpendAllianceWarehouse(myRank) : false;
  const canBuildStructures = myMember ? canBuildAllianceStructure(myRank) : false;
  const canMarkPriority = myMember ? canSetPrioritySkill(myRank) : false;

  const hqMembersOk = Boolean(myAlliance && myAlliance.memberCount >= (myAlliance.hqMinMembers ?? ALLIANCE_HQ_MIN_MEMBERS));
  const hqCostOk = hasWarehouseResources(warehouse, ALLIANCE_HQ_BUILD_COST);
  const canStartHqBuild = Boolean(
    myAlliance &&
      !myAlliance.hq &&
      !myAlliance.construction &&
      canBuildStructures &&
      territoryStats.hqUnlocked &&
      hqMembersOk &&
      hqCostOk
  );

  const totemCount = myAlliance?.totems?.length || 0;
  const totemCostOk = hasWarehouseResources(warehouse, ALLIANCE_TOTEM_BUILD_COST);
  const canStartTotemBuild = Boolean(
    myAlliance &&
      myAlliance.hq &&
      !myAlliance.construction &&
      canBuildStructures &&
      territoryStats.totemUnlocked &&
      totemCount < territoryStats.maxTotems &&
      totemCostOk
  );

  const activityLog = useMemo(() => {
    const list = myAlliance?.activityLog || [];
    return [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [myAlliance?.activityLog]);

  const filteredActivities = useMemo(() => {
    if (activityFilter === 'all') return activityLog;
    return activityLog.filter((item) => item.category === activityFilter);
  }, [activityLog, activityFilter]);

  const activityCounts = useMemo(() => {
    const counts: Record<ActivityFilter, number> = {
      all: activityLog.length,
      donation: 0,
      member: 0,
      project: 0,
      territory: 0,
    };
    for (const item of activityLog) {
      if (item.category in counts) counts[item.category]++;
    }
    return counts;
  }, [activityLog]);

  const myAllianceVolcanoBuffs = useMemo(() => {
    if (!myAlliance || !volcano) return null;
    const buffs = volcano.activeBuffs || computeVolcanoAllianceBuffs(volcano);
    if (!buffs.active || buffs.holderAllianceId !== myAlliance.allianceId) return null;
    return buffs;
  }, [myAlliance, volcano]);

  const allTradePosts = useMemo(() => {
    return [...(myAlliance?.tradePosts || [])].sort((a, b) => {
      if (a.status === 'open' && b.status !== 'open') return -1;
      if (a.status !== 'open' && b.status === 'open') return 1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [myAlliance?.tradePosts]);

  const openTradePosts = useMemo(
    () =>
      allTradePosts.filter(
        (p) =>
          p.status === 'open' &&
          (tradeFilterResource === 'all' || p.requestResource === tradeFilterResource)
      ),
    [allTradePosts, tradeFilterResource]
  );

  const openTradePostsTotalCount = useMemo(
    () => allTradePosts.filter((p) => p.status === 'open').length,
    [allTradePosts]
  );

  const completedTradePosts = useMemo(
    () => allTradePosts.filter((p) => p.status === 'completed').slice(0, 12),
    [allTradePosts]
  );

  const dashboardTabs: SwipeableTabItem<DashboardTab>[] = useMemo(() => {
    if (!myAlliance) {
      return [
        { id: 'discover', label: t('alliance.tab.discover') },
        { id: 'create', label: t('alliance.tab.create') },
      ];
    }
    return [
      {
        id: 'members',
        label: t('alliance.tab.members'),
        trailing: (
          <span className="ali-tab-meta mono">
            {myAlliance.memberCount}/{myAlliance.memberLimit}
          </span>
        ),
        badge: joinRequests.incoming.length > 0 ? <span className="ali-tab-badge">{joinRequests.incoming.length}</span> : undefined,
      },
      {
        id: 'rallies',
        label: t('alliance.tab.rallies'),
        badge:
          activeRallyCount > 0 ? (
            <span className="ali-tab-badge">{activeRallyCount}</span>
          ) : undefined,
      },
      {
        id: 'warehouse',
        label: t('alliance.tab.warehouse'),
        trailing:
          myOwnedAllianceNodes.length > 0 ? (
            <span className="ali-tab-meta mono">{myOwnedAllianceNodes.length}</span>
          ) : undefined,
      },
      {
        id: 'skilltree',
        label: t('alliance.tab.skilltree'),
        trailing: <span className="ali-tab-meta mono">{myAlliance.totalSkillLevels}</span>,
      },
      {
        id: 'tradeforum',
        label: t('alliance.tab.tradeforum'),
        trailing:
          openTradePostsTotalCount > 0 ? (
            <span className="ali-tab-meta mono">{openTradePostsTotalCount}</span>
          ) : undefined,
      },
      {
        id: 'activity',
        label: t('alliance.tab.activity'),
        trailing:
          activityLog.length > 0 ? (
            <span className="ali-tab-meta mono">{activityLog.length}</span>
          ) : undefined,
      },
      {
        id: 'chat',
        label: t('alliance.tab.chat'),
        badge:
          unreadChat > 0 && activeTab !== 'chat' ? (
            <span className="ali-tab-badge">{unreadChat}</span>
          ) : undefined,
      },
    ];
  }, [
    myAlliance,
    activeRallyCount,
    myOwnedAllianceNodes.length,
    openTradePostsTotalCount,
    activityLog.length,
    unreadChat,
    joinRequests.incoming.length,
    activeTab,
    t,
    lang,
  ]);

  const validateCreateName = (rawName: string): string | null => {
    const cleanName = rawName.trim();
    if (cleanName.length < 3) {
      return 'Bitte mindestens 3 Zeichen für den Allianznamen eingeben.';
    }
    const nameLower = cleanName.toLowerCase();
    const isDuplicate = alliances.some((a) => a.name.trim().toLowerCase() === nameLower);
    if (isDuplicate) {
      return 'Bereits vergeben: Dieser Allianzname existiert auf diesem Server bereits.';
    }
    return null;
  };

  const validateCreateTag = (rawTag: string): string | null => {
    const upper = rawTag.trim().toUpperCase();
    if (!ALLIANCE_TAG_REGEX.test(upper)) {
      return ALLIANCE_TAG_FORMAT_ERROR;
    }
    const isDuplicate = alliances.some((a) => a.tag.trim().toUpperCase() === upper);
    if (isDuplicate) {
      return `Bereits vergeben: Das Kürzel [${upper}] existiert auf diesem Server bereits.`;
    }
    return null;
  };

  const handleCreateNameChange = (value: string) => {
    setCreateName(value);
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      setCreateNameError(null);
      return;
    }
    const nameLower = trimmed.toLowerCase();
    const isDuplicate = alliances.some((a) => a.name.trim().toLowerCase() === nameLower);
    if (isDuplicate) {
      setCreateNameError('Bereits vergeben: Dieser Allianzname existiert auf diesem Server bereits.');
    } else if (trimmed.length >= 3) {
      setCreateNameError(null);
    }
  };

  const handleCreateTagChange = (rawValue: string) => {
    const upper = rawValue.toUpperCase();
    const sanitized = sanitizeAllianceTagInput(upper);
    const hadInvalidChars = /[^A-Z]/.test(upper);
    setCreateTag(sanitized);

    if (hadInvalidChars) {
      setCreateTagError(ALLIANCE_TAG_FORMAT_ERROR);
      return;
    }
    if (sanitized.length === 3) {
      const isDuplicate = alliances.some((a) => a.tag.trim().toUpperCase() === sanitized);
      if (isDuplicate) {
        setCreateTagError(`Bereits vergeben: Das Kürzel [${sanitized}] existiert auf diesem Server bereits.`);
      } else {
        setCreateTagError(null);
      }
      return;
    }
    setCreateTagError(null);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = createName.trim();
    const cleanTag = createTag.trim().toUpperCase();

    const nameErr = validateCreateName(cleanName);
    const tagErr = validateCreateTag(cleanTag);
    setCreateNameError(nameErr);
    setCreateTagError(tagErr);

    if (nameErr) {
      setFeedback({ kind: 'err', text: nameErr });
      return;
    }
    if (tagErr) {
      setFeedback({ kind: 'err', text: tagErr });
      return;
    }

    setBusyKey('create');
    const res = await createAlliance({
      name: cleanName,
      tag: cleanTag,
      description: createDesc.trim(),
      emblemColor: createColor,
      emblemSymbol: createSymbol,
      openJoin: createOpenJoin,
      minBonfire: Number(createRequirements.minBonfire),
      minPower: Number(createRequirements.minPower),
      bonfireLevel,
      power,
      tileX: homeTile.x,
      tileY: homeTile.y,
    });
    setBusyKey(null);
    if (res.ok && res.alliance) {
      setCreateName('');
      setCreateTag('');
      setCreateNameError(null);
      setCreateTagError(null);
      setCreateDesc('');
      setCreateRequirements(EMPTY_REQUIREMENTS);
      setActiveTab('members');
      setFeedback({
        kind: 'ok',
        text: `Allianz [${res.alliance.tag}] ${res.alliance.name} gegründet! Du bist Anführer (R5).`,
      });
    } else {
      const errMsg = res.error || 'Allianz konnte nicht erstellt werden.';
      if (errMsg.toLowerCase().includes('kürzel')) {
        setCreateTagError(errMsg);
      } else if (errMsg.toLowerCase().includes('allianzname')) {
        setCreateNameError(errMsg);
      }
      setFeedback({ kind: 'err', text: errMsg });
    }
  };

  const handleJoin = async (allianceId: string) => {
    setFeedback(null);
    setBusyKey(`join:${allianceId}`);
    const res = await joinAlliance(allianceId, { bonfireLevel, power });
    setBusyKey(null);
    if (res.ok && res.alliance) {
      setSearchResults(null);
      setActiveTab('members');
      setFeedback({
        kind: 'ok',
        text: `Du bist [${res.alliance.tag}] ${res.alliance.name} als Rekrut (R1) beigetreten.`,
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Beitritt fehlgeschlagen.' });
      void runSearch(searchQuery, onlyOpen, sortBy);
    }
  };

  const handleJoinRequest = async (alliance: AllianceSummaryDTO, action: 'send' | 'withdraw') => {
    setFeedback(null);
    setBusyKey(`join:${alliance.allianceId}`);
    const res = await joinRequest(action, { allianceId: alliance.allianceId });
    setBusyKey(null);
    if (res.ok) {
      setFeedback({ kind: 'ok', about: 'request', text: action === 'send' ? t('ali.join.sentOk', { name: `[${alliance.tag}] ${alliance.name}` }) : t('ali.join.withdrawnOk') });
    } else {
      setFeedback({ kind: 'err', text: res.error || '' });
      void runSearch(searchQuery, onlyOpen, sortBy);
    }
  };

  const handleDecideRequest = async (applicant: JoinApplicantDTO, accept: boolean) => {
    setFeedback(null);
    setBusyKey(`decide:${applicant.uid}`);
    const res = await joinRequest('decide', { uid: applicant.uid, accept });
    setBusyKey(null);
    setFeedback(res.ok ? { kind: 'ok', text: t(accept ? 'ali.join.acceptedOk' : 'ali.join.declinedOk', { name: applicant.tribeName }) } : { kind: 'err', text: res.error || '' });
  };

  const handleLeave = async () => {
    if (!confirmLeave) {
      setConfirmLeave(true);
      return;
    }
    setBusyKey('leave');
    const res = await leaveAlliance();
    setBusyKey(null);
    setConfirmLeave(false);
    if (res.ok) {
      setActiveTab('discover');
      setFeedback({
        kind: 'ok',
        text: res.dissolved ? 'Allianz wurde aufgelöst.' : 'Du hast die Allianz verlassen.',
      });
      void runSearch(searchQuery, onlyOpen, sortBy);
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Austritt fehlgeschlagen.' });
    }
  };

  const handleRankChange = async (targetUid: string, nextRank: AllianceRank) => {
    if (nextRank === 5 && confirmTransferUid !== targetUid) {
      setConfirmTransferUid(targetUid);
      return;
    }
    setConfirmTransferUid(null);
    setBusyKey(`rank:${targetUid}`);
    const res = await setAllianceMemberRank(targetUid, nextRank);
    setBusyKey(null);
    if (res.ok) {
      const meta = ALLIANCE_RANKS[nextRank];
      setFeedback({
        kind: 'ok',
        text:
          nextRank === 5
            ? 'Führung übergeben! Du bist jetzt Vize-Anführer (R4).'
            : `Rang aktualisiert auf ${meta.code}: ${meta.name}.`,
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Rang konnte nicht geändert werden.' });
    }
  };

  const handleKick = async (targetUid: string) => {
    if (confirmKickUid !== targetUid) {
      setConfirmKickUid(targetUid);
      return;
    }
    setConfirmKickUid(null);
    setBusyKey(`kick:${targetUid}`);
    const res = await kickAllianceMember(targetUid);
    setBusyKey(null);
    if (res.ok) {
      setFeedback({ kind: 'ok', text: 'Mitglied wurde aus der Allianz entfernt.' });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Entfernen fehlgeschlagen.' });
    }
  };

  const openSettingsEditor = () => {
    if (!myAlliance) return;
    setNoticeDraft(myAlliance.notice || '');
    setColorDraft(myAlliance.emblemColor);
    setSymbolDraft(sanitizeEmblemSymbol(myAlliance.emblemSymbol));
    setDescDraft(myAlliance.description || '');
    setOpenJoinDraft(myAlliance.openJoin);
    setRequirementsDraft(requirementDraft(myAlliance));
    setEditingSettings(true);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('settings');
    const res = await updateAllianceSettings({
      notice: noticeDraft.trim(),
      description: descDraft.trim(),
      openJoin: openJoinDraft,
      minBonfire: Number(requirementsDraft.minBonfire),
      minPower: Number(requirementsDraft.minPower),
      emblemColor: colorDraft,
      emblemSymbol: symbolDraft,
    });
    setBusyKey(null);
    if (res.ok) {
      setEditingSettings(false);
      setFeedback({ kind: 'ok', text: 'Allianz-Einstellungen gespeichert.' });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Speichern fehlgeschlagen.' });
    }
  };

  const handleSetPrioritySkill = async (skillId: string) => {
    if (!myAlliance) return;
    const nextPriority = myAlliance.prioritySkillId === skillId ? null : skillId;
    setBusyKey(`prio:${skillId}`);
    const res = await updateAllianceSettings({ prioritySkillId: nextPriority });
    setBusyKey(null);
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: nextPriority
          ? 'Fokus-Skill im Allianz-Skillbaum markiert.'
          : 'Fokus-Markierung entfernt.',
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Fokus konnte nicht gesetzt werden.' });
    }
  };

  const handleDonateSkill = async (skillId: string, resource: ResourceKey, amount: number) => {
    if (!myAlliance) return;
    const stock = Math.floor(Number(resources[resource] || 0));
    if (stock < amount) {
      setFeedback({ kind: 'err', text: `Nicht genug Rohstoffe (${Math.floor(stock).toLocaleString('de-DE')}/${amount.toLocaleString('de-DE')}).` });
      return;
    }
    // Abgebucht wird erst, wenn der Server die Spende annimmt (multiplayerBridge)
    setBusyKey(`donate:${skillId}:${resource}`);
    const packSize = ALLIANCE_CONTRIBUTION_PACKS.find((p) => p.resource === resource)?.amount || amount;
    const res = await contributeAllianceSkill(skillId, resource, Math.max(1, Math.round(amount / packSize)));
    setBusyKey(null);
    if (res.ok) {
      setFeedback({ kind: 'ok', text: t('ali.rs.donatedOk', { xp: res.xpGained || 0 }) });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Spende fehlgeschlagen.' });
    }
  };

  const handleUpgradeSkill = async (skillId: string) => {
    setBusyKey(`upgrade:${skillId}`);
    const res = await upgradeAllianceSkill(skillId);
    setBusyKey(null);
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: t('ali.rs.startedOk', {
          time: res.endsAt ? formatResearchSpan(res.endsAt - Date.now()) : '',
        }),
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Skill konnte nicht ausgebaut werden.' });
    }
  };

  const handleDonateToWarehouse = async (resource: ResourceKey, rawAmount: number) => {
    if (!myAlliance) return;
    const amount = Math.floor(Number(rawAmount) || 0);
    if (!Number.isFinite(amount) || amount < 1) {
      setFeedback({ kind: 'err', text: 'Bitte mindestens 1 Einheit ins Allianz-Lager spenden.' });
      return;
    }
    if (amount > 50000) {
      setFeedback({ kind: 'err', text: 'Maximal 50.000 Einheiten pro Spende möglich.' });
      return;
    }
    const have = Math.floor(Number(resources[resource] || 0));
    if (have < 1) {
      setFeedback({
        kind: 'err',
        text: `Kein ${ALLIANCE_RESOURCE_LABELS[resource]} im Dorf verfügbar.`,
      });
      return;
    }
    const capRoom = Math.max(0, territoryStats.warehouseCapacity - (warehouse[resource] || 0));
    if (capRoom <= 0) {
      setFeedback({
        kind: 'err',
        text: `Das Allianz-Lager für ${ALLIANCE_RESOURCE_LABELS[resource]} ist bereits voll.`,
      });
      return;
    }
    const actualAmount = Math.min(amount, have, capRoom, 50000);
    if (actualAmount < 1) {
      setFeedback({
        kind: 'err',
        text: `Nicht genug ${ALLIANCE_RESOURCE_LABELS[resource]} oder kein Platz im Allianz-Lager.`,
      });
      return;
    }
    setBusyKey(`wh-donate:${resource}`);
    const res = await donateToAllianceWarehouse(resource, actualAmount);
    setBusyKey(null);
    if (res.ok) {
      const credited = Math.max(0, Math.floor(Number(res.donatedAmount ?? actualAmount)));
      setFeedback({
        kind: 'ok',
        text: `${credited.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[resource]} ins Allianz-Lager gespendet (+${res.xpEarned || 0} Spenden-XP).`,
      });
    } else {
      setFeedback({
        kind: 'err',
        text: res.error || 'Spende ins Allianz-Lager fehlgeschlagen.',
      });
    }
  };

  const handleFundSkillFromWarehouse = async (
    skillId: string,
    opts: { resource?: ResourceKey; amount?: number; autoFill?: boolean }
  ) => {
    if (!myAlliance) return;
    setBusyKey(`wh-fund:${skillId}:${opts.autoFill ? 'auto' : opts.resource || 'res'}`);
    const res = await fundAllianceSkillFromWarehouse({ skillId, ...opts });
    setBusyKey(null);
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: `+${res.xpGained || 0} Skill-XP direkt aus dem Allianz-Lager eingezahlt!`,
      });
    } else {
      setFeedback({
        kind: 'err',
        text: res.error || 'Förderung aus dem Allianz-Lager fehlgeschlagen.',
      });
    }
  };

  const handleDismantleHq = async () => {
    if (!confirmDismantleHq) {
      setConfirmDismantleHq(true);
      return;
    }
    setConfirmDismantleHq(false);
    setBusyKey('dismantle-hq');
    const res = await dismantleAllianceHQ();
    setBusyKey(null);
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: 'Allianz-Hauptstützpunkt abgebaut (50 % der Baukosten ins Allianz-Lager erstattet).',
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Hauptstützpunkt konnte nicht abgebaut werden.' });
    }
  };

  const handleUpgradeNest = async () => {
    setBusyKey('upgrade-nest');
    const res = await upgradeAllianceNest();
    setBusyKey(null);
    setFeedback(res.ok ? { kind: 'ok', text: 'Dodonest ausgebaut.' } : { kind: 'err', text: res.error || 'Das Dodonest konnte nicht ausgebaut werden.' });
  };

  const handleStartDodo = async () => {
    setBusyKey('start-dodo');
    const res = await startAllianceDodo();
    setBusyKey(null);
    setFeedback(res.ok ? { kind: 'ok', text: 'Die Dodo-Jagd läuft.' } : { kind: 'err', text: res.error || 'Die Dodo-Jagd konnte nicht gestartet werden.' });
  };

  const handleDismantleTotem = async (totemId: string) => {
    if (confirmDismantleTotemId !== totemId) {
      setConfirmDismantleTotemId(totemId);
      return;
    }
    setConfirmDismantleTotemId(null);
    setBusyKey(`dismantle-totem:${totemId}`);
    const res = await dismantleAllianceTotem(totemId);
    setBusyKey(null);
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: 'Allianz-Totempfahl abgebaut (50 % Baukosten ins Allianz-Lager erstattet).',
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Totempfahl konnte nicht abgebaut werden.' });
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatDraft.trim();
    if (!clean) return;
    setChatDraft('');
    const res = await sendAllianceChat(clean);
    if (!res.ok) {
      setFeedback({ kind: 'err', text: res.error || 'Nachricht konnte nicht gesendet werden.' });
    }
  };

  const handleCreateTradePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myAlliance) return;
    const reqAmount = Math.floor(Number(tradeReqAmountInput) || 0);
    const offerAmount = Math.floor(Number(tradeOfferAmountInput) || 0);
    if (tradeReqResource === tradeOfferResource) {
      setFeedback({
        kind: 'err',
        text: 'Gesuchte und angebotene Ressource müssen unterschiedlich sein.',
      });
      return;
    }
    if (reqAmount < 10 || offerAmount < 10 || reqAmount > 25000 || offerAmount > 25000) {
      setFeedback({
        kind: 'err',
        text: 'Bitte Mengen zwischen 10 und 25.000 Einheiten für Suche und Gebot angeben.',
      });
      return;
    }
    const haveInStorage = Math.floor(Number(resources[tradeOfferResource] || 0));
    if (haveInStorage < offerAmount) {
      setFeedback({
        kind: 'err',
        text: `Nicht genug ${ALLIANCE_RESOURCE_LABELS[tradeOfferResource]} in deinem Dorf-Lagerraum (${haveInStorage.toLocaleString('de-DE')}/${offerAmount.toLocaleString('de-DE')}).`,
      });
      return;
    }
    setBusyKey('trade:post');
    const cleanNote = tradeNoteInput.trim();
    const res = await createAllianceTradePost({
      requestResource: tradeReqResource,
      requestAmount: reqAmount,
      offerResource: tradeOfferResource,
      offerAmount,
      note: cleanNote || undefined,
    });
    setBusyKey(null);

    if (res.ok) {
      setTradeNoteInput('');
      setFeedback({
        kind: 'ok',
        text: `Anfrage gepostet: „Suche ${reqAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[tradeReqResource]}, biete ${offerAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[tradeOfferResource]}“ (${offerAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[tradeOfferResource]} im Handelsforum hinterlegt).`,
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Handelsanfrage konnte nicht veröffentlicht werden.' });
    }
  };

  const handleAcceptTradePost = async (post: AllianceTradePostDTO) => {
    if (!myAlliance || post.status !== 'open') return;
    const haveRequired = Math.floor(Number(resources[post.requestResource] || 0));
    if (haveRequired < post.requestAmount) {
      setFeedback({
        kind: 'err',
        text: `Nicht genug ${ALLIANCE_RESOURCE_LABELS[post.requestResource]} im Lagerraum (${haveRequired.toLocaleString('de-DE')}/${post.requestAmount.toLocaleString('de-DE')}).`,
      });
      return;
    }

    setBusyKey(`trade:accept:${post.postId}`);
    const res = await acceptAllianceTradePost(post.postId);
    setBusyKey(null);

    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: `Direkt aus dem Lagerraum getauscht: −${post.requestAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[post.requestResource]} ⇄ +${post.offerAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[post.offerResource]}!`,
      });
    } else {
      setFeedback({
        kind: 'err',
        text: res.error || 'Tausch fehlgeschlagen.',
      });
    }
  };

  const handleCancelTradePost = async (post: AllianceTradePostDTO) => {
    if (!myAlliance || post.status !== 'open') return;
    setBusyKey(`trade:cancel:${post.postId}`);
    const res = await cancelAllianceTradePost(post.postId);
    setBusyKey(null);

    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text:
          post.creatorUid === session.uid
            ? `Handelsanfrage zurückgezogen (+${post.offerAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[post.offerResource]} zurück in deinen Lagerraum).`
            : 'Handelsanfrage wurde aus dem Forum entfernt.',
      });
    } else {
      setFeedback({
        kind: 'err',
        text: res.error || 'Handelsanfrage konnte nicht zurückgezogen werden.',
      });
    }
  };

  const dashboardTabIds = useMemo(() => dashboardTabs.map((t) => t.id), [dashboardTabs]);

  const handleSelectDashboardTab = (tabId: DashboardTab) => {
    setActiveTab(tabId);
    if (tabId === 'discover') {
      setSearchResults(null);
      void runSearch(searchQuery, onlyOpen, sortBy);
    } else if (tabId === 'create') {
      void searchAlliances({ sort: 'power' });
    } else if (tabId === 'chat') {
      setUnreadChat(0);
    }
  };

  const dashboardSwipe = useTabSwipe({
    tabs: dashboardTabIds,
    activeId: activeTab,
    onSelect: handleSelectDashboardTab,
    enabled: isTabActive,
  });

  if (!mountEl) return null;

  return createPortal(
    <section className="ali-modal alidash-modal is-embedded" aria-label="Allianz-Dashboard">
      {/* Header */}
      <header className="ali-header">
        <div className="ali-header-id">
          <span
            className="ali-crest-lg"
            style={{
              borderColor: myAlliance?.emblemColor || 'rgba(249, 115, 22, 0.6)',
              color: myAlliance?.emblemColor || '#fb923c',
            }}
          >
            {myAlliance ? <AllianceEmblem symbol={myAlliance.emblemSymbol} size={24} /> : 'ALI'}
          </span>
          <div className="ali-header-copy">
            <h2 className="ali-title">
              {myAlliance ? `[${myAlliance.tag}] ${myAlliance.name}` : t('alliance.title')}
            </h2>
            <p className="ali-subtitle">
              {myAlliance
                ? `${t('ali.lvl.level', { level: myAlliance.allianceLevel ?? 1 })} · ${myRankMeta.code} ${myRankMeta.name} · ${t('alliance.tab.members')} ${myAlliance.memberCount}/${myAlliance.memberLimit} · ${t('alliance.tab.skilltree')} ${myAlliance.totalSkillLevels}`
                : t('alliance.subtitleNoAlliance')}
            </p>
          </div>
        </div>
      </header>

      {/* Wisch- & Klickbare Allianz-Reiter */}
      <SwipeableTabStrip
        tabs={dashboardTabs}
        activeId={activeTab}
        onSelect={handleSelectDashboardTab}
        ariaLabel="Allianz-Dashboard Tabs"
        variant="alliance"
      />

            {feedback && (
              <div className={`ali-feedback ${feedback.kind === 'ok' ? 'is-ok' : 'is-err'}`}>
                <span>{feedback.text}</span>
                <button
                  type="button"
                  className="ali-feedback-close"
                  aria-label="Hinweis schließen"
                  onClick={() => setFeedback(null)}
                >
                  ×
                </button>
              </div>
            )}

            <div
              key={activeTab}
              className={`ali-body ali-swipe-pane${dashboardSwipe.isSwiping ? ' is-swiping' : ''}`}
              {...dashboardSwipe.bind()}
              style={
                dashboardSwipe.dragOffsetX !== 0
                  ? { transform: `translate3d(${dashboardSwipe.dragOffsetX}px, 0, 0)` }
                  : undefined
              }
            >
              {/* ==================== TAB 1: MITGLIEDERLISTE & RÄNGE ==================== */}
              {myAlliance && activeTab === 'members' && (
                <AllianceMembersTab
                  myAlliance={myAlliance}
                  myAllianceVolcanoBuffs={myAllianceVolcanoBuffs}
                  sessionUid={session.uid}
                  myRank={myRank}
                  canManageSettings={canManageSettings}
                  editingSettings={editingSettings}
                  noticeDraft={noticeDraft}
                  descDraft={descDraft}
                  openJoinDraft={openJoinDraft}
                  requirementsDraft={requirementsDraft}
                  onRequirementsDraftChange={setRequirementsDraft}
                  applicants={joinRequests.incoming}
                  onDecideRequest={handleDecideRequest}
                  busyKey={busyKey}
                  filteredMembers={filteredMembers}
                  showRankGuide={showRankGuide}
                  memberSearch={memberSearch}
                  rankFilter={rankFilter}
                  confirmTransferUid={confirmTransferUid}
                  confirmKickUid={confirmKickUid}
                  confirmLeave={confirmLeave}
                  onJumpToTerritory={() => {
                    onJumpToTile(
                      myAlliance.territoryCenter.tileX,
                      myAlliance.territoryCenter.tileY
                    );
                    setOpen(false);
                  }}
                  onOpenSettingsEditor={openSettingsEditor}
                  onCloseSettingsEditor={() => setEditingSettings(false)}
                  onNoticeDraftChange={setNoticeDraft}
                  onDescDraftChange={setDescDraft}
                  onOpenJoinDraftChange={setOpenJoinDraft}
                  colorDraft={colorDraft}
                  symbolDraft={symbolDraft}
                  onColorDraftChange={setColorDraft}
                  onSymbolDraftChange={setSymbolDraft}
                  onSaveSettings={handleSaveSettings}
                  onToggleRankGuide={() => setShowRankGuide((v) => !v)}
                  onMemberSearchChange={setMemberSearch}
                  onRankFilterChange={setRankFilter}
                  onRankChange={handleRankChange}
                  onKickMember={handleKick}
                  onLeaveAlliance={handleLeave}
                  onCancelLeave={() => setConfirmLeave(false)}
                />
              )}

              {/* ==================== TAB 1B: ALLIANZ-LAGER, HQ, 25×25 TOTEMPFÄHLE & SAMMELSTELLEN ==================== */}
              {myAlliance && activeTab === 'warehouse' && (
                <AllianceOverviewTab
                  myAlliance={myAlliance}
                  territoryStats={territoryStats}
                  warehouse={warehouse}
                  passiveIncomePerMin={passiveIncomePerMin}
                  resources={resources}
                  donateResource={donateResource}
                  donateAmountInput={donateAmountInput}
                  busyKey={busyKey}
                  myRank={myRank}
                  confirmDismantleHq={confirmDismantleHq}
                  confirmDismantleTotemId={confirmDismantleTotemId}
                  hqMembersOk={hqMembersOk}
                  hqCostOk={hqCostOk}
                  canStartHqBuild={canStartHqBuild}
                  canBuildStructures={canBuildStructures}
                  totemCount={totemCount}
                  totemCostOk={totemCostOk}
                  canStartTotemBuild={canStartTotemBuild}
                  allianceNodes={allianceNodes}
                  myOwnedAllianceNodes={myOwnedAllianceNodes}
                  nearbyFreeAllianceNodes={nearbyFreeAllianceNodes}
                  onDonateResourceChange={setDonateResource}
                  onDonateAmountInputChange={setDonateAmountInput}
                  onDonateToWarehouse={handleDonateToWarehouse}
                  onJumpToTileAndClose={(tileX, tileY) => {
                    onJumpToTile(tileX, tileY);
                    setOpen(false);
                  }}
                  onDismantleHq={handleDismantleHq}
                  onOpenSkillInTree={(skillId) => {
                    setSelectedSkillId(skillId);
                    setActiveTab('skilltree');
                  }}
                  onStartPlacementAndClose={(kind) => {
                    setOpen(false);
                    onStartAlliancePlacement(kind);
                  }}
                  getTroopSnapshot={getRallyTroopSnapshot}
                  onSendBuilders={sendConstructionTroops}
                  onCancelConstruction={cancelConstruction}
                  onDismantleTotem={handleDismantleTotem}
                  onUpgradeNest={handleUpgradeNest}
                />
              )}

              {/* ==================== TAB: ALLIANZ-SUCHE (NUR OHNE ALLIANZ) ==================== */}
              {!myAlliance && activeTab === 'discover' && (
                <div className="ali-stack">
                    <div className="ali-stack">
                      <form
                        className="ali-search-bar"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void runSearch(searchQuery, onlyOpen, sortBy);
                        }}
                      >
                        <input
                          className="ali-input"
                          type="search"
                          maxLength={40}
                          placeholder={t('ali.dash.searchPlaceholder')}
                          value={searchQuery}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setSearchQuery(nextVal);
                            if (nextVal.trim() === '' && searchResults !== null) {
                              setSearchResults(null);
                              void runSearch('', onlyOpen, sortBy);
                            }
                          }}
                        />
                        <button
                          type="submit"
                          className="ali-btn-primary ali-search-btn"
                          disabled={searching}
                        >
                          {searching ? '...' : t('ali.dash.searchBtn')}
                        </button>
                      </form>

                      <div className="ali-filter-row">
                        <label className="ali-checkbox-row">
                          <input
                            type="checkbox"
                            checked={onlyOpen}
                            onChange={(e) => {
                              const next = e.target.checked;
                              setOnlyOpen(next);
                              void runSearch(searchQuery, next, sortBy);
                            }}
                          />
                          <span>{t('ali.dash.onlyOpenCheck')}</span>
                        </label>
                        <div className="ali-sort-group" role="group" aria-label={t('ali.dash.sortPower')}>
                          {(
                            [
                              { id: 'power', label: t('ali.dash.sortPower') },
                              { id: 'members', label: t('ali.dash.sortMembers') },
                              { id: 'newest', label: t('ali.dash.sortNewest') },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              className={`ali-sort-btn${sortBy === opt.id ? ' active' : ''}`}
                              onClick={() => {
                                setSortBy(opt.id);
                                void runSearch(searchQuery, onlyOpen, opt.id);
                              }}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {visibleAlliances.length === 0 ? (
                        <div className="ali-empty-state">
                          {t('ali.dash.noAlliancesFound')}{' '}
                          <button
                            type="button"
                            className="ali-link-btn"
                            onClick={() => setActiveTab('create')}
                          >
                            {t('ali.dash.createFirstLink')}
                          </button>
                        </div>
                      ) : (
                        <div className="ali-directory-list">
                          {visibleAlliances.map((a) => {
                            const action = directoryAction(a, { bonfireLevel, power }, joinRequests, gameNow());
                            const isJoiningThis = busyKey === `join:${a.allianceId}`;

                            return (
                              <article key={a.allianceId} className="ali-dir-card">
                                <div className="ali-dir-main">
                                  <div className="ali-dir-title-row">
                                    <span
                                      className="ali-crest-sm mono"
                                      style={{ borderColor: a.emblemColor, color: a.emblemColor }}
                                    >
                                      <AllianceEmblem symbol={a.emblemSymbol} size={13} />
                                      {a.tag}
                                    </span>
                                    <strong className="ali-dir-name" data-no-i18n>{a.name}</strong>
                                  </div>
                                  <p className="ali-dir-desc" data-no-i18n>{a.description}</p>
                                  <div className="ali-dir-meta mono">
                                    {t('ali.dash.dirMeta', {
                                      leader: a.leaderTribeName,
                                      count: a.memberCount,
                                      limit: a.memberLimit,
                                      power: a.totalPower.toLocaleString('de-DE'),
                                      skills: a.totalSkillLevels,
                                    })}
                                  </div>
                                  <RequirementLine requirements={a} village={{ bonfireLevel, power }} />
                                </div>
                                <div className="ali-dir-actions">
                                  {action.kind === 'join' ? (
                                    <button
                                      type="button"
                                      className="ali-btn-primary ali-btn-compact"
                                      disabled={busyKey !== null}
                                      onClick={() => void handleJoin(a.allianceId)}
                                    >
                                      {isJoiningThis ? t('ali.dash.joiningBtn') : t('ali.dash.joinBtn')}
                                    </button>
                                  ) : action.kind === 'request' ? (
                                    <button
                                      type="button"
                                      className="ali-btn-primary ali-btn-compact"
                                      disabled={busyKey !== null}
                                      onClick={() => void handleJoinRequest(a, 'send')}
                                    >
                                      {t('ali.join.request')}
                                    </button>
                                  ) : action.kind === 'locked' ? (
                                    <button type="button" className="ali-btn-primary ali-btn-compact" disabled>
                                      {t('ali.join.locked')}
                                    </button>
                                  ) : (
                                    <span className="ali-dir-status">
                                      {action.kind === 'full'
                                        ? t('ali.dash.fullStatus')
                                        : action.kind === 'asked'
                                          ? t('ali.join.asked')
                                          : action.kind === 'rejected'
                                            ? t('ali.join.rejected', { hours: action.hours })
                                            : t('ali.join.limit', { count: JOIN_RULES.maxPerPlayer })}
                                    </span>
                                  )}
                                  {action.kind === 'asked' && (
                                    <button
                                      type="button"
                                      className="ali-btn-subtle ali-btn-compact"
                                      disabled={busyKey !== null}
                                      onClick={() => void handleJoinRequest(a, 'withdraw')}
                                    >
                                      {t('ali.join.withdraw')}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="ali-btn-subtle ali-btn-compact"
                                    onClick={() => {
                                      onJumpToTile(a.territoryCenter.tileX, a.territoryCenter.tileY);
                                      setOpen(false);
                                    }}
                                  >
                                    {t('ali.ov.mapBtn')}
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                </div>
              )}

              {/* ==================== TAB: NEUE ALLIANZ GRÜNDEN (NUR OHNE ALLIANZ) ==================== */}
              {!myAlliance && activeTab === 'create' && (
                <div className="ali-stack">
                    <form className="ali-form ali-stack" onSubmit={handleCreateSubmit}>
                      <div className="ali-create-note">
                        {t('ali.dash.createNote')}
                      </div>

                      <div className="ali-form-grid">
                        <label className="ali-field">
                          <span>{t('ali.dash.nameLabel')}</span>
                          <input
                            className="ali-input"
                            type="text"
                            required
                            minLength={3}
                            maxLength={32}
                            placeholder={t('ali.dash.namePlaceholder')}
                            value={createName}
                            aria-invalid={Boolean(createNameError)}
                            onChange={(e) => handleCreateNameChange(e.target.value)}
                            onBlur={() => {
                              if (createName.trim().length > 0) {
                                setCreateNameError(validateCreateName(createName));
                              }
                            }}
                          />
                          {createNameError && (
                            <span className="text-[11px] font-medium text-red-400">
                              {createNameError}
                            </span>
                          )}
                        </label>
                        <label className="ali-field">
                          <span>{t('ali.dash.tagLabel')}</span>
                          <input
                            className="ali-input mono"
                            type="text"
                            required
                            minLength={3}
                            maxLength={3}
                            pattern="[A-Z]{3}"
                            placeholder="ZOO"
                            value={createTag}
                            aria-invalid={Boolean(createTagError)}
                            onChange={(e) => handleCreateTagChange(e.target.value)}
                            onBlur={() => {
                              if (createTag.length > 0) {
                                setCreateTagError(validateCreateTag(createTag));
                              }
                            }}
                          />
                          {createTagError && (
                            <span className="text-[11px] font-medium text-red-400">
                              {createTagError}
                            </span>
                          )}
                        </label>
                      </div>

                      <label className="ali-field">
                        <span>{t('ali.dash.descLabel')}</span>
                        <textarea
                          className="ali-textarea"
                          rows={2}
                          maxLength={160}
                          placeholder={t('ali.dash.descPlaceholder')}
                          value={createDesc}
                          onChange={(e) => setCreateDesc(e.target.value)}
                        />
                      </label>

                      <EmblemPicker symbol={createSymbol} color={createColor} onSymbolChange={setCreateSymbol} onColorChange={setCreateColor} />

                      <label className="ali-checkbox-row">
                        <input
                          type="checkbox"
                          checked={createOpenJoin}
                          onChange={(e) => setCreateOpenJoin(e.target.checked)}
                        />
                        <span>{t('ali.dash.openJoinCheck')}</span>
                      </label>
                      <RequirementFields value={createRequirements} onChange={setCreateRequirements} />

                      <div className="ali-rank-preview">
                        <span className="ali-rank-preview-title">{t('ali.dash.ranksPreviewTitle')}</span>
                        <span className="ali-rank-preview-line">
                          {t('ali.dash.ranksPreviewList')}
                        </span>
                      </div>

                      <button
                        type="submit"
                        className="ali-btn-primary"
                        disabled={busyKey === 'create'}
                      >
                        {busyKey === 'create'
                          ? t('ali.dash.creatingBtn')
                          : t('ali.dash.createSubmitBtn')}
                      </button>
                    </form>
                </div>
              )}

              {/* ==================== TAB 3: VISUELLER ALLIANZ-SKILLBAUM (NUR MIT ALLIANZ) ==================== */}
              {myAlliance && activeTab === 'skilltree' && (
                <AllianceSkillTreeTab
                  myAlliance={myAlliance}
                  resources={resources}
                  warehouse={warehouse}
                  territoryStats={territoryStats}
                  totemCount={totemCount}
                  skillBranchView={skillBranchView}
                  skillsByBranch={skillsByBranch}
                  visibleSkillBranches={visibleSkillBranches}
                  selectedSkillDef={selectedSkillDef}
                  selectedSkillState={selectedSkillState}
                  selectedSkillPre={selectedSkillPre}
                  selectedSkillIsMax={selectedSkillIsMax}
                  selectedSkillReqXp={selectedSkillReqXp}
                  selectedSkillPct={selectedSkillPct}
                  selectedSkillReady={selectedSkillReady}
                  canUpgradeSkills={canUpgradeSkills}
                  canSpendWarehouse={canSpendWarehouse}
                  canMarkPriority={canMarkPriority}
                  busyKey={busyKey}
                  skillInspectorRef={skillInspectorRef}
                  renderSkillGlyph={renderSkillGlyph}
                  onSelectBranchView={setSkillBranchView}
                  onSelectSkillId={setSelectedSkillId}
                  onOpenDiscoverTab={() => setActiveTab('discover')}
                  onOpenWarehouseTab={() => setActiveTab('warehouse')}
                  onUpgradeSkill={handleUpgradeSkill}
                  onDonateSkill={handleDonateSkill}
                  onFundSkillFromWarehouse={handleFundSkillFromWarehouse}
                  onSetPrioritySkill={handleSetPrioritySkill}
                  onResearchDue={() => void refreshMyAlliance()}
                />
              )}

              {/* ==================== TAB: ALLIANZ-HANDELSFORUM ==================== */}
              {myAlliance && activeTab === 'tradeforum' && (
                <div className="ali-stack ali-tradeforum-wrap">
                  {/* Dein aktueller Dorf-Lagerraum */}
                  <div className="ali-section ali-tradeforum-storage-card">
                    <div className="ali-section-head">
                      <div>
                        <h3 className="ali-section-title">{t('ali.trade.storageTitle')}</h3>
                        <p className="ali-section-sub">{t('ali.trade.storageSub')}</p>
                      </div>
                      <span className="ali-tradeforum-badge mono">
                        {t('ali.trade.openCountBadge', { count: openTradePostsTotalCount })}
                      </span>
                    </div>
                    <div className="ali-tradeforum-storage-grid">
                      {RESOURCE_KEYS.map((rk) => {
                        const stock = Math.floor(Number(resources[rk] || 0));
                        return (
                          <div key={rk} className={`ali-tradeforum-storage-cell is-${rk}`}>
                            <span className="ali-tradeforum-storage-label">
                              {ALLIANCE_RESOURCE_LABELS[rk]}
                            </span>
                            <strong className="ali-tradeforum-storage-val mono">
                              {stock.toLocaleString('de-DE')}
                            </strong>
                            <span className="ali-tradeforum-storage-sub">
                              {t('ali.trade.inStorage')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Neue Anfrage im Allianz-Handelsforum posten */}
                  <div className="ali-section ali-tradeforum-composer">
                    <div className="ali-section-head">
                      <h3 className="ali-section-title">{t('ali.trade.postNewTitle')}</h3>
                      <span className="ali-inline-meta">{t('ali.trade.instantEscrowMeta')}</span>
                    </div>

                    <div className="ali-tradeforum-presets" role="group" aria-label={t('ali.trade.postNewTitle')}>
                      {TRADE_FORUM_PRESETS.map((preset, idx) => {
                        const presetLabel = t('ali.trade.headlineTpl', {
                          reqAmt: preset.requestAmount,
                          reqRes: ALLIANCE_RESOURCE_LABELS[preset.requestResource],
                          offAmt: preset.offerAmount,
                          offRes: ALLIANCE_RESOURCE_LABELS[preset.offerResource],
                        });
                        return (
                          <button
                            key={idx}
                            type="button"
                            className="ali-tradeforum-preset-chip"
                            onClick={() => {
                              setTradeReqResource(preset.requestResource);
                              setTradeReqAmountInput(String(preset.requestAmount));
                              setTradeOfferResource(preset.offerResource);
                              setTradeOfferAmountInput(String(preset.offerAmount));
                              setTradeNoteInput(presetLabel);
                            }}
                          >
                            {presetLabel}
                          </button>
                        );
                      })}
                    </div>

                    <form className="ali-tradeforum-form" onSubmit={handleCreateTradePost}>
                      <div className="ali-tradeforum-dual">
                        {/* SUCHE */}
                        <div className="ali-tradeforum-side is-request">
                          <span className="ali-tradeforum-side-kicker">
                            {t('ali.trade.requestKicker')}
                          </span>
                          <div className="ali-tradeforum-res-pills">
                            {RESOURCE_KEYS.map((rk) => (
                              <button
                                key={rk}
                                type="button"
                                className={`ali-tradeforum-res-pill${
                                  tradeReqResource === rk ? ' active' : ''
                                }`}
                                onClick={() => {
                                  setTradeReqResource(rk);
                                  if (tradeOfferResource === rk) {
                                    const alt = RESOURCE_KEYS.find((k) => k !== rk) || 'wood';
                                    setTradeOfferResource(alt);
                                  }
                                }}
                              >
                                {ALLIANCE_RESOURCE_LABELS[rk]}
                              </button>
                            ))}
                          </div>
                          <div className="ali-tradeforum-amount-row">
                            <input
                              type="number"
                              className="ali-input mono"
                              min={10}
                              max={25000}
                              step={10}
                              value={tradeReqAmountInput}
                              onChange={(e) => setTradeReqAmountInput(e.target.value)}
                              aria-label={t('ali.trade.requestKicker')}
                            />
                            <div className="ali-tradeforum-quick-amts">
                              {[250, 500, 1000].map((amt) => (
                                <button
                                  key={amt}
                                  type="button"
                                  className="ali-btn-subtle ali-btn-xs mono"
                                  onClick={() => setTradeReqAmountInput(String(amt))}
                                >
                                  {amt.toLocaleString('de-DE')}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="ali-tradeforum-swap-divider" aria-hidden="true">
                          <span>⇄</span>
                        </div>

                        {/* BIETE */}
                        <div className="ali-tradeforum-side is-offer">
                          <div className="ali-tradeforum-side-top">
                            <span className="ali-tradeforum-side-kicker">
                              {t('ali.trade.offerKicker')}
                            </span>
                            <span className="ali-tradeforum-avail mono">
                              {t('ali.trade.available', {
                                amount: Math.floor(
                                  Number(resources[tradeOfferResource] || 0)
                                ).toLocaleString('de-DE'),
                              })}
                            </span>
                          </div>
                          <div className="ali-tradeforum-res-pills">
                            {RESOURCE_KEYS.map((rk) => (
                              <button
                                key={rk}
                                type="button"
                                className={`ali-tradeforum-res-pill${
                                  tradeOfferResource === rk ? ' active' : ''
                                }`}
                                onClick={() => {
                                  setTradeOfferResource(rk);
                                  if (tradeReqResource === rk) {
                                    const alt = RESOURCE_KEYS.find((k) => k !== rk) || 'stone';
                                    setTradeReqResource(alt);
                                  }
                                }}
                              >
                                {ALLIANCE_RESOURCE_LABELS[rk]}
                              </button>
                            ))}
                          </div>
                          <div className="ali-tradeforum-amount-row">
                            <input
                              type="number"
                              className="ali-input mono"
                              min={10}
                              max={25000}
                              step={10}
                              value={tradeOfferAmountInput}
                              onChange={(e) => setTradeOfferAmountInput(e.target.value)}
                              aria-label={t('ali.trade.offerKicker')}
                            />
                            <div className="ali-tradeforum-quick-amts">
                              {[250, 500, 1000].map((amt) => (
                                <button
                                  key={amt}
                                  type="button"
                                  className="ali-btn-subtle ali-btn-xs mono"
                                  onClick={() => setTradeOfferAmountInput(String(amt))}
                                >
                                  {amt.toLocaleString('de-DE')}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="ali-tradeforum-composer-foot">
                        <input
                          type="text"
                          className="ali-input"
                          maxLength={120}
                          placeholder={t('ali.trade.notePlaceholder', {
                            reqAmt: tradeReqAmountInput || 500,
                            reqRes: ALLIANCE_RESOURCE_LABELS[tradeReqResource],
                            offAmt: tradeOfferAmountInput || 500,
                            offRes: ALLIANCE_RESOURCE_LABELS[tradeOfferResource],
                          })}
                          value={tradeNoteInput}
                          onChange={(e) => setTradeNoteInput(e.target.value)}
                        />
                        <div className="ali-tradeforum-submit-bar">
                          <span className="ali-tradeforum-preview">
                            {t('ali.trade.previewLabel')}{' '}
                            <strong>
                              „
                              {t('ali.trade.headlineTpl', {
                                reqAmt: Math.max(0, Math.floor(Number(tradeReqAmountInput) || 0)),
                                reqRes: ALLIANCE_RESOURCE_LABELS[tradeReqResource],
                                offAmt: Math.max(0, Math.floor(Number(tradeOfferAmountInput) || 0)),
                                offRes: ALLIANCE_RESOURCE_LABELS[tradeOfferResource],
                              })}
                              “
                            </strong>
                          </span>
                          <button
                            type="submit"
                            className="ali-btn-primary"
                            disabled={
                              busyKey === 'trade:post' ||
                              tradeReqResource === tradeOfferResource ||
                              Math.floor(Number(resources[tradeOfferResource] || 0)) <
                                Math.max(10, Math.floor(Number(tradeOfferAmountInput) || 0))
                            }
                          >
                            {busyKey === 'trade:post'
                              ? t('ali.trade.postingBtn')
                              : t('ali.trade.postSubmitBtn')}
                          </button>
                        </div>
                      </div>
                    </form>
                  </div>

                  {/* Offene Handelsanfragen */}
                  <div className="ali-section">
                    <div className="ali-section-head">
                      <div>
                        <h3 className="ali-section-title">
                          {t('ali.trade.openRequestsTitle', { count: openTradePosts.length })}
                        </h3>
                        <p className="ali-section-sub">{t('ali.trade.openRequestsSub')}</p>
                      </div>
                    </div>

                    <div className="ali-activity-filters" role="group" aria-label={t('ali.trade.filterAll')}>
                      <button
                        type="button"
                        className={`ali-activity-filter-btn${
                          tradeFilterResource === 'all' ? ' active' : ''
                        }`}
                        onClick={() => setTradeFilterResource('all')}
                      >
                        <span>{t('ali.trade.filterAll')}</span>
                        <span className="mono">{openTradePostsTotalCount}</span>
                      </button>
                      {RESOURCE_KEYS.map((rk) => {
                        const cnt = allTradePosts.filter(
                          (p) => p.status === 'open' && p.requestResource === rk
                        ).length;
                        return (
                          <button
                            key={rk}
                            type="button"
                            className={`ali-activity-filter-btn${
                              tradeFilterResource === rk ? ' active' : ''
                            }`}
                            onClick={() => setTradeFilterResource(rk)}
                          >
                            <span>
                              {t('ali.trade.filterWant', { res: ALLIANCE_RESOURCE_LABELS[rk] })}
                            </span>
                            <span className="mono">{cnt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {openTradePosts.length === 0 ? (
                      <div className="ali-empty-state">{t('ali.trade.emptyOpen')}</div>
                    ) : (
                      <div className="ali-tradeforum-list">
                        {openTradePosts.map((post) => {
                          const rMeta = ALLIANCE_RANKS[post.creatorRank] || ALLIANCE_RANKS[2];
                          const myStockForRequest = Math.floor(
                            Number(resources[post.requestResource] || 0)
                          );
                          const canAffordSwap = myStockForRequest >= post.requestAmount;
                          const isMine = post.creatorUid === session.uid;
                          // Eigene Anfrage oder die des eigenen anderen Charakters: nicht annehmbar, also kein Knopf
                          const isOwnAccount = isSameAccount(post.creatorUid, session.uid);
                          const headline = t('ali.trade.headlineTpl', {
                            reqAmt: post.requestAmount.toLocaleString('de-DE'),
                            reqRes: ALLIANCE_RESOURCE_LABELS[post.requestResource],
                            offAmt: post.offerAmount.toLocaleString('de-DE'),
                            offRes: ALLIANCE_RESOURCE_LABELS[post.offerResource],
                          });

                          return (
                            <article
                              key={post.postId}
                              className={`ali-tradeforum-card${canAffordSwap ? ' is-ready' : ' is-short'}`}
                            >
                              <div className="ali-tradeforum-card-top">
                                <div className="ali-tradeforum-author">
                                  <strong className="ali-tradeforum-tribe">
                                    {post.creatorTribeName}
                                  </strong>
                                  <span
                                    className="ali-rank-badge mono"
                                    style={{
                                      color: rMeta.color,
                                      borderColor: `${rMeta.color}55`,
                                    }}
                                  >
                                    {rMeta.code} · {rMeta.name}
                                  </span>
                                  {isMine && (
                                    <span className="ali-tradeforum-mine-tag">
                                      {t('ali.trade.yourRequestTag')}
                                    </span>
                                  )}
                                  {isOwnAccount && !isMine && (
                                    <span className="ali-tradeforum-mine-tag">Dein anderer Charakter</span>
                                  )}
                                </div>
                                <span className="ali-activity-time mono">
                                  {formatActivityTimestamp(post.createdAt, t)}
                                </span>
                              </div>

                              <div className="ali-tradeforum-headline">„{headline}“</div>
                              {post.note && post.note !== headline && (
                                <p className="ali-tradeforum-note">{post.note}</p>
                              )}

                              <div className="ali-tradeforum-exchange-row">
                                <div className="ali-tradeforum-box is-give">
                                  <span className="ali-tradeforum-box-label">
                                    {t('ali.trade.youGiveLabel')}
                                  </span>
                                  <strong className="ali-tradeforum-box-val mono">
                                    −{post.requestAmount.toLocaleString('de-DE')}{' '}
                                    {ALLIANCE_RESOURCE_LABELS[post.requestResource]}
                                  </strong>
                                  <span
                                    className={`ali-tradeforum-box-stock mono ${
                                      canAffordSwap ? 'is-ok' : 'is-lack'
                                    }`}
                                  >
                                    {t('ali.trade.inYourStorage', {
                                      amount: myStockForRequest.toLocaleString('de-DE'),
                                      res: ALLIANCE_RESOURCE_LABELS[post.requestResource],
                                    })}
                                  </span>
                                </div>

                                <div className="ali-tradeforum-arrow" aria-hidden="true">
                                  ⇄
                                </div>

                                <div className="ali-tradeforum-box is-get">
                                  <span className="ali-tradeforum-box-label">
                                    {t('ali.trade.youGetLabel')}
                                  </span>
                                  <strong className="ali-tradeforum-box-val mono">
                                    +{post.offerAmount.toLocaleString('de-DE')}{' '}
                                    {ALLIANCE_RESOURCE_LABELS[post.offerResource]}
                                  </strong>
                                  <span className="ali-tradeforum-box-stock mono">
                                    {t('ali.trade.instantCreditHint')}
                                  </span>
                                </div>
                              </div>

                              <div className="ali-tradeforum-actions">
                                {!isOwnAccount && (
                                <button
                                  type="button"
                                  className="ali-btn-primary ali-tradeforum-swap-btn"
                                  disabled={!canAffordSwap || busyKey !== null}
                                  onClick={() => void handleAcceptTradePost(post)}
                                >
                                  {busyKey === `trade:accept:${post.postId}`
                                    ? t('ali.trade.swappingBtn')
                                    : canAffordSwap
                                    ? t('ali.trade.swapFromStorageBtn', {
                                        reqAmt: post.requestAmount,
                                        reqRes: ALLIANCE_RESOURCE_LABELS[post.requestResource],
                                        offAmt: post.offerAmount,
                                        offRes: ALLIANCE_RESOURCE_LABELS[post.offerResource],
                                      })
                                    : t('ali.trade.notEnoughInStorageBtn', {
                                        res: ALLIANCE_RESOURCE_LABELS[post.requestResource],
                                        have: myStockForRequest,
                                        need: post.requestAmount,
                                      })}
                                </button>
                                )}

                                {(isMine || myRank >= 4) && (
                                  <button
                                    type="button"
                                    className="ali-btn-subtle"
                                    disabled={busyKey !== null}
                                    onClick={() => void handleCancelTradePost(post)}
                                  >
                                    {isMine
                                      ? t('ali.trade.withdrawRefundBtn')
                                      : t('ali.trade.removeBtn')}
                                  </button>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Abgeschlossene Allianz-Tauschgeschäfte */}
                  {completedTradePosts.length > 0 && (
                    <div className="ali-section">
                      <div className="ali-section-head">
                        <h3 className="ali-section-title">
                          {t('ali.trade.recentTitle', { count: completedTradePosts.length })}
                        </h3>
                      </div>
                      <div className="ali-tradeforum-history">
                        {completedTradePosts.map((post) => (
                          <div key={post.postId} className="ali-tradeforum-history-row">
                            <div className="ali-tradeforum-history-main">
                              <strong data-no-i18n>{post.acceptedByTribeName || t('alliance.tab.members')}</strong>{' '}
                              {t('ali.trade.fulfilledText')}{' '}
                              <strong data-no-i18n>{post.creatorTribeName}</strong>:{' '}
                              <span className="mono">
                                {post.requestAmount.toLocaleString('de-DE')}{' '}
                                {ALLIANCE_RESOURCE_LABELS[post.requestResource]} ⇄{' '}
                                {post.offerAmount.toLocaleString('de-DE')}{' '}
                                {ALLIANCE_RESOURCE_LABELS[post.offerResource]}
                              </span>
                            </div>
                            <span className="ali-activity-time mono">
                              {formatActivityTimestamp(post.completedAt || post.createdAt, t)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ==================== TAB: AKTIVITÄTEN-LOGBUCH ==================== */}
              {myAlliance && activeTab === 'activity' && (
                <div className="ali-activity-wrap">
                  <div className="ali-activity-head">
                    <div>
                      <h3 className="ali-section-title">{t('ali.act.logTitle')}</h3>
                      <p className="ali-section-sub">{t('ali.act.logSub')}</p>
                    </div>
                  </div>

                  <div className="ali-activity-filters" role="group" aria-label={t('ali.act.logTitle')}>
                    {(
                      [
                        { id: 'all', label: t('ali.act.catAll') },
                        { id: 'donation', label: t('ali.act.catDonation') },
                        { id: 'member', label: t('ali.act.catMember') },
                        { id: 'project', label: t('ali.act.catProject') },
                        { id: 'territory', label: t('ali.act.catTerritory') },
                      ] as Array<{ id: ActivityFilter; label: string }>
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`ali-activity-filter-btn${activityFilter === f.id ? ' active' : ''}`}
                        onClick={() => setActivityFilter(f.id)}
                      >
                        <span>{f.label}</span>
                        <span className="mono">{activityCounts[f.id]}</span>
                      </button>
                    ))}
                  </div>

                  {filteredActivities.length === 0 ? (
                    <div className="ali-empty-state">{t('ali.act.emptyLog')}</div>
                  ) : (
                    <ol className="ali-activity-timeline">
                      {filteredActivities.map((entry) => {
                        const meta = ACTIVITY_CATEGORY_META[entry.category] || ACTIVITY_CATEGORY_META.project;
                        return (
                          <li key={entry.activityId} className="ali-activity-item">
                            <span
                              className="ali-activity-icon"
                              style={{
                                color: meta.color,
                                background: meta.bg,
                                borderColor: meta.border,
                              }}
                            >
                              {renderActivityGlyph(entry.category)}
                            </span>
                            <div className="ali-activity-content">
                              <div className="ali-activity-top">
                                <span className="ali-activity-title">{entry.title}</span>
                                <span className="ali-activity-time mono">
                                  {formatActivityTimestamp(entry.createdAt, t)}
                                </span>
                              </div>
                              <p className="ali-activity-detail">{entry.detail}</p>
                              <div className="ali-activity-meta">
                                <span
                                  className="ali-activity-cat"
                                  style={{
                                    color: meta.color,
                                    borderColor: meta.border,
                                  }}
                                >
                                  {t(meta.labelKey)}
                                </span>
                                <span className="ali-activity-actor">{entry.actorName}</span>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              )}

              {/* ==================== TAB: ALLIANZ-RALLIES ==================== */}
              {myAlliance && activeTab === 'rallies' && (
                <div className="ali-section-body" style={{ padding: '4px 0 18px' }}>
                  <DodoEventCard
                    alliance={myAlliance}
                    myUid={session.uid}
                    myRank={myRank}
                    nowMs={rallyNowMs}
                    busy={busyKey === 'start-dodo'}
                    rallies={rallies}
                    getTroopSnapshot={getRallyTroopSnapshot}
                    onStart={handleStartDodo}
                    onJumpToTile={onJumpToTile}
                    onStartRally={onStartRally}
                  />
                  <RallyPanel
                    rallies={rallies}
                    playerId={session.uid}
                    nowMs={rallyNowMs}
                    busyId={rallyBusyId}
                    feedback={rallyFeedback}
                    onClearFeedback={onClearRallyFeedback}
                    getTroopSnapshot={getRallyTroopSnapshot}
                    onJumpToTile={onJumpToTile}
                    onStartRally={onStartRally}
                    onJoinRally={onJoinRally}
                    onClaimRally={onClaimRally}
                    rank={myRank}
                    onKick={onKickFromRally}
                  />
                </div>
              )}

              {/* ==================== TAB 4: PRIVATER ALLIANZ-CHAT ==================== */}
              {myAlliance && activeTab === 'chat' && (
                <div className="ali-chat-wrap">
                  <div className="ali-chat-list" ref={chatListRef}>
                    {allianceChat.length === 0 ? (
                      <div className="ali-empty-state">
                        {t('ali.chat.empty', { tag: myAlliance.tag })}
                      </div>
                    ) : (
                      allianceChat.map((m) => {
                        const isMine = m.uid === session.uid;
                        const rMeta = ALLIANCE_RANKS[m.rank] || ALLIANCE_RANKS[1];
                        const dt = new Date(m.createdAt || gameNow());
                        const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
                          dt.getMinutes()
                        ).padStart(2, '0')}`;
                        const sharedReport = extractSharedReportFromChatMessage(m);
                        return (
                          <div
                            key={m.messageId}
                            className={`ali-chat-msg${isMine ? ' is-mine' : ''}${
                              m.isSystem ? ' is-system' : ''
                            }`}
                          >
                            <div className="ali-chat-meta">
                              <span className="ali-chat-sender">
                                {!m.isSystem && <PlayerAvatar avatar={chatAuthors.avatars[m.uid]} name={m.tribeName || '?'} size={40} />}
                                {!m.isSystem && <VipBadge level={chatAuthors.vip[m.uid]} />}
                                <span data-no-i18n={m.isSystem ? undefined : true}>{m.tribeName}</span>
                                {!m.isSystem && (
                                  <span
                                    className="ali-chat-rank mono"
                                    style={{ color: rMeta.color }}
                                  >
                                    {' '}
                                    · {rMeta.code} {rMeta.name}
                                  </span>
                                )}
                              </span>
                              <span className="ali-chat-time mono">{timeStr}</span>
                            </div>
                            {sharedReport ? (
                              <ChatSharedReportCard
                                report={sharedReport}
                                onJumpToCoordinates={onJumpToTile}
                              />
                            ) : (
                              <div className="ali-chat-text" data-no-i18n={m.isSystem ? undefined : true}>{m.text}</div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                  <form className="ali-chat-form" onSubmit={handleSendChat} autoComplete="off">
                    <input
                      className="ali-input"
                      type="text"
                      maxLength={240}
                      placeholder={t('ali.chat.placeholder', {
                        tag: myAlliance.tag,
                        name: myAlliance.name,
                      })}
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                    />
                    <button type="submit" className="ali-btn-primary ali-chat-send-btn">
                      {t('ali.chat.sendBtn')}
                    </button>
                  </form>
                </div>
              )}
            </div>
    </section>,
    mountEl
  );
};
