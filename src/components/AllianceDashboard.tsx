import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMultiplayer } from '../hooks/useMultiplayer';
import type { ResourceStock } from '../game/gameRuntime';
import type {
  AllianceActivityCategory,
  AllianceRank,
  AllianceSummaryDTO,
  AllianceTradePostDTO,
  ResourceKey,
} from '../shared/apiTypes';
import {
  ALLIANCE_CONTRIBUTION_PACKS,
  ALLIANCE_EMBLEM_COLORS,
  ALLIANCE_HQ_BUILD_COST,
  ALLIANCE_HQ_MIN_MEMBERS,
  ALLIANCE_RANK_LIST,
  ALLIANCE_RANKS,
  ALLIANCE_RESOURCE_LABELS,
  ALLIANCE_SKILL_BRANCHES,
  ALLIANCE_SKILL_MAP,
  ALLIANCE_SKILLS,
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
  computeAllianceTerritoryStats,
  createEmptyWarehouse,
  getSkillXpRequiredForNextLevel,
  hasWarehouseResources,
  isSkillPrerequisiteMet,
  isTileInside15x15Field,
  type AllianceSkillBranch,
  type AllianceSkillDefinition,
} from '../shared/allianceConfig';
import { computeVolcanoAllianceBuffs } from '../shared/volcanoBuffs';
import { SwipeableTabStrip, type SwipeableTabItem } from './SwipeableTabStrip';
import { useTabSwipe } from '../hooks/useTabSwipe';

const RESOURCE_KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

export interface AllianceDashboardProps {
  isTabActive: boolean;
  bonfireLevel: number;
  power: number;
  homeTile: { x: number; y: number };
  resources: ResourceStock;
  onJumpToTile: (tileX: number, tileY: number) => void;
  onSpendResources: (cost: Partial<ResourceStock>) => boolean;
  onRefundResources: (refund: Partial<ResourceStock>) => void;
  onStartAlliancePlacement: (kind: 'hq' | 'totem') => void;
}

type DashboardTab =
  | 'members'
  | 'warehouse'
  | 'tradeforum'
  | 'activity'
  | 'discover'
  | 'skilltree'
  | 'chat';
type DiscoverMode = 'search' | 'create';
type ActivityFilter = 'all' | AllianceActivityCategory;

const TRADE_FORUM_PRESETS: Array<{
  label: string;
  requestResource: ResourceKey;
  requestAmount: number;
  offerResource: ResourceKey;
  offerAmount: number;
  note: string;
}> = [
  {
    label: 'Suche 500 Stein, biete 500 Holz',
    requestResource: 'stone',
    requestAmount: 500,
    offerResource: 'wood',
    offerAmount: 500,
    note: 'Suche 500 Stein, biete 500 Holz direkt ab Lager!',
  },
  {
    label: 'Suche 500 Holz, biete 500 Stein',
    requestResource: 'wood',
    requestAmount: 500,
    offerResource: 'stone',
    offerAmount: 500,
    note: 'Suche 500 Holz, biete 500 Stein direkt ab Lager!',
  },
  {
    label: 'Suche 300 Fleisch, biete 300 Holz',
    requestResource: 'meat',
    requestAmount: 300,
    offerResource: 'wood',
    offerAmount: 300,
    note: 'Suche 300 Fleisch für Truppen, biete 300 Holz.',
  },
  {
    label: 'Suche 200 Fell, biete 300 Stein',
    requestResource: 'fur',
    requestAmount: 200,
    offerResource: 'stone',
    offerAmount: 300,
    note: 'Suche 200 Fell für Ausrüstung, biete 300 Stein.',
  },
];

const ACTIVITY_CATEGORY_META: Record<
  AllianceActivityCategory,
  { label: string; color: string; bg: string; border: string }
> = {
  donation: {
    label: 'Spende',
    color: '#fbbf24',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.36)',
  },
  member: {
    label: 'Mitglieder',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.36)',
  },
  project: {
    label: 'Projekt',
    color: '#4ade80',
    bg: 'rgba(34, 197, 94, 0.14)',
    border: 'rgba(34, 197, 94, 0.36)',
  },
  territory: {
    label: 'Gebiet',
    color: '#fb923c',
    bg: 'rgba(249, 115, 22, 0.16)',
    border: 'rgba(249, 115, 22, 0.4)',
  },
};

function formatActivityTimestamp(ts: number): string {
  const dt = new Date(ts || Date.now());
  const now = new Date();
  const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  const isSameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();
  if (isSameDay) return `Heute · ${timeStr}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const isYesterday =
    dt.getFullYear() === yesterday.getFullYear() &&
    dt.getMonth() === yesterday.getMonth() &&
    dt.getDate() === yesterday.getDate();
  if (isYesterday) return `Gestern · ${timeStr}`;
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
  onSpendResources,
  onRefundResources,
  onStartAlliancePlacement,
}) => {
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
    dismantleAllianceTotem,
    createAllianceTradePost,
    acceptAllianceTradePost,
    cancelAllianceTradePost,
  } = useMultiplayer();

  const open = isTabActive;
  const setOpen = (_next: boolean) => {};
  const [mountEl, setMountEl] = useState<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>(myAlliance ? 'members' : 'discover');
  const [discoverMode, setDiscoverMode] = useState<DiscoverMode>('search');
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
  const [localTradePosts, setLocalTradePosts] = useState<AllianceTradePostDTO[]>([]);

  // Search directory state
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'power' | 'members' | 'newest'>('power');
  const [searchResults, setSearchResults] = useState<AllianceSummaryDTO[] | null>(null);
  const [searching, setSearching] = useState(false);

  // Create form state
  const [createName, setCreateName] = useState('');
  const [createTag, setCreateTag] = useState('');
  const [createDesc, setCreateDesc] = useState('');
  const [createColor, setCreateColor] = useState(ALLIANCE_EMBLEM_COLORS[0].hex);
  const [createOpenJoin, setCreateOpenJoin] = useState(true);

  // Settings edit state (R5 / R4)
  const [editingSettings, setEditingSettings] = useState(false);
  const [noticeDraft, setNoticeDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [openJoinDraft, setOpenJoinDraft] = useState(true);

  // Private Alliance Chat state
  const [chatDraft, setChatDraft] = useState('');
  const [unreadChat, setUnreadChat] = useState(0);
  const lastSeenMsgRef = useRef<string | null>(null);
  const chatInitRef = useRef(false);
  const chatListRef = useRef<HTMLDivElement | null>(null);

  // Action feedback & inline confirmations
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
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
    () => computeAllianceTerritoryStats(myAlliance?.skills),
    [myAlliance?.skills]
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

  // Adjust tab when membership changes
  useEffect(() => {
    if (!myAlliance) {
      if (
        activeTab === 'chat' ||
        activeTab === 'warehouse' ||
        activeTab === 'tradeforum' ||
        activeTab === 'activity'
      ) {
        setActiveTab('discover');
      }
      setConfirmLeave(false);
      setConfirmDismantleHq(false);
      setConfirmDismantleTotemId(null);
      setEditingSettings(false);
    }
  }, [myAlliance, activeTab]);

  // Unread private chat tracking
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
      dot.classList.toggle('show', !isTabActive && unreadChat > 0);
    }
  }, [isTabActive, unreadChat]);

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
    if (myAlliance && activeTab === 'discover') {
      setActiveTab('members');
    }
    if (activeTab === 'chat') {
      setUnreadChat(0);
    }
    void refreshMyAlliance();
    void runSearch(searchQuery, onlyOpen, sortBy);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const visibleAlliances = useMemo(() => {
    const base = searchResults ?? alliances;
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

  const hqMembersOk = Boolean(myAlliance && myAlliance.memberCount >= ALLIANCE_HQ_MIN_MEMBERS);
  const hqCostOk = hasWarehouseResources(warehouse, ALLIANCE_HQ_BUILD_COST);
  const canStartHqBuild = Boolean(
    myAlliance &&
      !myAlliance.hq &&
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
    const serverPosts = myAlliance?.tradePosts || [];
    const seen = new Set<string>();
    const combined: AllianceTradePostDTO[] = [];
    for (const p of [...localTradePosts, ...serverPosts]) {
      if (!p || !p.postId || seen.has(p.postId)) continue;
      seen.add(p.postId);
      combined.push(p);
    }
    return combined.sort((a, b) => {
      if (a.status === 'open' && b.status !== 'open') return -1;
      if (a.status !== 'open' && b.status === 'open') return 1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [myAlliance?.tradePosts, localTradePosts]);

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
    const items: SwipeableTabItem<DashboardTab>[] = [
      {
        id: 'members',
        label: 'Mitglieder',
        trailing: myAlliance ? (
          <span className="ali-tab-meta mono">
            {myAlliance.memberCount}/{myAlliance.memberLimit}
          </span>
        ) : undefined,
      },
    ];
    if (myAlliance) {
      items.push({
        id: 'warehouse',
        label: 'Lager & Gebiet',
        trailing:
          myOwnedAllianceNodes.length > 0 ? (
            <span className="ali-tab-meta mono">{myOwnedAllianceNodes.length}</span>
          ) : undefined,
      });
      items.push({
        id: 'tradeforum',
        label: 'Handelsforum',
        trailing:
          openTradePostsTotalCount > 0 ? (
            <span className="ali-tab-meta mono">{openTradePostsTotalCount}</span>
          ) : undefined,
      });
      items.push({
        id: 'activity',
        label: 'Aktivitäten',
        trailing:
          activityLog.length > 0 ? (
            <span className="ali-tab-meta mono">{activityLog.length}</span>
          ) : undefined,
      });
    }
    items.push({ id: 'discover', label: 'Suche' });
    items.push({
      id: 'skilltree',
      label: 'Skillbaum',
      trailing: myAlliance ? (
        <span className="ali-tab-meta mono">{myAlliance.totalSkillLevels}</span>
      ) : undefined,
    });
    if (myAlliance) {
      items.push({
        id: 'chat',
        label: 'Chat',
        badge:
          unreadChat > 0 && activeTab !== 'chat' ? (
            <span className="mp-chat-badge">{unreadChat}</span>
          ) : undefined,
      });
    }
    return items;
  }, [
    myAlliance,
    myOwnedAllianceNodes.length,
    openTradePostsTotalCount,
    activityLog.length,
    unreadChat,
    activeTab,
  ]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = createName.trim();
    const cleanTag = createTag.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanName.length < 3) {
      setFeedback({ kind: 'err', text: 'Bitte mindestens 3 Zeichen für den Allianznamen eingeben.' });
      return;
    }
    if (cleanTag.length < 2 || cleanTag.length > 5) {
      setFeedback({ kind: 'err', text: 'Das Kürzel [TAG] benötigt 2 bis 5 Buchstaben oder Zahlen.' });
      return;
    }
    setBusyKey('create');
    const res = await createAlliance({
      name: cleanName,
      tag: cleanTag,
      description: createDesc.trim(),
      emblemColor: createColor,
      openJoin: createOpenJoin,
      bonfireLevel,
      power,
      tileX: homeTile.x,
      tileY: homeTile.y,
    });
    setBusyKey(null);
    if (res.ok && res.alliance) {
      setCreateName('');
      setCreateTag('');
      setCreateDesc('');
      setActiveTab('members');
      setFeedback({
        kind: 'ok',
        text: `Allianz [${res.alliance.tag}] ${res.alliance.name} gegründet! Du bist Anführer (R5).`,
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Allianz konnte nicht erstellt werden.' });
    }
  };

  const handleJoin = async (allianceId: string) => {
    setBusyKey(`join:${allianceId}`);
    const res = await joinAlliance(allianceId);
    setBusyKey(null);
    if (res.ok && res.alliance) {
      setActiveTab('members');
      setFeedback({
        kind: 'ok',
        text: `Du bist [${res.alliance.tag}] ${res.alliance.name} als Rekrut (R1) beigetreten.`,
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Beitritt fehlgeschlagen.' });
    }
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
    setDescDraft(myAlliance.description || '');
    setOpenJoinDraft(myAlliance.openJoin);
    setEditingSettings(true);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('settings');
    const res = await updateAllianceSettings({
      notice: noticeDraft.trim(),
      description: descDraft.trim(),
      openJoin: openJoinDraft,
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
      setFeedback({ kind: 'err', text: `Nicht genug Rohstoffe (${stock}/${amount}).` });
      return;
    }
    const spent = onSpendResources({ [resource]: amount });
    if (!spent) {
      setFeedback({ kind: 'err', text: 'Rohstoffe konnten nicht abgebucht werden.' });
      return;
    }
    setBusyKey(`donate:${skillId}:${resource}`);
    const res = await contributeAllianceSkill(skillId, resource);
    setBusyKey(null);
    if (res.ok) {
      setFeedback({ kind: 'ok', text: `+${res.xpGained || 0} Allianz-XP in den Skillbaum gespendet.` });
    } else {
      onRefundResources({ [resource]: amount });
      setFeedback({ kind: 'err', text: res.error || 'Spende fehlgeschlagen (Rohstoffe erstattet).' });
    }
  };

  const handleUpgradeSkill = async (skillId: string) => {
    setBusyKey(`upgrade:${skillId}`);
    const res = await upgradeAllianceSkill(skillId);
    setBusyKey(null);
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: `Allianz-Skill erfolgreich auf Stufe ${res.upgradedLevel} ausgebaut!`,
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
    const spent = onSpendResources({ [resource]: actualAmount });
    if (!spent) {
      setFeedback({ kind: 'err', text: 'Rohstoffe konnten nicht abgebucht werden.' });
      return;
    }
    setBusyKey(`wh-donate:${resource}`);
    const res = await donateToAllianceWarehouse(resource, actualAmount);
    setBusyKey(null);
    if (res.ok) {
      const credited = Math.max(0, Math.floor(Number(res.donatedAmount ?? actualAmount)));
      if (credited < actualAmount) {
        onRefundResources({ [resource]: actualAmount - credited });
      }
      setFeedback({
        kind: 'ok',
        text: `${credited.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[resource]} ins Allianz-Lager gespendet (+${res.xpEarned || 0} Spenden-XP).`,
      });
    } else {
      onRefundResources({ [resource]: actualAmount });
      setFeedback({
        kind: 'err',
        text: res.error || 'Spende ins Allianz-Lager fehlgeschlagen (Rohstoffe erstattet).',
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
        text: `Nicht genug ${ALLIANCE_RESOURCE_LABELS[tradeOfferResource]} in deinem Dorf-Lagerraum (${haveInStorage}/${offerAmount}).`,
      });
      return;
    }
    const spent = onSpendResources({ [tradeOfferResource]: offerAmount });
    if (!spent) {
      setFeedback({
        kind: 'err',
        text: `${ALLIANCE_RESOURCE_LABELS[tradeOfferResource]} konnte nicht aus deinem Lagerraum reserviert werden.`,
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
      if (res.post) {
        setLocalTradePosts((prev) => prev.filter((p) => p.postId !== res.post!.postId));
      }
      setTradeNoteInput('');
      setFeedback({
        kind: 'ok',
        text: `Anfrage gepostet: „Suche ${reqAmount} ${ALLIANCE_RESOURCE_LABELS[tradeReqResource]}, biete ${offerAmount} ${ALLIANCE_RESOURCE_LABELS[tradeOfferResource]}“ (${offerAmount} ${ALLIANCE_RESOURCE_LABELS[tradeOfferResource]} im Handelsforum hinterlegt).`,
      });
    } else {
      // Fallback: falls Offline-Modus, lokal im Handelsforum speichern
      const fallbackPost: AllianceTradePostDTO = {
        postId: `tpost_local_${Date.now().toString(36)}`,
        allianceId: myAlliance.allianceId,
        creatorUid: session.uid,
        creatorTribeName: session.tribeName || 'Dein Stamm',
        creatorRank: myRank,
        requestResource: tradeReqResource,
        requestAmount: reqAmount,
        offerResource: tradeOfferResource,
        offerAmount,
        note: cleanNote || undefined,
        status: 'open',
        createdAt: Date.now(),
      };
      setLocalTradePosts((prev) => [fallbackPost, ...prev]);
      setTradeNoteInput('');
      setFeedback({
        kind: 'ok',
        text: `Anfrage im Handelsforum veröffentlicht: „Suche ${reqAmount} ${ALLIANCE_RESOURCE_LABELS[tradeReqResource]}, biete ${offerAmount} ${ALLIANCE_RESOURCE_LABELS[tradeOfferResource]}“.`,
      });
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

    const spent = onSpendResources({ [post.requestResource]: post.requestAmount });
    if (!spent) {
      setFeedback({
        kind: 'err',
        text: `${ALLIANCE_RESOURCE_LABELS[post.requestResource]} konnte nicht aus dem Lagerraum abgebucht werden.`,
      });
      return;
    }

    setBusyKey(`trade:accept:${post.postId}`);
    const isLocalPost = post.postId.startsWith('tpost_local_');
    const res = isLocalPost
      ? { ok: true as const }
      : await acceptAllianceTradePost(post.postId);
    setBusyKey(null);

    if (res.ok || isLocalPost) {
      onRefundResources({ [post.offerResource]: post.offerAmount });
      setLocalTradePosts((prev) =>
        prev.map((p) =>
          p.postId === post.postId
            ? {
                ...p,
                status: 'completed',
                acceptedByUid: session.uid,
                acceptedByTribeName: session.tribeName || 'Dein Stamm',
                completedAt: Date.now(),
              }
            : p
        )
      );
      setFeedback({
        kind: 'ok',
        text: `Direkt aus dem Lagerraum getauscht: −${post.requestAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[post.requestResource]} ⇄ +${post.offerAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[post.offerResource]}!`,
      });
    } else {
      onRefundResources({ [post.requestResource]: post.requestAmount });
      setFeedback({
        kind: 'err',
        text: res.error || 'Tausch fehlgeschlagen (Rohstoffe in den Lagerraum erstattet).',
      });
    }
  };

  const handleCancelTradePost = async (post: AllianceTradePostDTO) => {
    if (!myAlliance || post.status !== 'open') return;
    setBusyKey(`trade:cancel:${post.postId}`);
    const isLocalPost = post.postId.startsWith('tpost_local_');
    const res = isLocalPost
      ? { ok: true as const }
      : await cancelAllianceTradePost(post.postId);
    setBusyKey(null);

    if (res.ok || isLocalPost) {
      if (post.creatorUid === session.uid) {
        onRefundResources({ [post.offerResource]: post.offerAmount });
      }
      setLocalTradePosts((prev) =>
        prev.map((p) =>
          p.postId === post.postId
            ? { ...p, status: 'cancelled', completedAt: Date.now() }
            : p
        )
      );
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
      void runSearch(searchQuery, onlyOpen, sortBy);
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
            {myAlliance ? myAlliance.tag : 'ALI'}
          </span>
          <div className="ali-header-copy">
            <h2 className="ali-title">
              {myAlliance ? `[${myAlliance.tag}] ${myAlliance.name}` : 'Allianz-Dashboard'}
            </h2>
            <p className="ali-subtitle">
              {myAlliance
                ? `${myRankMeta.code} ${myRankMeta.name} · ${myAlliance.memberCount}/${myAlliance.memberLimit} Stämme · Gebiet R${territoryStats.territoryRadius} · ${myAlliance.totalSkillLevels} Skill-Stufen`
                : 'Mitglieder, Allianz-Suche & Gründung sowie visueller Gebiets-Skillbaum'}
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
              className={`ali-body ali-swipe-pane${dashboardSwipe.isSwiping ? ' is-swiping' : ''}`}
              {...dashboardSwipe.bind()}
              style={
                dashboardSwipe.dragOffsetX !== 0
                  ? { transform: `translate3d(${dashboardSwipe.dragOffsetX}px, 0, 0)` }
                  : undefined
              }
            >
              {/* ==================== TAB 1: MITGLIEDERLISTE & RÄNGE ==================== */}
              {activeTab === 'members' && (
                <div className="ali-stack">
                  {!myAlliance ? (
                    <div className="alidash-empty-hero">
                      <h3>Du gehörst noch keiner Allianz an</h3>
                      <p>
                        Tritt einer offenen Allianz bei oder gründe dein eigenes Bündnis als{' '}
                        <strong>Anführer (R5)</strong>, um Mitglieder zu verwalten, den privaten
                        Allianz-Chat zu nutzen und gemeinsam das Allianzgebiet auszubauen.
                      </p>
                      <div className="alidash-empty-actions">
                        <button
                          type="button"
                          className="ali-btn-primary"
                          onClick={() => {
                            setDiscoverMode('search');
                            setActiveTab('discover');
                            void runSearch(searchQuery, onlyOpen, sortBy);
                          }}
                        >
                          Allianz suchen
                        </button>
                        <button
                          type="button"
                          className="ali-btn-subtle"
                          onClick={() => {
                            setDiscoverMode('create');
                            setActiveTab('discover');
                          }}
                        >
                          Allianz erstellen
                        </button>
                        <button
                          type="button"
                          className="ali-btn-subtle"
                          onClick={() => setActiveTab('skilltree')}
                        >
                          Skillbaum ansehen
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Aktiver Vulkan-Allianz-Buff Banner */}
                      {myAllianceVolcanoBuffs && (
                        <div className="ali-volc-buff-banner">
                          <div className="ali-volc-buff-head">
                            <span className="ali-volc-buff-title">
                              Vulkan-Zitadelle aktiv · {myAllianceVolcanoBuffs.tierLabel}
                            </span>
                            <span className="ali-volc-buff-live">Alle Mitglieder</span>
                          </div>
                          <div className="ali-volc-buff-stats mono">
                            <span className="is-prod">
                              +{myAllianceVolcanoBuffs.resourceProdPct}% Ressourcen-Produktion
                            </span>
                            <span className="is-speed">
                              +{myAllianceVolcanoBuffs.troopSpeedPct}% Truppengeschwindigkeit
                            </span>
                          </div>
                          <div className="ali-volc-buff-sub">
                            Stationiert durch {myAllianceVolcanoBuffs.holderTribeName || 'Allianz'} (
                            {myAllianceVolcanoBuffs.stationedTroopsTotal.toLocaleString('de-DE')} Einheiten)
                          </div>
                        </div>
                      )}

                      {/* 4-Column KPI Strip */}
                      <div className="ali-stats-bar">
                        <div className="ali-stat-cell">
                          <span className="ali-stat-label">Allianz-Macht</span>
                          <strong className="ali-stat-val mono">
                            {myAlliance.totalPower.toLocaleString('de-DE')}
                          </strong>
                        </div>
                        <div className="ali-stat-cell">
                          <span className="ali-stat-label">Mitglieder</span>
                          <strong className="ali-stat-val mono">
                            {myAlliance.memberCount} / {myAlliance.memberLimit}
                          </strong>
                        </div>
                        <div className="ali-stat-cell">
                          <span className="ali-stat-label">Allianzgebiet</span>
                          <strong className="ali-stat-val mono">
                            X:{myAlliance.territoryCenter.tileX} · Y:{myAlliance.territoryCenter.tileY} · R
                            {territoryStats.territoryRadius}
                          </strong>
                        </div>
                        <div className="ali-stat-cell ali-stat-cell-action">
                          <button
                            type="button"
                            className="ali-btn-subtle"
                            onClick={() => {
                              onJumpToTile(
                                myAlliance.territoryCenter.tileX,
                                myAlliance.territoryCenter.tileY
                              );
                              setOpen(false);
                            }}
                          >
                            Gebiet zeigen
                          </button>
                        </div>
                      </div>

                      {/* Bekanntmachung & Einstellungen */}
                      <div className="ali-section">
                        <div className="ali-section-head">
                          <h3 className="ali-section-title">Bekanntmachung & Beitritt</h3>
                          <div className="ali-inline-meta">
                            <span>{myAlliance.openJoin ? 'Offener Beitritt' : 'Geschlossen'}</span>
                            {canManageSettings && !editingSettings && (
                              <button
                                type="button"
                                className="ali-link-btn"
                                onClick={openSettingsEditor}
                              >
                                Bearbeiten
                              </button>
                            )}
                          </div>
                        </div>

                        {editingSettings ? (
                          <form className="ali-form" onSubmit={handleSaveSettings}>
                            <label className="ali-field">
                              <span>Bekanntmachung (für Mitglieder)</span>
                              <textarea
                                className="ali-textarea"
                                rows={2}
                                maxLength={240}
                                value={noticeDraft}
                                onChange={(e) => setNoticeDraft(e.target.value)}
                              />
                            </label>
                            <label className="ali-field">
                              <span>Öffentliche Beschreibung (Allianz-Suche)</span>
                              <input
                                className="ali-input"
                                type="text"
                                maxLength={160}
                                value={descDraft}
                                onChange={(e) => setDescDraft(e.target.value)}
                              />
                            </label>
                            <label className="ali-checkbox-row">
                              <input
                                type="checkbox"
                                checked={openJoinDraft}
                                onChange={(e) => setOpenJoinDraft(e.target.checked)}
                              />
                              <span>Offener Beitritt über das Allianz-Verzeichnis</span>
                            </label>
                            <div className="ali-btn-group">
                              <button
                                type="submit"
                                className="ali-btn-primary"
                                disabled={busyKey === 'settings'}
                              >
                                Speichern
                              </button>
                              <button
                                type="button"
                                className="ali-btn-subtle"
                                onClick={() => setEditingSettings(false)}
                              >
                                Abbrechen
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <p className="ali-notice-text">
                              {myAlliance.notice || 'Keine Bekanntmachung hinterlegt.'}
                            </p>
                            {myAlliance.description && (
                              <p className="ali-desc-text">{myAlliance.description}</p>
                            )}
                          </>
                        )}
                      </div>

                      {/* Mitgliederliste mit 5-Ränge-Filter */}
                      <div className="ali-section">
                        <div className="ali-section-head">
                          <h3 className="ali-section-title">
                            Mitgliederliste ({filteredMembers.length} von {myAlliance.members.length})
                          </h3>
                          <button
                            type="button"
                            className="ali-link-btn"
                            onClick={() => setShowRankGuide((v) => !v)}
                          >
                            {showRankGuide ? 'Rang-Übersicht schließen' : 'Alle 5 Ränge erklären'}
                          </button>
                        </div>

                        {showRankGuide && (
                          <div className="ali-rank-legend">
                            {ALLIANCE_RANK_LIST.map((r) => (
                              <div key={r.rank} className="ali-rank-legend-row">
                                <span className="ali-rank-code mono" style={{ color: r.color }}>
                                  {r.code} · {r.name}
                                </span>
                                <span className="ali-rank-desc">{r.description}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="alidash-member-toolbar">
                          <input
                            className="ali-input alidash-member-search"
                            type="search"
                            maxLength={32}
                            placeholder="Mitglied filtern..."
                            value={memberSearch}
                            onChange={(e) => setMemberSearch(e.target.value)}
                          />
                          <div className="alidash-rank-filters" role="group" aria-label="Nach Rang filtern">
                            <button
                              type="button"
                              className={`ali-sort-btn${rankFilter === 'all' ? ' active' : ''}`}
                              onClick={() => setRankFilter('all')}
                            >
                              Alle
                            </button>
                            {ALLIANCE_RANK_LIST.map((r) => (
                              <button
                                key={r.rank}
                                type="button"
                                className={`ali-sort-btn${rankFilter === r.rank ? ' active' : ''}`}
                                onClick={() => setRankFilter(r.rank)}
                              >
                                {r.code}
                              </button>
                            ))}
                          </div>
                        </div>

                        {filteredMembers.length === 0 ? (
                          <div className="ali-empty-state">
                            Keine Mitglieder für diesen Filter gefunden.
                          </div>
                        ) : (
                          <div className="ali-member-list">
                            {filteredMembers.map((m) => {
                              const rMeta = ALLIANCE_RANKS[m.rank] || ALLIANCE_RANKS[1];
                              const isSelf = m.uid === session.uid;
                              const assignableRanks = ALLIANCE_RANK_LIST.filter((r) =>
                                canAssignRank(myRank, m.rank, r.rank)
                              );
                              const canKickThis = !isSelf && canKickMember(myRank, m.rank);
                              const isConfirmingTransfer = confirmTransferUid === m.uid;
                              const isConfirmingKick = confirmKickUid === m.uid;

                              return (
                                <div
                                  key={m.uid}
                                  className={`ali-member-row${isSelf ? ' is-self' : ''}`}
                                >
                                  <div className="ali-member-main">
                                    <div className="ali-member-top">
                                      <span className="ali-member-name">
                                        {m.tribeName}
                                        {isSelf ? ' (Du)' : ''}
                                      </span>
                                      <span
                                        className="ali-member-rank mono"
                                        style={{ color: rMeta.color }}
                                      >
                                        {rMeta.code} {rMeta.name}
                                      </span>
                                    </div>
                                    <div className="ali-member-meta mono">
                                      Feuer St.{m.bonfireLevel} · KK{' '}
                                      {m.power.toLocaleString('de-DE')} ·{' '}
                                      {m.contributionXp.toLocaleString('de-DE')} Spenden-XP
                                    </div>
                                  </div>

                                  {!isSelf && (assignableRanks.length > 0 || canKickThis) && (
                                    <div className="ali-member-controls">
                                      {assignableRanks.length > 0 && (
                                        <select
                                          className="ali-rank-select"
                                          aria-label={`Rang für ${m.tribeName} ändern`}
                                          value={m.rank}
                                          disabled={busyKey === `rank:${m.uid}`}
                                          onChange={(e) => {
                                            const next = Number(e.target.value) as AllianceRank;
                                            if (next !== m.rank) {
                                              void handleRankChange(m.uid, next);
                                            }
                                          }}
                                        >
                                          <option value={m.rank}>
                                            {rMeta.code} {rMeta.name}
                                          </option>
                                          {assignableRanks.map((r) => (
                                            <option key={r.rank} value={r.rank}>
                                              {r.rank === 5
                                                ? `→ ${r.code} ${r.name} (Führung übergeben)`
                                                : `→ ${r.code} ${r.name}`}
                                            </option>
                                          ))}
                                        </select>
                                      )}

                                      {isConfirmingTransfer && (
                                        <button
                                          type="button"
                                          className="ali-btn-warn"
                                          onClick={() => void handleRankChange(m.uid, 5)}
                                        >
                                          Übergabe bestätigen
                                        </button>
                                      )}

                                      {canKickThis && (
                                        <button
                                          type="button"
                                          className={`ali-btn-danger-sm${
                                            isConfirmingKick ? ' armed' : ''
                                          }`}
                                          disabled={busyKey === `kick:${m.uid}`}
                                          onClick={() => void handleKick(m.uid)}
                                        >
                                          {isConfirmingKick ? 'Wirklich entfernen?' : 'Entfernen'}
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="ali-footer-actions">
                        <button
                          type="button"
                          className={`ali-btn-danger${confirmLeave ? ' armed' : ''}`}
                          disabled={busyKey === 'leave'}
                          onClick={() => void handleLeave()}
                        >
                          {confirmLeave
                            ? myAlliance.members.length === 1
                              ? 'Allianz endgültig auflösen?'
                              : 'Austritt jetzt bestätigen'
                            : 'Allianz verlassen'}
                        </button>
                        {confirmLeave && (
                          <button
                            type="button"
                            className="ali-btn-subtle"
                            onClick={() => setConfirmLeave(false)}
                          >
                            Abbrechen
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* ==================== TAB 1B: ALLIANZ-LAGER, HQ, 15×15 TOTEMPFÄHLE & SAMMELSTELLEN ==================== */}
              {myAlliance && activeTab === 'warehouse' && (
                <div className="ali-stack">
                  {/* 1. Gemeinsames Allianz-Lager */}
                  <div className="ali-section">
                    <div className="ali-section-head">
                      <h3 className="ali-section-title">Gemeinsames Allianz-Lager</h3>
                      <span className="ali-inline-meta mono">
                        Kapazität {territoryStats.warehouseCapacity.toLocaleString('de-DE')} / Rohstoff
                      </span>
                    </div>
                    <div className="alidash-wh-grid">
                      {RESOURCE_KEYS.map((rk) => {
                        const qty = Math.floor(warehouse[rk] || 0);
                        const pct = Math.min(
                          100,
                          Math.round((qty / Math.max(1, territoryStats.warehouseCapacity)) * 100)
                        );
                        const rate = passiveIncomePerMin[rk] || 0;
                        return (
                          <div key={rk} className="alidash-wh-card">
                            <div className="alidash-wh-top">
                              <span className="alidash-wh-label">{ALLIANCE_RESOURCE_LABELS[rk]}</span>
                              {rate > 0 && (
                                <span className="alidash-wh-rate mono">+{rate}/Min</span>
                              )}
                            </div>
                            <strong className="alidash-wh-val mono">
                              {qty.toLocaleString('de-DE')}
                            </strong>
                            <div className="alidash-wh-bar" aria-hidden="true">
                              <div className="alidash-wh-bar-fill" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Spenden ins Allianz-Lager */}
                    <div className="alidash-wh-donate">
                      <div className="alidash-wh-donate-head">
                        <span className="alidash-donate-label">
                          Rohstoffe aus deinem Dorf ins Allianz-Lager spenden
                        </span>
                        <span className="alidash-wh-hint">
                          Finanziert teure Allianz-Skills, HQ &amp; 15×15 Totempfähle
                        </span>
                      </div>
                      <div className="alidash-wh-res-tabs" role="group" aria-label="Rohstoff wählen">
                        {RESOURCE_KEYS.map((rk) => {
                          const have = Math.floor(Number(resources[rk] || 0));
                          return (
                            <button
                              key={rk}
                              type="button"
                              className={`ali-sort-btn${donateResource === rk ? ' active' : ''}`}
                              onClick={() => setDonateResource(rk)}
                            >
                              {ALLIANCE_RESOURCE_LABELS[rk]} ({have.toLocaleString('de-DE')})
                            </button>
                          );
                        })}
                      </div>
                      <div className="alidash-wh-donate-row">
                        <div className="alidash-wh-presets">
                          {ALLIANCE_WAREHOUSE_DONATE_PRESETS.map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              className="ali-btn-subtle ali-btn-compact mono"
                              disabled={
                                busyKey !== null ||
                                Math.floor(Number(resources[donateResource] || 0)) < amt
                              }
                              onClick={() => void handleDonateToWarehouse(donateResource, amt)}
                            >
                              +{amt}
                            </button>
                          ))}
                          <button
                            type="button"
                            className="ali-btn-subtle ali-btn-compact mono"
                            disabled={
                              busyKey !== null ||
                              Math.floor(Number(resources[donateResource] || 0)) < 1 ||
                              Math.max(
                                0,
                                territoryStats.warehouseCapacity - (warehouse[donateResource] || 0)
                              ) < 1
                            }
                            onClick={() => {
                              const have = Math.floor(Number(resources[donateResource] || 0));
                              const room = Math.max(
                                0,
                                territoryStats.warehouseCapacity - (warehouse[donateResource] || 0)
                              );
                              const maxDonate = Math.min(have, room, 50000);
                              if (maxDonate >= 1) {
                                setDonateAmountInput(String(maxDonate));
                                void handleDonateToWarehouse(donateResource, maxDonate);
                              }
                            }}
                          >
                            Max
                          </button>
                        </div>
                        <form
                          className="alidash-wh-custom-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleDonateToWarehouse(
                              donateResource,
                              Number(donateAmountInput)
                            );
                          }}
                        >
                          <input
                            className="ali-input alidash-wh-num mono"
                            type="number"
                            min={1}
                            max={50000}
                            step={1}
                            aria-label="Spendenmenge"
                            value={donateAmountInput}
                            onChange={(e) => setDonateAmountInput(e.target.value)}
                          />
                          <button
                            type="submit"
                            className="ali-btn-primary ali-btn-compact"
                            disabled={
                              busyKey !== null ||
                              Math.floor(Number(resources[donateResource] || 0)) < 1
                            }
                          >
                            Spenden
                          </button>
                        </form>
                      </div>
                    </div>
                  </div>

                  {/* 2. Allianz-Hauptstützpunkt (HQ) & 15×15 Totempfähle */}
                  <div className="alidash-struct-grid">
                    {/* Hauptstützpunkt */}
                    <div className="ali-section alidash-struct-card">
                      <div className="ali-section-head">
                        <h3 className="ali-section-title">Allianz-Hauptstützpunkt (HQ)</h3>
                        <span className="ali-inline-meta mono">
                          {myAlliance.hq
                            ? `[${myAlliance.hq.tileX}, ${myAlliance.hq.tileY}]`
                            : 'Nicht errichtet'}
                        </span>
                      </div>

                      {myAlliance.hq ? (
                        <div className="alidash-struct-body">
                          <p className="alidash-struct-desc">
                            Errichtet von <strong>{myAlliance.hq.builtByTribeName}</strong>. Erzeugt
                            den <strong>{ALLIANCE_TERRITORY_FIELD_SIZE}×{ALLIANCE_TERRITORY_FIELD_SIZE}</strong>{' '}
                            Gebietskern, von dem aus ihr eure Allianz-Totempfähle errichtet.
                          </p>
                          <div className="ali-btn-group">
                            <button
                              type="button"
                              className="ali-btn-subtle ali-btn-compact"
                              onClick={() => {
                                if (!myAlliance.hq) return;
                                onJumpToTile(myAlliance.hq.tileX, myAlliance.hq.tileY);
                                setOpen(false);
                              }}
                            >
                              Auf Karte zeigen
                            </button>
                            {myRank === 5 && (
                              <button
                                type="button"
                                className={`ali-btn-danger-sm${confirmDismantleHq ? ' armed' : ''}`}
                                disabled={busyKey === 'dismantle-hq'}
                                onClick={() => void handleDismantleHq()}
                              >
                                {confirmDismantleHq
                                  ? 'Abbau bestätigen (50 % zurück)'
                                  : 'HQ abbauen'}
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="alidash-struct-body">
                          <ul className="alidash-req-list">
                            <li className={territoryStats.hqUnlocked ? 'is-met' : 'is-missing'}>
                              <span>
                                {territoryStats.hqUnlocked ? '✓' : '✕'} Skill „Allianz-Hauptstützpunkt“ St. 1
                              </span>
                              {!territoryStats.hqUnlocked && (
                                <button
                                  type="button"
                                  className="ali-link-btn"
                                  onClick={() => {
                                    setSelectedSkillId('territory_hq');
                                    setActiveTab('skilltree');
                                  }}
                                >
                                  Skillbaum →
                                </button>
                              )}
                            </li>
                            <li className={hqMembersOk ? 'is-met' : 'is-missing'}>
                              <span>
                                {hqMembersOk ? '✓' : '✕'} Mindestens {ALLIANCE_HQ_MIN_MEMBERS} Allianz-Mitglieder
                              </span>
                              <span className="mono">
                                {myAlliance.memberCount}/{ALLIANCE_HQ_MIN_MEMBERS}
                              </span>
                            </li>
                            <li className={hqCostOk ? 'is-met' : 'is-missing'}>
                              <span>
                                {hqCostOk ? '✓' : '✕'} Baukosten (Allianz-Lager)
                              </span>
                              <span className="mono">
                                {ALLIANCE_HQ_BUILD_COST.meat} Fl · {ALLIANCE_HQ_BUILD_COST.wood} Ho ·{' '}
                                {ALLIANCE_HQ_BUILD_COST.stone} St · {ALLIANCE_HQ_BUILD_COST.fur} Fe
                              </span>
                            </li>
                          </ul>
                          <button
                            type="button"
                            className="ali-btn-primary"
                            disabled={!canStartHqBuild}
                            onClick={() => {
                              setOpen(false);
                              onStartAlliancePlacement('hq');
                            }}
                          >
                            {!canBuildStructures
                              ? 'Nur R5 Anführer & R4 Vize-Anführer'
                              : !territoryStats.hqUnlocked
                              ? 'Zuerst im Skillbaum freischalten'
                              : !hqMembersOk
                              ? `Noch ${ALLIANCE_HQ_MIN_MEMBERS - myAlliance.memberCount} Mitglied(er) benötigt`
                              : !hqCostOk
                              ? 'Allianz-Lager füllen'
                              : 'HQ auf Weltkarte platzieren'}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Allianz-Totempfähle (15×15) */}
                    <div className="ali-section alidash-struct-card">
                      <div className="ali-section-head">
                        <h3 className="ali-section-title">
                          Allianz-Totempfähle ({ALLIANCE_TERRITORY_FIELD_SIZE}×{ALLIANCE_TERRITORY_FIELD_SIZE})
                        </h3>
                        <span className="ali-inline-meta mono">
                          {totemCount} / {territoryStats.maxTotems} gebaut
                        </span>
                      </div>

                      <div className="alidash-struct-body">
                        <p className="alidash-struct-desc">
                          Jeder Totempfahl schließt an euer HQ oder einen bestehenden Totempfahl an
                          und erzeugt ein <strong>15×15 Allianz-Gebietsfeld</strong>. Erreichte
                          Allianz-Sammelstellen sammeln automatisch fürs Allianz-Lager.
                        </p>
                        <ul className="alidash-req-list">
                          <li className={myAlliance.hq ? 'is-met' : 'is-missing'}>
                            <span>{myAlliance.hq ? '✓' : '✕'} Hauptstützpunkt errichtet</span>
                          </li>
                          <li className={territoryStats.totemUnlocked ? 'is-met' : 'is-missing'}>
                            <span>
                              {territoryStats.totemUnlocked ? '✓' : '✕'} Skill „Allianz-Totempfähle“ (max.{' '}
                              {territoryStats.maxTotems})
                            </span>
                            {!territoryStats.totemUnlocked && (
                              <button
                                type="button"
                                className="ali-link-btn"
                                onClick={() => {
                                  setSelectedSkillId('territory_totems');
                                  setActiveTab('skilltree');
                                }}
                              >
                                Skillbaum →
                              </button>
                            )}
                          </li>
                          <li className={totemCostOk ? 'is-met' : 'is-missing'}>
                            <span>{totemCostOk ? '✓' : '✕'} Baukosten (Allianz-Lager)</span>
                            <span className="mono">
                              {ALLIANCE_TOTEM_BUILD_COST.meat} Fl · {ALLIANCE_TOTEM_BUILD_COST.wood} Ho ·{' '}
                              {ALLIANCE_TOTEM_BUILD_COST.stone} St · {ALLIANCE_TOTEM_BUILD_COST.fur} Fe
                            </span>
                          </li>
                        </ul>

                        <button
                          type="button"
                          className="ali-btn-primary"
                          disabled={!canStartTotemBuild}
                          onClick={() => {
                            setOpen(false);
                            onStartAlliancePlacement('totem');
                          }}
                        >
                          {!canBuildStructures
                            ? 'Nur R5 Anführer & R4 Vize-Anführer'
                            : !myAlliance.hq
                            ? 'Zuerst Hauptstützpunkt errichten'
                            : !territoryStats.totemUnlocked
                            ? 'Im Skillbaum freischalten'
                            : totemCount >= territoryStats.maxTotems
                            ? 'Totempfahl-Limit erreicht (Skill ausbauen)'
                            : !totemCostOk
                            ? 'Allianz-Lager füllen'
                            : '15×15 Totempfahl auf Karte bauen'}
                        </button>

                        {myAlliance.totems.length > 0 && (
                          <div className="alidash-totem-list">
                            {myAlliance.totems.map((t, idx) => {
                              const covered = allianceNodes.filter((n) =>
                                isTileInside15x15Field(n.tileX, n.tileY, t.tileX, t.tileY)
                              ).length;
                              const armed = confirmDismantleTotemId === t.totemId;
                              return (
                                <div key={t.totemId} className="alidash-totem-row">
                                  <div className="alidash-totem-info">
                                    <strong>Totempfahl #{idx + 1}</strong>
                                    <span className="mono">
                                      [{t.tileX}, {t.tileY}] · {covered} Sammelstelle
                                      {covered === 1 ? '' : 'n'}
                                    </span>
                                  </div>
                                  <div className="ali-btn-group">
                                    <button
                                      type="button"
                                      className="ali-btn-subtle ali-btn-compact"
                                      onClick={() => {
                                        onJumpToTile(t.tileX, t.tileY);
                                        setOpen(false);
                                      }}
                                    >
                                      Karte
                                    </button>
                                    {canBuildStructures && (
                                      <button
                                        type="button"
                                        className={`ali-btn-danger-sm${armed ? ' armed' : ''}`}
                                        disabled={busyKey === `dismantle-totem:${t.totemId}`}
                                        onClick={() => void handleDismantleTotem(t.totemId)}
                                      >
                                        {armed ? 'Sicher?' : 'Abbauen'}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 3. Allianz-Sammelstellen auf der Weltkarte */}
                  <div className="ali-section">
                    <div className="ali-section-head">
                      <h3 className="ali-section-title">
                        Allianz-Sammelstellen ({myOwnedAllianceNodes.length} aktiv im Totemgebiet)
                      </h3>
                      <span className="ali-inline-meta mono">
                        Lager-Bonus +{territoryStats.allianceNodeYieldBonusPct} %
                      </span>
                    </div>

                    {myOwnedAllianceNodes.length > 0 ? (
                      <div className="alidash-node-list">
                        {myOwnedAllianceNodes.map((n) => {
                          const effRate =
                            Math.round(
                              n.ratePerMin * (1 + territoryStats.allianceNodeYieldBonusPct / 100) * 10
                            ) / 10;
                          return (
                            <div key={n.nodeId} className="alidash-worldnode-row is-owned">
                              <div className="alidash-worldnode-main">
                                <strong>{n.name}</strong>
                                <span className="mono">
                                  +{effRate} {ALLIANCE_RESOURCE_LABELS[n.resource]}/Min ·{' '}
                                  {Math.floor(n.totalHarvested).toLocaleString('de-DE')} gesammelt · [
                                  {n.tileX}, {n.tileY}]
                                </span>
                              </div>
                              <button
                                type="button"
                                className="ali-btn-subtle ali-btn-compact"
                                onClick={() => {
                                  onJumpToTile(n.tileX, n.tileY);
                                  setOpen(false);
                                }}
                              >
                                Karte
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="ali-empty-state">
                        Noch keine Allianz-Sammelstelle im 15×15-Totemgebiet. Errichte euren
                        Hauptstützpunkt und verbinde Allianz-Totempfähle zu den Sammelstellen unten!
                      </div>
                    )}

                    {nearbyFreeAllianceNodes.length > 0 && (
                      <div className="alidash-nearby-wrap">
                        <span className="alidash-donate-label">
                          Nächste freie Allianz-Sammelstellen auf der Karte
                        </span>
                        <div className="alidash-node-list">
                          {nearbyFreeAllianceNodes.map(({ node: n, dist }) => (
                            <div key={n.nodeId} className="alidash-worldnode-row">
                              <div className="alidash-worldnode-main">
                                <strong>{n.name}</strong>
                                <span className="mono">
                                  +{n.ratePerMin} {ALLIANCE_RESOURCE_LABELS[n.resource]}/Min ·
                                  Entfernung {dist} · [{n.tileX}, {n.tileY}]
                                </span>
                              </div>
                              <button
                                type="button"
                                className="ali-btn-subtle ali-btn-compact"
                                onClick={() => {
                                  onJumpToTile(n.tileX, n.tileY);
                                  setOpen(false);
                                }}
                              >
                                Zeigen
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ==================== TAB 2: ALLIANZ-SUCHE & ERSTELLUNG ==================== */}
              {activeTab === 'discover' && (
                <div className="ali-stack">
                  {!myAlliance && (
                    <div className="alidash-subswitch" role="tablist" aria-label="Suche oder Erstellung">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={discoverMode === 'search'}
                        className={`alidash-subswitch-btn${discoverMode === 'search' ? ' active' : ''}`}
                        onClick={() => {
                          setDiscoverMode('search');
                          void runSearch(searchQuery, onlyOpen, sortBy);
                        }}
                      >
                        Allianz suchen
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={discoverMode === 'create'}
                        className={`alidash-subswitch-btn${discoverMode === 'create' ? ' active' : ''}`}
                        onClick={() => setDiscoverMode('create')}
                      >
                        Neue Allianz erstellen
                      </button>
                    </div>
                  )}

                  {myAlliance || discoverMode === 'search' ? (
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
                          placeholder="Nach Allianzname, [TAG] oder Anführer suchen..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="ali-btn-primary ali-search-btn"
                          disabled={searching}
                        >
                          {searching ? '...' : 'Suchen'}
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
                          <span>Nur offene Allianzen</span>
                        </label>
                        <div className="ali-sort-group" role="group" aria-label="Sortierung">
                          {(
                            [
                              { id: 'power', label: 'Macht' },
                              { id: 'members', label: 'Mitglieder' },
                              { id: 'newest', label: 'Neu' },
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
                          Keine Allianzen gefunden.
                          {!myAlliance && (
                            <>
                              {' '}
                              <button
                                type="button"
                                className="ali-link-btn"
                                onClick={() => setDiscoverMode('create')}
                              >
                                Erste Allianz gründen →
                              </button>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className="ali-directory-list">
                          {visibleAlliances.map((a) => {
                            const isMine = myAlliance?.allianceId === a.allianceId;
                            const isFull = a.memberCount >= a.memberLimit;
                            const canJoinNow = !myAlliance && a.openJoin && !isFull;

                            return (
                              <article key={a.allianceId} className="ali-dir-card">
                                <div className="ali-dir-main">
                                  <div className="ali-dir-title-row">
                                    <span
                                      className="ali-crest-sm mono"
                                      style={{ borderColor: a.emblemColor, color: a.emblemColor }}
                                    >
                                      {a.tag}
                                    </span>
                                    <strong className="ali-dir-name">{a.name}</strong>
                                    {isMine && (
                                      <span className="ali-dir-mine">· Deine Allianz</span>
                                    )}
                                  </div>
                                  <p className="ali-dir-desc">{a.description}</p>
                                  <div className="ali-dir-meta mono">
                                    Anführer: {a.leaderTribeName} · {a.memberCount}/{a.memberLimit}{' '}
                                    Stämme · KK {a.totalPower.toLocaleString('de-DE')} · Gebiet R
                                    {a.territoryRadius} · {a.totalSkillLevels} Skills
                                  </div>
                                </div>
                                <div className="ali-dir-actions">
                                  {canJoinNow ? (
                                    <button
                                      type="button"
                                      className="ali-btn-primary ali-btn-compact"
                                      disabled={busyKey === `join:${a.allianceId}`}
                                      onClick={() => void handleJoin(a.allianceId)}
                                    >
                                      Beitreten
                                    </button>
                                  ) : !myAlliance ? (
                                    <span className="ali-dir-status">
                                      {isFull ? 'Voll' : 'Geschlossen'}
                                    </span>
                                  ) : null}
                                  <button
                                    type="button"
                                    className="ali-btn-subtle ali-btn-compact"
                                    onClick={() => {
                                      onJumpToTile(a.territoryCenter.tileX, a.territoryCenter.tileY);
                                      setOpen(false);
                                    }}
                                  >
                                    Karte
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <form className="ali-form ali-stack" onSubmit={handleCreateSubmit}>
                      <div className="ali-create-note">
                        Als Gründer erhältst du automatisch <strong>Rang 5: Anführer</strong>. Dein
                        Dorf bei{' '}
                        <span className="mono">
                          X:{homeTile.x} · Y:{homeTile.y}
                        </span>{' '}
                        bildet das Zentrum eures neuen Allianzgebiets.
                      </div>

                      <div className="ali-form-grid">
                        <label className="ali-field">
                          <span>Allianzname (3–32 Zeichen)</span>
                          <input
                            className="ali-input"
                            type="text"
                            required
                            minLength={3}
                            maxLength={32}
                            placeholder="z. B. Caldera-Wächter"
                            value={createName}
                            onChange={(e) => setCreateName(e.target.value)}
                          />
                        </label>
                        <label className="ali-field">
                          <span>Kürzel [TAG] (2–5 Zeichen)</span>
                          <input
                            className="ali-input mono"
                            type="text"
                            required
                            minLength={2}
                            maxLength={5}
                            placeholder="CLD"
                            value={createTag}
                            onChange={(e) =>
                              setCreateTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                            }
                          />
                        </label>
                      </div>

                      <label className="ali-field">
                        <span>Beschreibung (optional)</span>
                        <textarea
                          className="ali-textarea"
                          rows={2}
                          maxLength={160}
                          placeholder="Ziele, Spielstil oder Anforderungen deiner Allianz..."
                          value={createDesc}
                          onChange={(e) => setCreateDesc(e.target.value)}
                        />
                      </label>

                      <div className="ali-field">
                        <span>Wappenfarbe</span>
                        <div className="ali-color-row">
                          {ALLIANCE_EMBLEM_COLORS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              className={`ali-color-btn${createColor === c.hex ? ' active' : ''}`}
                              style={{ '--ali-swatch': c.hex } as React.CSSProperties}
                              onClick={() => setCreateColor(c.hex)}
                            >
                              <span className="ali-color-dot" />
                              <span>{c.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="ali-checkbox-row">
                        <input
                          type="checkbox"
                          checked={createOpenJoin}
                          onChange={(e) => setCreateOpenJoin(e.target.checked)}
                        />
                        <span>
                          Offener Beitritt (Spieler dürfen über die Allianz-Suche direkt beitreten)
                        </span>
                      </label>

                      <div className="ali-rank-preview">
                        <span className="ali-rank-preview-title">5 Ränge in deiner Allianz:</span>
                        <span className="ali-rank-preview-line">
                          R5 Anführer · R4 Vize-Anführer · R3 Kriegsherr · R2 Jäger · R1 Rekrut
                        </span>
                      </div>

                      <button
                        type="submit"
                        className="ali-btn-primary"
                        disabled={busyKey === 'create'}
                      >
                        {busyKey === 'create'
                          ? 'Allianz wird gegründet...'
                          : 'Allianz jetzt gründen'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* ==================== TAB 3: VISUELLER ALLIANZ-SKILLBAUM ==================== */}
              {activeTab === 'skilltree' && (
                <div className="ali-stack">
                  <div className="alidash-tree-header">
                    <div>
                      <strong className="alidash-tree-heading">
                        Allianz-Skillbaum · Allianzgebiet
                      </strong>
                      <p className="alidash-tree-sub">
                        Wähle einen Knoten im Skillbaum aus, spende Dorf-Rohstoffe oder Allianz-Lagerbestände für XP und schalte Gebiets-Erweiterungen frei.
                      </p>
                    </div>
                    <div className="ali-stock-strip mono">
                      <span>Fleisch {Math.floor(resources.meat)}</span>
                      <span>· Holz {Math.floor(resources.wood)}</span>
                      <span>· Stein {Math.floor(resources.stone)}</span>
                      <span>· Fell {Math.floor(resources.fur)}</span>
                    </div>
                  </div>

                  {/* Branch Switcher Bar: 3-Branch Overview or Single-Branch Deep View */}
                  <div className="alidash-branch-switcher" role="tablist" aria-label="Skillbaum-Zweig wählen">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={skillBranchView === 'all'}
                      className={`alidash-branch-tab${skillBranchView === 'all' ? ' is-active' : ''}`}
                      onClick={() => setSkillBranchView('all')}
                    >
                      <span>Alle 3 Zweige</span>
                      <span className="alidash-branch-tab-lvl mono">
                        {myAlliance?.totalSkillLevels || 0}
                      </span>
                    </button>
                    {ALLIANCE_SKILL_BRANCHES.map((b) => {
                      const bNodes = skillsByBranch[b.id];
                      const curSum = bNodes.reduce(
                        (acc, n) => acc + (myAlliance?.skills[n.id]?.level || 0),
                        0
                      );
                      const maxSum = bNodes.reduce((acc, n) => acc + n.maxLevel, 0);
                      const shortTitle =
                        b.id === 'territory'
                          ? 'Gebiet & Bau'
                          : b.id === 'economy'
                          ? 'Wirtschaft'
                          : 'Krieg & Schutz';
                      return (
                        <button
                          key={b.id}
                          type="button"
                          role="tab"
                          aria-selected={skillBranchView === b.id}
                          className={`alidash-branch-tab is-branch-${b.id}${
                            skillBranchView === b.id ? ' is-active' : ''
                          }`}
                          onClick={() => {
                            setSkillBranchView(b.id);
                            if (selectedSkillDef.branch !== b.id && bNodes[0]) {
                              setSelectedSkillId(bNodes[0].id);
                            }
                          }}
                        >
                          <span>{shortTitle}</span>
                          <span className="alidash-branch-tab-lvl mono">
                            {curSum}/{maxSum}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Interactive Visual Skill Tree + Stacked Inspector */}
                  <div className="alidash-tree-layout">
                    <div
                      className={`alidash-graph-canvas ${
                        skillBranchView === 'all' ? 'is-three-branch' : 'is-single-branch'
                      }`}
                      role="region"
                      aria-label="Visueller Allianz-Skillbaum"
                    >
                      {visibleSkillBranches.map((branch) => {
                        const nodes = skillsByBranch[branch.id];
                        const branchCur = nodes.reduce(
                          (acc, n) => acc + (myAlliance?.skills[n.id]?.level || 0),
                          0
                        );
                        const branchMax = nodes.reduce((acc, n) => acc + n.maxLevel, 0);
                        const compactBranchTitle =
                          branch.id === 'territory'
                            ? 'Gebiet & Bau'
                            : branch.id === 'economy'
                            ? 'Wirtschaft'
                            : 'Krieg & Schutz';
                        return (
                          <div
                            key={branch.id}
                            className={`alidash-branch-col is-branch-${branch.id}`}
                          >
                            <div className="alidash-branch-head">
                              <span className="alidash-branch-title">
                                {skillBranchView === 'all' ? compactBranchTitle : branch.title}
                              </span>
                              <span className="alidash-branch-progress mono">
                                St. {branchCur}/{branchMax}
                              </span>
                            </div>

                            <div className="alidash-branch-nodes">
                              {nodes.map((def, idx) => {
                                const st = myAlliance?.skills[def.id] || { level: 0, xp: 0 };
                                const pre = isSkillPrerequisiteMet(
                                  def.id,
                                  myAlliance?.skills || {}
                                );
                                const isMax = st.level >= def.maxLevel;
                                const reqXp = getSkillXpRequiredForNextLevel(def.id, st.level);
                                const pct = isMax
                                  ? 100
                                  : reqXp > 0
                                  ? Math.min(100, Math.round((st.xp / reqXp) * 100))
                                  : 0;
                                const isReady =
                                  Boolean(myAlliance) &&
                                  !isMax &&
                                  pre.met &&
                                  reqXp > 0 &&
                                  st.xp >= reqXp;
                                const isSelected = selectedSkillDef.id === def.id;
                                const isPriority = myAlliance?.prioritySkillId === def.id;
                                const nodeStatus = !pre.met
                                  ? 'locked'
                                  : isMax
                                  ? 'maxed'
                                  : isReady
                                  ? 'ready'
                                  : st.level > 0
                                  ? 'active'
                                  : 'available';

                                const prevNode = idx > 0 ? nodes[idx - 1] : null;
                                const prevLevel = prevNode
                                  ? myAlliance?.skills[prevNode.id]?.level || 0
                                  : 0;
                                const edgeActive =
                                  prevNode && def.prerequisite
                                    ? prevLevel >= def.prerequisite.minLevel
                                    : false;

                                const statusText = isPriority
                                  ? '★ Fokus'
                                  : isReady
                                  ? 'Bereit!'
                                  : isMax
                                  ? 'Max'
                                  : !pre.met
                                  ? `Ab St.${def.prerequisite?.minLevel || 1}`
                                  : st.level > 0
                                  ? `+${st.level * def.perLevelValue} ${def.valueUnit}`
                                  : `${pct}% XP`;

                                return (
                                  <React.Fragment key={def.id}>
                                    {idx > 0 && (
                                      <div
                                        className={`alidash-edge${
                                          edgeActive ? ' is-unlocked' : ''
                                        }`}
                                        aria-hidden="true"
                                      >
                                        <svg width="24" height="26" viewBox="0 0 24 26">
                                          <line
                                            x1="12"
                                            y1="0"
                                            x2="12"
                                            y2="20"
                                            stroke={
                                              edgeActive
                                                ? '#fb923c'
                                                : 'rgba(255,255,255,0.18)'
                                            }
                                            strokeWidth="2.4"
                                            strokeDasharray={edgeActive ? undefined : '3 3'}
                                          />
                                          <path
                                            d="M7.5 16l4.5 6 4.5-6"
                                            fill="none"
                                            stroke={
                                              edgeActive
                                                ? '#fbbf24'
                                                : 'rgba(255,255,255,0.24)'
                                            }
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                          />
                                        </svg>
                                      </div>
                                    )}

                                    <button
                                      type="button"
                                      className={`alidash-node is-${nodeStatus}${
                                        isSelected ? ' is-selected' : ''
                                      }${isPriority ? ' is-priority' : ''}`}
                                      aria-pressed={isSelected}
                                      onClick={() => {
                                        setSelectedSkillId(def.id);
                                      }}
                                    >
                                      <div className="alidash-node-top">
                                        <span className="alidash-node-tier mono">
                                          T{def.tier}
                                        </span>
                                        <span className="alidash-node-lvl mono">
                                          {st.level}/{def.maxLevel}
                                        </span>
                                      </div>

                                      <div className="alidash-node-medallion-wrap">
                                        <span className="alidash-node-icon">
                                          {renderSkillGlyph(def.id)}
                                        </span>
                                      </div>

                                      <span className="alidash-node-name">{def.name}</span>

                                      {skillBranchView !== 'all' && (
                                        <span className="alidash-node-effect">
                                          {def.shortEffect}
                                        </span>
                                      )}

                                      <span className="alidash-node-meta mono">
                                        {statusText}
                                      </span>

                                      <div className="alidash-node-bar" aria-hidden="true">
                                        <div
                                          className="alidash-node-bar-fill"
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                    </button>
                                  </React.Fragment>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Selected Skill Inspector & Donation / Upgrade Controls */}
                    <aside
                      ref={skillInspectorRef}
                      className="alidash-inspector"
                      aria-label="Skill-Details"
                    >
                      <div className="alidash-inspector-eyebrow mono">
                        <span>AUSGEWÄHLTER KNOTEN · TIER {selectedSkillDef.tier}</span>
                        <span>
                          {selectedSkillDef.branch === 'territory'
                            ? 'Gebiet & Bauwerke'
                            : selectedSkillDef.branch === 'economy'
                            ? 'Lager & Wirtschaft'
                            : 'Krieg & Lazarett'}
                        </span>
                      </div>
                      <div className="alidash-inspector-head">
                        <span className="alidash-inspector-icon">
                          {renderSkillGlyph(selectedSkillDef.id)}
                        </span>
                        <div className="alidash-inspector-titles">
                          <div className="ali-skill-title-row">
                            <span className="ali-skill-tier mono">Tier {selectedSkillDef.tier}</span>
                            <h3 className="ali-skill-name">{selectedSkillDef.name}</h3>
                          </div>
                          <p className="ali-skill-effect">{selectedSkillDef.shortEffect}</p>
                        </div>
                      </div>

                      <p className="ali-skill-desc">{selectedSkillDef.description}</p>

                      <div className="alidash-inspector-metrics">
                        <div className="alidash-metric-row">
                          <span>Aktuelle Stufe</span>
                          <strong className="mono">
                            Stufe {selectedSkillState.level} / {selectedSkillDef.maxLevel}
                          </strong>
                        </div>
                        <div className="alidash-metric-row">
                          <span>Aktiver Gebietsbonus</span>
                          <strong className="mono">
                            +{selectedSkillState.level * selectedSkillDef.perLevelValue}{' '}
                            {selectedSkillDef.valueUnit}
                          </strong>
                        </div>
                        {!selectedSkillIsMax && (
                          <div className="alidash-metric-row">
                            <span>Nächste Stufe</span>
                            <strong className="mono">
                              +{(selectedSkillState.level + 1) * selectedSkillDef.perLevelValue}{' '}
                              {selectedSkillDef.valueUnit}
                            </strong>
                          </div>
                        )}
                      </div>

                      {!myAlliance ? (
                        <div className="alidash-preview-cta">
                          <p>
                            Tritt einer Allianz bei oder gründe eine neue, um Rohstoffe zu spenden
                            und diesen Gebiets-Skill freizuschalten.
                          </p>
                          <button
                            type="button"
                            className="ali-btn-primary"
                            onClick={() => setActiveTab('discover')}
                          >
                            Allianz suchen oder gründen
                          </button>
                        </div>
                      ) : !selectedSkillPre.met ? (
                        <div className="ali-skill-lock-note">
                          Gesperrt · Benötigt {selectedSkillPre.requiredSkillName} Stufe{' '}
                          {selectedSkillPre.requiredLevel} (aktuell St.{' '}
                          {selectedSkillPre.currentLevel}).
                        </div>
                      ) : selectedSkillIsMax ? (
                        <div className="ali-skill-max-note mono">
                          Maximalstufe erreicht (+
                          {selectedSkillState.level * selectedSkillDef.perLevelValue}{' '}
                          {selectedSkillDef.valueUnit}).
                        </div>
                      ) : (
                        <>
                          <div className="ali-xp-row">
                            <div className="ali-xp-bar">
                              <div
                                className="ali-xp-fill"
                                style={{ width: `${selectedSkillPct}%` }}
                              />
                            </div>
                            <span className="ali-xp-text mono">
                              {selectedSkillState.xp} / {selectedSkillReqXp} XP ({selectedSkillPct}
                              %)
                            </span>
                          </div>

                          {selectedSkillReady ? (
                            <div className="ali-upgrade-bar">
                              {canUpgradeSkills ? (
                                <button
                                  type="button"
                                  className="ali-btn-primary"
                                  disabled={busyKey === `upgrade:${selectedSkillDef.id}`}
                                  onClick={() => void handleUpgradeSkill(selectedSkillDef.id)}
                                >
                                  {selectedSkillState.level === 0
                                    ? 'Jetzt freischalten (Stufe 1)'
                                    : `Auf Stufe ${selectedSkillState.level + 1} ausbauen`}
                                </button>
                              ) : (
                                <div className="ali-ready-hint">
                                  XP voll! Anführer (R5) oder Vize-Anführer (R4) können Stufe{' '}
                                  {selectedSkillState.level + 1} freischalten.
                                </div>
                              )}
                            </div>
                          ) : (
                            <>
                              <div className="alidash-donate-box">
                                <span className="alidash-donate-label">
                                  Rohstoffe aus deinem Dorf spenden
                                </span>
                                <div className="alidash-donate-grid">
                                  {ALLIANCE_CONTRIBUTION_PACKS.map((pack) => {
                                    const have = Math.floor(Number(resources[pack.resource] || 0));
                                    const enough = have >= pack.amount;
                                    return (
                                      <button
                                        key={pack.resource}
                                        type="button"
                                        className={`ali-donate-btn${!enough ? ' is-short' : ''}`}
                                        disabled={!enough || busyKey !== null}
                                        onClick={() =>
                                          void handleDonateSkill(
                                            selectedSkillDef.id,
                                            pack.resource,
                                            pack.amount
                                          )
                                        }
                                      >
                                        <span className="ali-donate-res">
                                          {pack.amount} {pack.label}
                                        </span>
                                        <span className="ali-donate-xp mono">
                                          +{pack.xpGain} XP
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Schnell-Förderung aus dem gemeinsamen Allianz-Lager */}
                              <div className="alidash-wh-skillbox">
                                <div className="alidash-wh-skillbox-head">
                                  <span className="alidash-donate-label">
                                    Aus gemeinsamem Allianz-Lager fördern
                                  </span>
                                  <button
                                    type="button"
                                    className="ali-link-btn"
                                    onClick={() => setActiveTab('warehouse')}
                                  >
                                    Lager öffnen →
                                  </button>
                                </div>
                                <div className="alidash-wh-ministock mono">
                                  <span>Fl {Math.floor(warehouse.meat)}</span>
                                  <span>· Ho {Math.floor(warehouse.wood)}</span>
                                  <span>· St {Math.floor(warehouse.stone)}</span>
                                  <span>· Fe {Math.floor(warehouse.fur)}</span>
                                </div>
                                {canSpendWarehouse ? (
                                  <>
                                    <button
                                      type="button"
                                      className="ali-btn-primary ali-btn-compact"
                                      disabled={
                                        busyKey !== null ||
                                        warehouse.meat +
                                          warehouse.wood +
                                          warehouse.stone +
                                          warehouse.fur <
                                          1
                                      }
                                      onClick={() =>
                                        void handleFundSkillFromWarehouse(selectedSkillDef.id, {
                                          autoFill: true,
                                        })
                                      }
                                    >
                                      Fehlende XP aus Allianz-Lager füllen
                                    </button>
                                    <div className="alidash-donate-grid">
                                      {RESOURCE_KEYS.map((rk) => {
                                        const stock = Math.floor(warehouse[rk] || 0);
                                        const spendAmt = Math.min(100, stock);
                                        const xpEst = Math.max(
                                          1,
                                          Math.round(spendAmt * ALLIANCE_WAREHOUSE_XP_PER_UNIT[rk])
                                        );
                                        return (
                                          <button
                                            key={rk}
                                            type="button"
                                            className={`ali-donate-btn${
                                              stock < 1 ? ' is-short' : ''
                                            }`}
                                            disabled={stock < 1 || busyKey !== null}
                                            onClick={() =>
                                              void handleFundSkillFromWarehouse(
                                                selectedSkillDef.id,
                                                { resource: rk, amount: spendAmt }
                                              )
                                            }
                                          >
                                            <span className="ali-donate-res">
                                              {spendAmt || 100} {ALLIANCE_RESOURCE_LABELS[rk]}
                                            </span>
                                            <span className="ali-donate-xp mono">
                                              +{xpEst || Math.round(100 * ALLIANCE_WAREHOUSE_XP_PER_UNIT[rk])} XP
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </>
                                ) : (
                                  <p className="alidash-wh-rolehint">
                                    Spende Rohstoffe im Tab „Lager &amp; Gebiet“ — Anführer (R5) und
                                    Vize-Anführer (R4) setzen das Lager ein, um teure Skills sofort
                                    freizuschalten.
                                  </p>
                                )}
                              </div>
                            </>
                          )}

                          {canMarkPriority && (
                            <button
                              type="button"
                              className="ali-btn-subtle"
                              disabled={busyKey === `prio:${selectedSkillDef.id}`}
                              onClick={() => void handleSetPrioritySkill(selectedSkillDef.id)}
                            >
                              {myAlliance.prioritySkillId === selectedSkillDef.id
                                ? 'Fokus-Markierung entfernen'
                                : 'Als Allianz-Fokus markieren'}
                            </button>
                          )}
                        </>
                      )}
                    </aside>
                  </div>

                  {/* Active Combined Territory Bonuses Summary */}
                  <div className="ali-section">
                    <div className="ali-section-head">
                      <h3 className="ali-section-title">Gesamte Allianzgebiets-Boni</h3>
                      <span className="ali-inline-meta mono">
                        Totems {totemCount}/{territoryStats.maxTotems} · Max.{' '}
                        {territoryStats.memberLimit} Stämme
                      </span>
                    </div>
                    <div className="ali-bonus-grid">
                      <div className="ali-bonus-item">
                        <span>Lager-Sammelrate</span>
                        <strong className="mono">+{territoryStats.allianceNodeYieldBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Holz &amp; Stein</span>
                        <strong className="mono">+{territoryStats.woodStoneBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Fleisch &amp; Fell</span>
                        <strong className="mono">+{territoryStats.meatFurBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Feuerholz-Ersparnis</span>
                        <strong className="mono">−{territoryStats.firewoodSavePct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Ausbildung</span>
                        <strong className="mono">+{territoryStats.trainingBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Feldlazarett</span>
                        <strong className="mono">+{territoryStats.healingBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Verteidigung</span>
                        <strong className="mono">+{territoryStats.defenseBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Vulkan-Kraft</span>
                        <strong className="mono">+{territoryStats.volcanoPowerBonusPct} %</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== TAB: ALLIANZ-HANDELSFORUM ==================== */}
              {myAlliance && activeTab === 'tradeforum' && (
                <div className="ali-stack ali-tradeforum-wrap">
                  {/* Dein aktueller Dorf-Lagerraum */}
                  <div className="ali-section ali-tradeforum-storage-card">
                    <div className="ali-section-head">
                      <div>
                        <h3 className="ali-section-title">Dein Dorf-Lagerraum (Direkt-Tausch)</h3>
                        <p className="ali-section-sub">
                          Poste Rohstoff-Anfragen für deine Allianz oder tausche offene Gesuche anderer
                          Mitglieder direkt mit 1 Klick aus deinem Lagerraum.
                        </p>
                      </div>
                      <span className="ali-tradeforum-badge mono">
                        {openTradePostsTotalCount} offen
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
                            <span className="ali-tradeforum-storage-sub">im Lagerraum</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Neue Anfrage im Allianz-Handelsforum posten */}
                  <div className="ali-section ali-tradeforum-composer">
                    <div className="ali-section-head">
                      <h3 className="ali-section-title">Neue Handelsanfrage posten</h3>
                      <span className="ali-inline-meta">Sofort-Hinterlegung aus Lagerraum</span>
                    </div>

                    <div className="ali-tradeforum-presets" role="group" aria-label="Schnellvorlagen">
                      {TRADE_FORUM_PRESETS.map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="ali-tradeforum-preset-chip"
                          onClick={() => {
                            setTradeReqResource(preset.requestResource);
                            setTradeReqAmountInput(String(preset.requestAmount));
                            setTradeOfferResource(preset.offerResource);
                            setTradeOfferAmountInput(String(preset.offerAmount));
                            setTradeNoteInput(preset.note);
                          }}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <form className="ali-tradeforum-form" onSubmit={handleCreateTradePost}>
                      <div className="ali-tradeforum-dual">
                        {/* SUCHE */}
                        <div className="ali-tradeforum-side is-request">
                          <span className="ali-tradeforum-side-kicker">SUCHE (Benötigte Ressource)</span>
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
                              step={50}
                              value={tradeReqAmountInput}
                              onChange={(e) => setTradeReqAmountInput(e.target.value)}
                              aria-label="Gesuchte Menge"
                            />
                            <div className="ali-tradeforum-quick-amts">
                              {[250, 500, 1000].map((amt) => (
                                <button
                                  key={amt}
                                  type="button"
                                  className="ali-btn-subtle ali-btn-xs mono"
                                  onClick={() => setTradeReqAmountInput(String(amt))}
                                >
                                  {amt}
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
                            <span className="ali-tradeforum-side-kicker">BIETE (Aus deinem Lagerraum)</span>
                            <span className="ali-tradeforum-avail mono">
                              Verfügbar: {Math.floor(Number(resources[tradeOfferResource] || 0)).toLocaleString('de-DE')}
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
                              step={50}
                              value={tradeOfferAmountInput}
                              onChange={(e) => setTradeOfferAmountInput(e.target.value)}
                              aria-label="Angebotene Menge"
                            />
                            <div className="ali-tradeforum-quick-amts">
                              {[250, 500, 1000].map((amt) => (
                                <button
                                  key={amt}
                                  type="button"
                                  className="ali-btn-subtle ali-btn-xs mono"
                                  onClick={() => setTradeOfferAmountInput(String(amt))}
                                >
                                  {amt}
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
                          placeholder={`Notiz (optional), z. B. „Suche ${tradeReqAmountInput || 500} ${ALLIANCE_RESOURCE_LABELS[tradeReqResource]}, biete ${tradeOfferAmountInput || 500} ${ALLIANCE_RESOURCE_LABELS[tradeOfferResource]}“`}
                          value={tradeNoteInput}
                          onChange={(e) => setTradeNoteInput(e.target.value)}
                        />
                        <div className="ali-tradeforum-submit-bar">
                          <span className="ali-tradeforum-preview">
                            Vorschau:{' '}
                            <strong>
                              „Suche {Math.max(0, Math.floor(Number(tradeReqAmountInput) || 0))}{' '}
                              {ALLIANCE_RESOURCE_LABELS[tradeReqResource]}, biete{' '}
                              {Math.max(0, Math.floor(Number(tradeOfferAmountInput) || 0))}{' '}
                              {ALLIANCE_RESOURCE_LABELS[tradeOfferResource]}“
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
                              ? 'Wird gepostet...'
                              : 'Anfrage im Handelsforum posten'}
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
                          Offene Handelsanfragen ({openTradePosts.length})
                        </h3>
                        <p className="ali-section-sub">
                          Ein Klick tauscht die gesuchte Ressource direkt aus deinem Dorf-Lagerraum gegen
                          das hinterlegte Angebot.
                        </p>
                      </div>
                    </div>

                    <div className="ali-activity-filters" role="group" aria-label="Handelsanfragen filtern">
                      <button
                        type="button"
                        className={`ali-activity-filter-btn${
                          tradeFilterResource === 'all' ? ' active' : ''
                        }`}
                        onClick={() => setTradeFilterResource('all')}
                      >
                        <span>Alle Gesuche</span>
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
                            <span>Suche {ALLIANCE_RESOURCE_LABELS[rk]}</span>
                            <span className="mono">{cnt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {openTradePosts.length === 0 ? (
                      <div className="ali-empty-state">
                        Aktuell keine offenen Anfragen für diesen Filter. Poste oben deine eigene
                        Ressourcen-Anfrage!
                      </div>
                    ) : (
                      <div className="ali-tradeforum-list">
                        {openTradePosts.map((post) => {
                          const rMeta = ALLIANCE_RANKS[post.creatorRank] || ALLIANCE_RANKS[2];
                          const myStockForRequest = Math.floor(
                            Number(resources[post.requestResource] || 0)
                          );
                          const canAffordSwap = myStockForRequest >= post.requestAmount;
                          const isMine = post.creatorUid === session.uid;
                          const headline = `Suche ${post.requestAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[post.requestResource]}, biete ${post.offerAmount.toLocaleString('de-DE')} ${ALLIANCE_RESOURCE_LABELS[post.offerResource]}`;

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
                                    <span className="ali-tradeforum-mine-tag">Deine Anfrage</span>
                                  )}
                                </div>
                                <span className="ali-activity-time mono">
                                  {formatActivityTimestamp(post.createdAt)}
                                </span>
                              </div>

                              <div className="ali-tradeforum-headline">„{headline}“</div>
                              {post.note && post.note !== headline && (
                                <p className="ali-tradeforum-note">{post.note}</p>
                              )}

                              <div className="ali-tradeforum-exchange-row">
                                <div className="ali-tradeforum-box is-give">
                                  <span className="ali-tradeforum-box-label">
                                    Du gibst aus Lagerraum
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
                                    Im Lagerraum: {myStockForRequest.toLocaleString('de-DE')}{' '}
                                    {ALLIANCE_RESOURCE_LABELS[post.requestResource]}
                                  </span>
                                </div>

                                <div className="ali-tradeforum-arrow" aria-hidden="true">
                                  ⇄
                                </div>

                                <div className="ali-tradeforum-box is-get">
                                  <span className="ali-tradeforum-box-label">
                                    Du erhältst sofort
                                  </span>
                                  <strong className="ali-tradeforum-box-val mono">
                                    +{post.offerAmount.toLocaleString('de-DE')}{' '}
                                    {ALLIANCE_RESOURCE_LABELS[post.offerResource]}
                                  </strong>
                                  <span className="ali-tradeforum-box-stock mono">
                                    Direkt gutgeschrieben (+15 Allianz-XP)
                                  </span>
                                </div>
                              </div>

                              <div className="ali-tradeforum-actions">
                                <button
                                  type="button"
                                  className="ali-btn-primary ali-tradeforum-swap-btn"
                                  disabled={!canAffordSwap || busyKey !== null}
                                  onClick={() => void handleAcceptTradePost(post)}
                                >
                                  {busyKey === `trade:accept:${post.postId}`
                                    ? 'Tausche aus Lagerraum...'
                                    : canAffordSwap
                                    ? `Aus Lagerraum tauschen (−${post.requestAmount} ${ALLIANCE_RESOURCE_LABELS[post.requestResource]} / +${post.offerAmount} ${ALLIANCE_RESOURCE_LABELS[post.offerResource]})`
                                    : `Nicht genug ${ALLIANCE_RESOURCE_LABELS[post.requestResource]} im Lagerraum (${myStockForRequest}/${post.requestAmount})`}
                                </button>

                                {(isMine || myRank >= 4) && (
                                  <button
                                    type="button"
                                    className="ali-btn-subtle"
                                    disabled={busyKey !== null}
                                    onClick={() => void handleCancelTradePost(post)}
                                  >
                                    {isMine ? 'Zurückziehen & erstatten' : 'Entfernen'}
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
                          Zuletzt getauschte Ressourcen ({completedTradePosts.length})
                        </h3>
                      </div>
                      <div className="ali-tradeforum-history">
                        {completedTradePosts.map((post) => (
                          <div key={post.postId} className="ali-tradeforum-history-row">
                            <div className="ali-tradeforum-history-main">
                              <strong>{post.acceptedByTribeName || 'Mitglied'}</strong> erfüllte die
                              Anfrage von <strong>{post.creatorTribeName}</strong>:{' '}
                              <span className="mono">
                                {post.requestAmount.toLocaleString('de-DE')}{' '}
                                {ALLIANCE_RESOURCE_LABELS[post.requestResource]} ⇄{' '}
                                {post.offerAmount.toLocaleString('de-DE')}{' '}
                                {ALLIANCE_RESOURCE_LABELS[post.offerResource]}
                              </span>
                            </div>
                            <span className="ali-activity-time mono">
                              {formatActivityTimestamp(post.completedAt || post.createdAt)}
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
                      <h3 className="ali-section-title">Allianz-Logbuch</h3>
                      <p className="ali-section-sub">
                        Chronologische Übersicht über Spenden, Mitglieder, abgeschlossene Projekte und Gebietsbauten.
                      </p>
                    </div>
                  </div>

                  <div className="ali-activity-filters" role="group" aria-label="Aktivitäten filtern">
                    {(
                      [
                        { id: 'all', label: 'Alle' },
                        { id: 'donation', label: 'Spenden' },
                        { id: 'member', label: 'Mitglieder' },
                        { id: 'project', label: 'Projekte' },
                        { id: 'territory', label: 'Gebiet' },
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
                    <div className="ali-empty-state">
                      Noch keine Einträge in dieser Kategorie. Spenden, Beitritte, Skill-Ausbauten und Bauprojekte werden hier automatisch protokolliert.
                    </div>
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
                                  {formatActivityTimestamp(entry.createdAt)}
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
                                  {meta.label}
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

              {/* ==================== TAB 4: PRIVATER ALLIANZ-CHAT ==================== */}
              {myAlliance && activeTab === 'chat' && (
                <div className="ali-chat-wrap">
                  <div className="ali-chat-list" ref={chatListRef}>
                    {allianceChat.length === 0 ? (
                      <div className="ali-empty-state">
                        Noch keine Nachrichten im Allianz-Chat. Nur Mitglieder von [{myAlliance.tag}]{' '}
                        können diesen privaten Kanal lesen.
                      </div>
                    ) : (
                      allianceChat.map((m) => {
                        const isMine = m.uid === session.uid;
                        const rMeta = ALLIANCE_RANKS[m.rank] || ALLIANCE_RANKS[1];
                        const dt = new Date(m.createdAt || Date.now());
                        const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
                          dt.getMinutes()
                        ).padStart(2, '0')}`;
                        return (
                          <div
                            key={m.messageId}
                            className={`ali-chat-msg${isMine ? ' is-mine' : ''}${
                              m.isSystem ? ' is-system' : ''
                            }`}
                          >
                            <div className="ali-chat-meta">
                              <span className="ali-chat-sender">
                                {m.tribeName}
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
                            <div className="ali-chat-text">{m.text}</div>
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
                      placeholder={`Nachricht an [${myAlliance.tag}] ${myAlliance.name}...`}
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                    />
                    <button type="submit" className="ali-btn-primary ali-chat-send-btn">
                      Senden
                    </button>
                  </form>
                </div>
              )}
            </div>
    </section>,
    mountEl
  );
};
