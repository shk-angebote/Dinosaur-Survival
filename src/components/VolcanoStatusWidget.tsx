import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMultiplayer } from '../hooks/useMultiplayer';
import type { TroopKey, VolcanoMobilizationSnapshot } from '../game/gameRuntime';
import type { WorldVolcanoStateDTO } from '../shared/apiTypes';
import {
  computeVolcanoAllianceBuffs,
  previewVolcanoSquadBuffs,
  VOLCANO_GARRISON_TIERS,
  VOLCANO_HERO_BUFF_PROFILES,
} from '../shared/volcanoBuffs';
import { SwipeableTabStrip, type SwipeableTabItem } from './SwipeableTabStrip';
import { VolcanoStrengthChart } from './VolcanoStrengthChart';
import { useTabSwipe } from '../hooks/useTabSwipe';
import { useI18n } from '../shared/i18n';

interface VolcanoStatusWidgetProps {
  visible?: boolean;
  mobilization: VolcanoMobilizationSnapshot | null;
  onFocusVolcano: () => void;
  onOpenVolcano: () => void;
  onAdjustTroop: (troopType: TroopKey, delta: number) => void;
  onFillAllTroops: () => void;
  onClearTroops: () => void;
}

type EventTabId = 'volcano' | 'buffs' | 'territory';
type PanelTab = 'control' | 'rewards';

const UNIT_ROWS: Array<{ key: TroopKey; label: string }> = [
  { key: 'slinger', label: 'Steinschleuderer' },
  { key: 'clubman', label: 'Keulenkämpfer' },
  { key: 'dinorider', label: 'Dino-Reiter' },
];

const DEFAULT_MOBILIZATION: VolcanoMobilizationSnapshot = {
  status: 'idle',
  marchPhase: null,
  assignedTroops: { slinger: 0, clubman: 0, dinorider: 0 },
  availableTroops: { slinger: 0, clubman: 0, dinorider: 0 },
  totalTroops: { slinger: 0, clubman: 0, dinorider: 0 },
  assignedTotal: 0,
  availableTotal: 0,
  assignedHeroes: 0,
  assignedHeroNames: [],
  maxHeroes: 3,
  squadPower: 0,
};

function formatMarchPhaseDe(phase: VolcanoMobilizationSnapshot['marchPhase']): string {
  if (phase === 'marching_out') return 'Hinmarsch zur Zitadelle';
  if (phase === 'attacking') return 'Im Gefecht am Vulkan';
  if (phase === 'marching_back') return 'Rückmarsch ins Dorf';
  return 'Trupp im Einsatz';
}

const CYCLE_INTERVAL_MS = 28 * 24 * 60 * 60 * 1000;
const BATTLE_DURATION_MS = 6 * 60 * 60 * 1000;

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  compact: string;
}

function splitCountdown(ms: number): CountdownParts {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const compact = days > 0 ? `${days}T ${hh}Std` : `${hh}:${mm}:${ss}`;
  return { days, hours, minutes, seconds, compact };
}

function formatNumberDe(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('de-DE');
}

function formatDateTimeDe(ts: number): string {
  try {
    return new Date(ts).toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatTimeDe(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const VolcanoStatusWidget: React.FC<VolcanoStatusWidgetProps> = ({
  visible = true,
  mobilization,
  onFocusVolcano,
  onOpenVolcano,
  onAdjustTroop,
  onFillAllTroops,
  onClearTroops,
}) => {
  const { session, volcano, alliances, allianceNodes, myAlliance, refreshVolcanoState } =
    useMultiplayer();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [activeEventTab, setActiveEventTab] = useState<EventTabId>('volcano');
  const [activeTab, setActiveTab] = useState<PanelTab>('control');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const findHost = () => {
      const host = document.querySelector<HTMLElement>('.phone-shell');
      if (host) {
        setPortalHost(host);
      } else {
        rafId = window.requestAnimationFrame(findHost);
      }
    };
    findHost();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [visible]);

  // Live 1-Sekunden-Takt für präzisen Countdown
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Beim Öffnen aktuellen Serverstatus nachladen
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRefreshing(true);
    void refreshVolcanoState().finally(() => {
      if (!cancelled) setRefreshing(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, refreshVolcanoState]);

  // Escape schließt das Panel
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const effective: WorldVolcanoStateDTO = useMemo(() => {
    if (volcano) {
      let phase = volcano.phase;
      let battleEndsAt = Number(volcano.battleEndsAt) || nowMs + BATTLE_DURATION_MS;
      const nextBattleStartAt = Number(volcano.nextBattleStartAt) || nowMs + CYCLE_INTERVAL_MS;
      if (phase === 'battle' && nowMs >= battleEndsAt) {
        phase = 'peace';
      } else if (phase === 'peace' && nowMs >= nextBattleStartAt) {
        phase = 'battle';
        battleEndsAt = nextBattleStartAt + BATTLE_DURATION_MS;
      }
      return {
        ...volcano,
        phase,
        battleEndsAt,
        nextBattleStartAt,
      };
    }
    return {
      cycleNumber: 1,
      cycleIntervalMs: CYCLE_INTERVAL_MS,
      battleDurationMs: BATTLE_DURATION_MS,
      phase: 'battle',
      cycleStartedAt: nowMs,
      battleEndsAt: nowMs + BATTLE_DURATION_MS,
      nextBattleStartAt: nowMs + CYCLE_INTERVAL_MS,
      holderUid: null,
      holderTribeName: null,
      holderSince: null,
      garrisonPower: 380,
      garrisonHeroNames: ['Vulkan-Wächter'],
      garrisonTroops: { slinger: 20, clubman: 24, dinorider: 10 },
      reignCount: 0,
      recentBattles: [],
      updatedAt: nowMs,
    };
  }, [volcano, nowMs]);

  const isBattle = effective.phase === 'battle';
  const targetTimestamp = isBattle ? effective.battleEndsAt : effective.nextBattleStartAt;
  const remainingMs = Math.max(0, targetTimestamp - nowMs);
  const countdown = splitCountdown(remainingMs);

  const cycleTotalMs = isBattle
    ? Math.max(1000, effective.battleDurationMs || BATTLE_DURATION_MS)
    : Math.max(1000, (effective.cycleIntervalMs || CYCLE_INTERVAL_MS) - (effective.battleDurationMs || BATTLE_DURATION_MS));
  const progressPct = Math.min(100, Math.max(2, ((cycleTotalMs - remainingMs) / cycleTotalMs) * 100));

  const mob = mobilization ?? DEFAULT_MOBILIZATION;
  const isMobilizationMarching = mob.status === 'marching';
  const isMobilizationReady = mob.status === 'ready';
  const stationedGarrison = mob.garrison && mob.garrison.active ? mob.garrison : null;

  const isOwnRuler = Boolean(
    (effective.holderUid && session.uid && effective.holderUid === session.uid) ||
      stationedGarrison
  );
  const hasRuler = Boolean((effective.holderUid && effective.holderTribeName) || stationedGarrison);

  const effectiveForBuffs: WorldVolcanoStateDTO = useMemo(() => {
    if (!effective.holderUid && stationedGarrison) {
      return {
        ...effective,
        holderUid: session.uid || 'local-player',
        holderTribeName: session.tribeName || 'Eigener Stamm',
        holderAllianceId: myAlliance?.allianceId || null,
        holderAllianceTag: myAlliance?.tag || null,
        holderAllianceName: myAlliance?.name || null,
        garrisonHeroIds: stationedGarrison.heroIds,
        garrisonHeroNames: stationedGarrison.heroNames,
        garrisonTroops: stationedGarrison.troops,
        garrisonPower: stationedGarrison.squadPower || effective.garrisonPower,
      };
    }
    return effective;
  }, [effective, stationedGarrison, session.uid, session.tribeName, myAlliance]);

  const liveBuffs = useMemo(
    () =>
      effectiveForBuffs.activeBuffs ||
      computeVolcanoAllianceBuffs(
        effectiveForBuffs,
        myAlliance
          ? {
              allianceId: myAlliance.allianceId,
              tag: myAlliance.tag,
              name: myAlliance.name,
            }
          : null
      ),
    [effectiveForBuffs, myAlliance]
  );

  const isAllianceRuler = Boolean(
    myAlliance &&
      ((liveBuffs.holderAllianceId && myAlliance.allianceId === liveBuffs.holderAllianceId) ||
        stationedGarrison)
  );
  const isBuffBeneficiary = Boolean(liveBuffs.active && (isOwnRuler || isAllianceRuler));
  const controlLabel = isOwnRuler
    ? 'Eigener Stamm regiert'
    : isAllianceRuler
    ? `Deine Allianz [${liveBuffs.holderAllianceTag || myAlliance?.tag}] regiert`
    : hasRuler
    ? liveBuffs.holderAllianceTag
      ? `Allianz [${liveBuffs.holderAllianceTag}] regiert`
      : 'Fremder Stamm regiert'
    : 'Unbesetzt (Neutral)';
  const rulerDisplay = effectiveForBuffs.holderTribeName
    ? liveBuffs.holderAllianceTag
      ? `[${liveBuffs.holderAllianceTag}] ${effectiveForBuffs.holderTribeName}`
      : effectiveForBuffs.holderTribeName
    : 'Vulkan-Wächter';

  const troops = effectiveForBuffs.garrisonTroops || { slinger: 0, clubman: 0, dinorider: 0 };
  const totalGarrisonTroops =
    (troops.slinger || 0) + (troops.clubman || 0) + (troops.dinorider || 0);
  const recentBattles = Array.isArray(effective.recentBattles) ? effective.recentBattles : [];

  // Detaillierte Boni-Berechnung der aktuell im Vulkan stationierten Helden & Truppen
  // (zeigt selbst bei neutraler Zitadelle die durch die aktuelle Besatzung erreichbaren Werte)
  const stationedPreview = useMemo(
    () =>
      previewVolcanoSquadBuffs(
        Array.isArray(effectiveForBuffs.garrisonHeroIds)
          ? effectiveForBuffs.garrisonHeroIds
          : [],
        Array.isArray(effectiveForBuffs.garrisonHeroNames)
          ? effectiveForBuffs.garrisonHeroNames
          : [],
        troops
      ),
    [effectiveForBuffs.garrisonHeroIds, effectiveForBuffs.garrisonHeroNames, troops]
  );

  const unitBonusBreakdown = useMemo(() => {
    const slingerCount = Math.max(0, Math.floor(Number(troops.slinger || 0)));
    const clubmanCount = Math.max(0, Math.floor(Number(troops.clubman || 0)));
    const dinoriderCount = Math.max(0, Math.floor(Number(troops.dinorider || 0)));
    return {
      clubmanCount,
      clubProdPct: Math.min(10, Math.round(clubmanCount * 0.14)),
      slingerCount,
      slingerProdPct: Math.min(5, Math.round(slingerCount * 0.08)),
      slingerSpeedPct: Math.min(6, Math.round(slingerCount * 0.1)),
      dinoriderCount,
      riderSpeedPct: Math.min(15, Math.round(dinoriderCount * 0.25)),
    };
  }, [troops]);

  const draftBuffPreview = useMemo(
    () => previewVolcanoSquadBuffs([], mob.assignedHeroNames, mob.assignedTroops),
    [mob.assignedHeroNames, mob.assignedTroops]
  );

  const tierProgressPct = stationedPreview.nextTierTroops
    ? Math.min(
        100,
        Math.round((stationedPreview.stationedTroopsTotal / stationedPreview.nextTierTroops) * 100)
      )
    : stationedPreview.tier > 0
    ? 100
    : 0;

  const mobStatusLabel = isMobilizationMarching
    ? 'Im Einsatz'
    : stationedGarrison && !isMobilizationReady
    ? 'Garnison aktiv'
    : isMobilizationReady
    ? 'Einsatzbereit'
    : 'Nicht zugewiesen';
  const targetPower = isOwnRuler
    ? Math.max(380, Math.round(Math.max(effective.garrisonPower || 380, stationedGarrison?.squadPower || 0) * 1.15))
    : Math.max(80, Math.round(effective.garrisonPower || 380));
  const stationedPower = isOwnRuler
    ? Math.max(effective.garrisonPower || 0, stationedGarrison?.squadPower || 0)
    : 0;
  const canFillAll = !isMobilizationMarching && mob.availableTotal > 0 && mob.assignedTotal < mob.availableTotal;
  const canClearAll = !isMobilizationMarching && mob.assignedTotal > 0;

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshVolcanoState();
    } finally {
      setRefreshing(false);
    }
  };

  const handleFocusClick = () => {
    setOpen(false);
    onFocusVolcano();
  };

  const handleOpenCitadelClick = () => {
    setOpen(false);
    onOpenVolcano();
  };

  const territoryRanking = useMemo(() => {
    return [...alliances]
      .sort(
        (a, b) =>
          (b.capturedNodeCount || 0) - (a.capturedNodeCount || 0) ||
          (b.totems?.length || 0) - (a.totems?.length || 0) ||
          (b.totalPower || 0) - (a.totalPower || 0)
      )
      .slice(0, 12);
  }, [alliances]);

  const claimedNodesTotal = useMemo(
    () => allianceNodes.filter((n) => Boolean(n.ownerAllianceId)).length,
    [allianceNodes]
  );

  const eventTabs: SwipeableTabItem<EventTabId>[] = useMemo(
    () => [
      {
        id: 'volcano',
        label: t('events.tab.volcano'),
        leading: (
          <span
            className={`events-tab-dot${isBattle ? ' is-battle' : ' is-peace'}`}
            aria-hidden="true"
          />
        ),
        trailing: <span className="events-tab-timer mono">{countdown.compact}</span>,
      },
      {
        id: 'buffs',
        label: t('events.tab.buffs'),
        leading: (
          <span
            className={`events-tab-dot${isBuffBeneficiary ? ' is-buff-live' : ' is-territory'}`}
            aria-hidden="true"
          />
        ),
        trailing: (
          <span className="events-tab-timer mono">
            {liveBuffs.active
              ? `+${liveBuffs.resourceProdPct}% / +${liveBuffs.troopSpeedPct}%`
              : 'Inaktiv'}
          </span>
        ),
      },
      {
        id: 'territory',
        label: t('events.tab.territory'),
        leading: <span className="events-tab-dot is-territory" aria-hidden="true" />,
        trailing: (
          <span className="events-tab-timer mono">
            {claimedNodesTotal}/{allianceNodes.length}
          </span>
        ),
      },
    ],
    [
      isBattle,
      countdown.compact,
      isBuffBeneficiary,
      liveBuffs.active,
      liveBuffs.resourceProdPct,
      liveBuffs.troopSpeedPct,
      claimedNodesTotal,
      allianceNodes.length,
      t,
    ]
  );

  const eventTabIds = useMemo(() => eventTabs.map((t) => t.id), [eventTabs]);

  const eventSwipe = useTabSwipe({
    tabs: eventTabIds,
    activeId: activeEventTab,
    onSelect: setActiveEventTab,
    enabled: open,
  });

  if (!visible || !portalHost) return null;

  const content = (
    <>
      <button
        type="button"
        className={`events-hud-btn${isBattle ? ' is-battle' : ''}${open ? ' is-open' : ''}`}
        aria-expanded={open}
        aria-controls="events-hub-modal"
        aria-label={`Events öffnen (${isBattle ? 'Schlacht um die Vulkan Zitadelle aktiv' : 'Kaldera-Schild'})`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="events-hud-icon-wrap" aria-hidden="true">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="4" width="18" height="17" rx="3" />
            <line x1="16" y1="2.5" x2="16" y2="6" />
            <line x1="8" y1="2.5" x2="8" y2="6" />
            <line x1="3" y1="9.5" x2="21" y2="9.5" />
            <path d="m12 12.2 1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 18.2 9.6 19.4l.5-2.6-1.9-1.8 2.6-.4L12 12.2Z" />
          </svg>
          {isBattle && <span className="events-hud-live-dot" />}
        </span>
        <span className="events-hud-label">{t('hud.events')}</span>
      </button>

      {open && (
        <div
          className="events-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('events.title')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <aside id="events-hub-modal" className="events-modal">
            <div className="volc-hud-header">
              <div className="volc-hud-heading-block">
                <h2 className="volc-hud-title">{t('events.title')}</h2>
                <p className="volc-hud-meta">
                  <span>
                    {activeEventTab === 'volcano'
                      ? `Zyklus ${effective.cycleNumber} · Zentrum 600, 600`
                      : activeEventTab === 'buffs'
                      ? isBuffBeneficiary
                        ? `Aktiv für ${liveBuffs.holderAllianceTag ? `[${liveBuffs.holderAllianceTag}]` : 'deinen Stamm'} · ${liveBuffs.tierLabel}`
                        : 'Temporäre Allianz-Boni nach Helden & Einheiten im Vulkan'
                      : `${claimedNodesTotal}/${allianceNodes.length} Allianz-Sammelstellen besetzt`}
                  </span>
                </p>
              </div>
              <div className="volc-hud-head-actions">
                {(activeEventTab === 'volcano' || activeEventTab === 'buffs') && (
                  <button
                    type="button"
                    className="volc-hud-icon-btn"
                    aria-label="Event-Status aktualisieren"
                    onClick={handleManualRefresh}
                    disabled={refreshing}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={refreshing ? 'volc-spin' : undefined}
                      aria-hidden="true"
                    >
                      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                      <path d="M21 3v6h-6" />
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  className="volc-hud-icon-btn"
                  aria-label="Events schließen"
                  onClick={() => setOpen(false)}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Wisch- & Klickbare Event-Reiter */}
            <SwipeableTabStrip
              tabs={eventTabs}
              activeId={activeEventTab}
              onSelect={setActiveEventTab}
              ariaLabel="Aktive Events"
              variant="events"
            />

            <div
              className={`events-swipe-pane${eventSwipe.isSwiping ? ' is-swiping' : ''}`}
              {...eventSwipe.bind()}
              style={
                eventSwipe.dragOffsetX !== 0
                  ? { transform: `translate3d(${eventSwipe.dragOffsetX}px, 0, 0)` }
                  : undefined
              }
            >
            {activeEventTab === 'buffs' ? (
              <div className="volc-hud-body">
                <section className={`volc-buff-hero-card${isBuffBeneficiary ? ' is-active' : ''}`}>
                  <div className="volc-buff-hero-top">
                    <div>
                      <div className="volc-buff-hero-title">Vulkan-Allianz-Buffs</div>
                      <div className="volc-buff-hero-sub">
                        {liveBuffs.active
                          ? liveBuffs.holderAllianceTag
                            ? `Gehalten von [${liveBuffs.holderAllianceTag}] ${liveBuffs.holderAllianceName || ''} · temporär (${countdown.compact})`
                            : `Gehalten von ${liveBuffs.holderTribeName || 'Stamm'} · temporär (${countdown.compact})`
                          : 'Erobert die Vulkan-Zitadelle, um temporäre Boni für alle Allianzmitglieder zu aktivieren.'}
                      </div>
                    </div>
                    <span className={`volc-buff-state${isBuffBeneficiary ? ' is-active' : ''}`}>
                      {isBuffBeneficiary ? 'Für dich aktiv' : liveBuffs.active ? 'Fremde Allianz' : 'Inaktiv'}
                    </span>
                  </div>

                  <div className="volc-buff-kpi-grid">
                    <div className={`volc-buff-kpi is-prod${isBuffBeneficiary ? ' is-live' : ''}`}>
                      <span className="volc-buff-kpi-label">Ressourcen-Produktion</span>
                      <strong className="volc-buff-kpi-val mono">+{liveBuffs.resourceProdPct} %</strong>
                      <span className="volc-buff-kpi-sub mono">
                        Helden +{liveBuffs.heroResourceProdPct}% · Truppen +{liveBuffs.troopResourceProdPct}%
                      </span>
                    </div>
                    <div className={`volc-buff-kpi is-speed${isBuffBeneficiary ? ' is-live' : ''}`}>
                      <span className="volc-buff-kpi-label">Truppengeschwindigkeit</span>
                      <strong className="volc-buff-kpi-val mono">+{liveBuffs.troopSpeedPct} %</strong>
                      <span className="volc-buff-kpi-sub mono">
                        Helden +{liveBuffs.heroTroopSpeedPct}% · Truppen +{liveBuffs.troopSpeedFromUnitsPct}%
                      </span>
                    </div>
                  </div>

                  <div className="volc-buff-tier-bar">
                    <div className="volc-buff-tier-meta">
                      <span>{liveBuffs.tierLabel}</span>
                      <span className="mono">
                        {formatNumberDe(liveBuffs.stationedTroopsTotal)}
                        {liveBuffs.nextTierTroops
                          ? ` / ${formatNumberDe(liveBuffs.nextTierTroops)} Einheiten`
                          : ' Einheiten (Max)'}
                      </span>
                    </div>
                    <div className="volc-progress-track">
                      <div
                        className="volc-progress-fill is-battle"
                        style={{ width: `${Math.max(4, tierProgressPct)}%` }}
                      />
                    </div>
                  </div>
                </section>

                <section className="volc-hud-section">
                  <h3 className="volc-section-heading">Garnison-Stufen (Einheiten-Anzahl)</h3>
                  <div className="volc-buff-tier-grid">
                    {VOLCANO_GARRISON_TIERS.filter((t) => t.tier > 0).map((t) => {
                      const reached = liveBuffs.tier >= t.tier && liveBuffs.active;
                      return (
                        <div
                          key={t.tier}
                          className={`volc-buff-tier-row${reached ? ' is-reached' : ''}`}
                        >
                          <div>
                            <div className="volc-buff-tier-name">{t.label}</div>
                            <div className="volc-buff-tier-req mono">ab {t.minTroops} Einheiten</div>
                          </div>
                          <div className="volc-buff-tier-vals mono">
                            <span className="is-prod">+{t.resourceProdPct}% Prod</span>
                            <span className="is-speed">+{t.troopSpeedPct}% Tempo</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="volc-phase-note">
                    Zusätzlich zählen Truppentypen: <strong>Keulenkämpfer</strong> verstärken Produktion,{' '}
                    <strong>Dino-Reiter</strong> erhöhen Truppengeschwindigkeit,{' '}
                    <strong>Steinschleuderer</strong> geben Mischboni.
                  </p>
                </section>

                <section className="volc-hud-section">
                  <h3 className="volc-section-heading">Helden-Buffs im Vulkan</h3>
                  <ul className="volc-hero-buff-list">
                    {VOLCANO_HERO_BUFF_PROFILES.map((hp) => {
                      const isStationed = Boolean(
                        liveBuffs.active &&
                          ((effectiveForBuffs.garrisonHeroIds || []).includes(hp.heroId) ||
                            (effectiveForBuffs.garrisonHeroNames || []).some((n) =>
                              n.toLowerCase().includes(hp.shortName.toLowerCase())
                            ))
                      );
                      return (
                        <li
                          key={hp.heroId}
                          className={`volc-hero-buff-row${isStationed ? ' is-stationed' : ''}`}
                        >
                          <div className="volc-hero-buff-copy">
                            <div className="volc-hero-buff-name">
                              <span>{hp.name}</span>
                              {isStationed && (
                                <span className="volc-hero-stationed-tag">Im Vulkan</span>
                              )}
                            </div>
                            <div className="volc-hero-buff-note">
                              {hp.buffTitle} · {hp.note}
                            </div>
                          </div>
                          <div className="volc-hero-buff-nums mono">
                            {hp.resourceProdPct > 0 && (
                              <span className="is-prod">+{hp.resourceProdPct}% Prod</span>
                            )}
                            {hp.troopSpeedPct > 0 && (
                              <span className="is-speed">+{hp.troopSpeedPct}% Tempo</span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </div>
            ) : activeEventTab === 'territory' ? (
              <div className="volc-hud-body">
                <section className="events-terr-hero">
                  <div className="events-terr-title">Allianz-Gebietseroberung</div>
                  <p className="events-terr-sub">
                    Errichtet euren Allianz-Hauptstützpunkt und 15×15 Totempfähle, um Allianz-Sammelstellen auf der Weltkarte zu sichern.
                  </p>
                  <div className="events-terr-stats">
                    <div className="events-terr-stat">
                      <span>Sammelstellen</span>
                      <strong className="mono">
                        {claimedNodesTotal}/{allianceNodes.length}
                      </strong>
                    </div>
                    <div className="events-terr-stat">
                      <span>Aktive Allianzen</span>
                      <strong className="mono">{alliances.length}</strong>
                    </div>
                    <div className="events-terr-stat">
                      <span>Eigene Kontrolle</span>
                      <strong className="mono">
                        {myAlliance ? myAlliance.capturedNodeCount || 0 : 0}
                      </strong>
                    </div>
                  </div>
                </section>

                <section className="volc-section">
                  <h3 className="volc-section-heading">Gebiets-Rangliste</h3>
                  {territoryRanking.length === 0 ? (
                    <p className="volc-empty-note">
                      Noch keine Allianzen auf dieser Welt gegründet. Öffne den Allianz-Reiter unten, um die erste Allianz zu gründen!
                    </p>
                  ) : (
                    <ol className="events-terr-rank-list">
                      {territoryRanking.map((ali, idx) => {
                        const isMine = Boolean(myAlliance && myAlliance.allianceId === ali.allianceId);
                        return (
                          <li
                            key={ali.allianceId}
                            className={`events-terr-rank-row${isMine ? ' is-mine' : ''}`}
                          >
                            <span className="events-terr-rank-num mono">#{idx + 1}</span>
                            <span
                              className="events-terr-tag mono"
                              style={{
                                borderColor: ali.emblemColor || '#ea580c',
                                color: ali.emblemColor || '#fb923c',
                              }}
                            >
                              {ali.tag}
                            </span>
                            <div className="events-terr-rank-copy">
                              <strong>{ali.name}</strong>
                              <span>
                                {ali.hq ? 'HQ aktiv' : 'Kein HQ'} · {ali.totems?.length || 0} Totems ·{' '}
                                {formatNumberDe(ali.totalPower)} KK
                              </span>
                            </div>
                            <span className="events-terr-nodes mono">
                              {ali.capturedNodeCount || 0} Punkte
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>
              </div>
            ) : (
              <>
                <div className="volc-hud-body">
          {/* Phase & Live-Countdown */}
          <section className="volc-hud-section" aria-label="Kampf-Countdown">
            <div className="volc-phase-row">
              <span className={`volc-phase-text${isBattle ? ' is-battle' : ' is-peace'}`}>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {isBattle ? (
                    <path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2" />
                  ) : (
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                  )}
                </svg>
                <span>{isBattle ? 'Server-Kampf aktiv' : 'Kaldera-Schild aktiv'}</span>
              </span>
              <span className="volc-phase-date mono">
                {isBattle ? `Endet ${formatDateTimeDe(effective.battleEndsAt)}` : `Start ${formatDateTimeDe(effective.nextBattleStartAt)}`}
              </span>
            </div>

            <div className="volc-countdown-grid" role="timer" aria-live="off">
              <div className="volc-cd-cell">
                <span className="volc-cd-num mono">{String(countdown.days).padStart(2, '0')}</span>
                <span className="volc-cd-unit">Tage</span>
              </div>
              <div className="volc-cd-cell">
                <span className="volc-cd-num mono">{String(countdown.hours).padStart(2, '0')}</span>
                <span className="volc-cd-unit">Std</span>
              </div>
              <div className="volc-cd-cell">
                <span className="volc-cd-num mono">{String(countdown.minutes).padStart(2, '0')}</span>
                <span className="volc-cd-unit">Min</span>
              </div>
              <div className="volc-cd-cell">
                <span className="volc-cd-num mono">{String(countdown.seconds).padStart(2, '0')}</span>
                <span className="volc-cd-unit">Sek</span>
              </div>
            </div>

            <div className="volc-progress-track" aria-hidden="true">
              <div
                className={`volc-progress-fill${isBattle ? ' is-battle' : ' is-peace'}`}
                style={{ width: `${progressPct.toFixed(1)}%` }}
              />
            </div>

            <p className="volc-phase-note">
              {isBattle
                ? 'Das 6-Stunden-Kampffenster ist geöffnet. Stämme können die Zitadelle jetzt angreifen oder ihre Garnison verstärken.'
                : 'Der Vulkan steht unter Schutz. Bis zum nächsten 4-Wochen-Kampf erhält der Herrscher-Stamm alle Zitadellen-Segen.'}
            </p>
          </section>

          {/* Segmented Switcher */}
          <div className="volc-tabs" role="tablist" aria-label="Vulkan-Details">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'control'}
              className={`volc-tab-btn${activeTab === 'control' ? ' active' : ''}`}
              onClick={() => setActiveTab('control')}
            >
              Kontrolle &amp; Segen
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'rewards'}
              className={`volc-tab-btn${activeTab === 'rewards' ? ' active' : ''}`}
              onClick={() => setActiveTab('rewards')}
            >
              Belohnungen &amp; Chronik
            </button>
          </div>

          {activeTab === 'control' ? (
            <div className="volc-tab-content" role="tabpanel">
              {/* Kontroll-Status */}
              <section className="volc-hud-section">
                <h3 className="volc-section-heading">Kontroll-Status</h3>
                <div className="volc-control-summary">
                  <div className="volc-control-main">
                    <span className={`volc-ruler-name${isOwnRuler ? ' is-own' : hasRuler ? ' is-enemy' : ''}`}>
                      {rulerDisplay}
                    </span>
                    <span className="volc-control-sub">
                      <span>{controlLabel}</span>
                      {effective.holderSince ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Seit {formatDateTimeDe(effective.holderSince)}</span>
                        </>
                      ) : null}
                    </span>
                  </div>
                  <div className="volc-power-readout">
                    <span className="volc-power-label">Garnison</span>
                    <span className="volc-power-value mono">
                      {formatNumberDe(effective.garrisonPower)} KK
                    </span>
                  </div>
                </div>

                <dl className="volc-detail-list">
                  <div className="volc-detail-row">
                    <dt>Verteidigende Helden</dt>
                    <dd>
                      {effectiveForBuffs.garrisonHeroNames &&
                      effectiveForBuffs.garrisonHeroNames.length > 0
                        ? effectiveForBuffs.garrisonHeroNames.join(', ')
                        : 'Kaldera-Wache'}
                    </dd>
                  </div>
                  <div className="volc-detail-row">
                    <dt>Garnison-Truppen</dt>
                    <dd className="mono">
                      {formatNumberDe(totalGarrisonTroops)} gesamt ({troops.slinger || 0} S ·{' '}
                      {troops.clubman || 0} K · {troops.dinorider || 0} R)
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Übersicht der aktuellen Boni durch im Vulkan stationierte Helden & Truppen */}
              <section
                className="volc-hud-section volc-bonus-overview-section"
                aria-label="Aktuelle Allianz-Boni durch stationierte Helden und Truppen"
              >
                <div className="volc-section-head-inline">
                  <h3 className="volc-section-heading">
                    Aktuelle Allianz-Boni (Vulkan-Garnison)
                  </h3>
                  <span className={`volc-buff-state${isBuffBeneficiary ? ' is-active' : ''}`}>
                    {isBuffBeneficiary
                      ? liveBuffs.holderAllianceTag || myAlliance?.tag
                        ? `Aktiv für [${liveBuffs.holderAllianceTag || myAlliance?.tag}]`
                        : 'Aktiv für deinen Stamm'
                      : liveBuffs.active
                      ? liveBuffs.holderAllianceTag
                        ? `Aktiv für [${liveBuffs.holderAllianceTag}]`
                        : 'Fremder Herrscher'
                      : 'Bei Eroberung aktiv'}
                  </span>
                </div>

                <p className="volc-bonus-overview-lead">
                  {hasRuler
                    ? `Freigeschaltet durch ${
                        (effectiveForBuffs.garrisonHeroNames || []).filter(
                          (n) => n !== 'Vulkan-Wächter' && n !== 'Kaldera-Wache'
                        ).length
                      } stationierte Helden und ${formatNumberDe(
                        totalGarrisonTroops
                      )} Einheiten im Vulkan:`
                    : `Aktuelle Zitadellen-Besatzung (${formatNumberDe(
                        totalGarrisonTroops
                      )} Einheiten) — erobere den Vulkan, um diese Boni für deine Allianz freizuschalten:`}
                </p>

                <div className="volc-buff-kpi-grid">
                  <div className={`volc-buff-kpi is-prod${isBuffBeneficiary ? ' is-live' : ''}`}>
                    <span className="volc-buff-kpi-label">Ressourcen-Produktion</span>
                    <strong className="volc-buff-kpi-val mono">
                      +{stationedPreview.resourceProdPct} %
                    </strong>
                    <span className="volc-buff-kpi-sub mono">
                      Helden +{stationedPreview.heroResourceProdPct}% · Truppen +
                      {stationedPreview.troopResourceProdPct}%
                    </span>
                  </div>
                  <div className={`volc-buff-kpi is-speed${isBuffBeneficiary ? ' is-live' : ''}`}>
                    <span className="volc-buff-kpi-label">Truppengeschwindigkeit</span>
                    <strong className="volc-buff-kpi-val mono">
                      +{stationedPreview.troopSpeedPct} %
                    </strong>
                    <span className="volc-buff-kpi-sub mono">
                      Helden +{stationedPreview.heroTroopSpeedPct}% · Truppen +
                      {stationedPreview.troopSpeedFromUnitsPct}%
                    </span>
                  </div>
                </div>

                <div className="volc-buff-tier-bar">
                  <div className="volc-buff-tier-meta">
                    <span>Garnisons-Stufe: {stationedPreview.tierLabel}</span>
                    <span className="mono">
                      {formatNumberDe(stationedPreview.stationedTroopsTotal)}
                      {stationedPreview.nextTierTroops
                        ? ` / ${formatNumberDe(stationedPreview.nextTierTroops)} Einheiten`
                        : ' Einheiten (Max)'}
                    </span>
                  </div>
                  <div className="volc-progress-track">
                    <div
                      className="volc-progress-fill is-battle"
                      style={{ width: `${Math.max(4, tierProgressPct)}%` }}
                    />
                  </div>
                </div>

                {/* Aufschlüsselung nach stationierten Helden & Truppentypen */}
                <div className="volc-bonus-source-groups">
                  <div className="volc-bonus-source-group">
                    <div className="volc-bonus-source-head">
                      <span>Stationierte Helden im Vulkan</span>
                      <span className="mono">
                        +{stationedPreview.heroResourceProdPct}% Prod · +
                        {stationedPreview.heroTroopSpeedPct}% Tempo
                      </span>
                    </div>
                    {stationedPreview.breakdown.filter((b) => b.sourceKind === 'hero').length >
                    0 ? (
                      <ul className="volc-buff-breakdown">
                        {stationedPreview.breakdown
                          .filter((b) => b.sourceKind === 'hero')
                          .map((item) => (
                            <li key={item.sourceId} className="volc-buff-breakdown-row">
                              <div className="volc-buff-breakdown-copy">
                                <strong>Held: {item.sourceLabel}</strong>
                                <span>{item.note}</span>
                              </div>
                              <div className="volc-buff-breakdown-vals mono">
                                {item.resourceProdPct > 0 && (
                                  <span className="is-prod">
                                    +{item.resourceProdPct}% Ressourcen-Produktion
                                  </span>
                                )}
                                {item.troopSpeedPct > 0 && (
                                  <span className="is-speed">
                                    +{item.troopSpeedPct}% Truppengeschwindigkeit
                                  </span>
                                )}
                              </div>
                            </li>
                          ))}
                      </ul>
                    ) : (
                      <div className="volc-bonus-empty-row">
                        Keine Stammes-Helden im Vulkan stationiert (entsende bis zu 3 Helden für bis
                        zu +31% zusätzliche Ressourcen-Produktion).
                      </div>
                    )}
                  </div>

                  <div className="volc-bonus-source-group">
                    <div className="volc-bonus-source-head">
                      <span>Stationierte Truppen ({formatNumberDe(totalGarrisonTroops)})</span>
                      <span className="mono">
                        +{stationedPreview.troopResourceProdPct}% Prod · +
                        {stationedPreview.troopSpeedFromUnitsPct}% Tempo
                      </span>
                    </div>
                    <ul className="volc-buff-breakdown">
                      {stationedPreview.breakdown
                        .filter((b) => b.sourceKind === 'tier')
                        .map((item) => (
                          <li key={item.sourceId} className="volc-buff-breakdown-row">
                            <div className="volc-buff-breakdown-copy">
                              <strong>{item.sourceLabel}</strong>
                              <span>{item.note}</span>
                            </div>
                            <div className="volc-buff-breakdown-vals mono">
                              {item.resourceProdPct > 0 && (
                                <span className="is-prod">
                                  +{item.resourceProdPct}% Ressourcen-Produktion
                                </span>
                              )}
                              {item.troopSpeedPct > 0 && (
                                <span className="is-speed">
                                  +{item.troopSpeedPct}% Truppengeschwindigkeit
                                </span>
                              )}
                            </div>
                          </li>
                        ))}
                      <li className="volc-buff-breakdown-row">
                        <div className="volc-buff-breakdown-copy">
                          <strong>
                            Keulenkämpfer ({formatNumberDe(unitBonusBreakdown.clubmanCount)})
                          </strong>
                          <span>Spezialisierung: Rohstoff-Abbau &amp; Lager-Sicherung</span>
                        </div>
                        <div className="volc-buff-breakdown-vals mono">
                          <span className="is-prod">
                            +{unitBonusBreakdown.clubProdPct}% Ressourcen-Produktion
                          </span>
                        </div>
                      </li>
                      <li className="volc-buff-breakdown-row">
                        <div className="volc-buff-breakdown-copy">
                          <strong>
                            Steinschleuderer ({formatNumberDe(unitBonusBreakdown.slingerCount)})
                          </strong>
                          <span>Spezialisierung: Späh-Logistik &amp; Vorrats-Schutz</span>
                        </div>
                        <div className="volc-buff-breakdown-vals mono">
                          <span className="is-prod">
                            +{unitBonusBreakdown.slingerProdPct}% Ressourcen-Produktion
                          </span>
                          <span className="is-speed">
                            +{unitBonusBreakdown.slingerSpeedPct}% Truppengeschwindigkeit
                          </span>
                        </div>
                      </li>
                      <li className="volc-buff-breakdown-row">
                        <div className="volc-buff-breakdown-copy">
                          <strong>
                            Dino-Reiter ({formatNumberDe(unitBonusBreakdown.dinoriderCount)})
                          </strong>
                          <span>Spezialisierung: Eilmärsche &amp; Kaldera-Patrouille</span>
                        </div>
                        <div className="volc-buff-breakdown-vals mono">
                          <span className="is-speed">
                            +{unitBonusBreakdown.riderSpeedPct}% Truppengeschwindigkeit
                          </span>
                        </div>
                      </li>
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  className="volc-mob-quick-btn"
                  style={{ width: '100%', marginTop: 6 }}
                  onClick={() => setActiveEventTab('buffs')}
                >
                  Alle Helden- &amp; Garnisons-Stufen im Detail ansehen →
                </button>
              </section>

              {/* Mobilisierungs-Status */}
              <section className="volc-hud-section" aria-label="Mobilisierungs-Status">
                <div className="volc-section-head-inline">
                  <h3 className="volc-section-heading">Mobilisierungs-Status</h3>
                  <span
                    className={`volc-mob-state${
                      isMobilizationMarching
                        ? ' is-marching'
                        : isMobilizationReady || stationedGarrison
                        ? ' is-ready'
                        : ''
                    }`}
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      {isMobilizationMarching ? (
                        <path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2" />
                      ) : isMobilizationReady || stationedGarrison ? (
                        <path d="M20 6 9 17l-5-5" />
                      ) : (
                        <path d="M12 8v4m0 4h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z" />
                      )}
                    </svg>
                    <span>{mobStatusLabel}</span>
                  </span>
                </div>

                {/* D3-Balkendiagramm: Stärke des eigenen Stammes vs. Zielwert */}
                <VolcanoStrengthChart
                  mobilizedPower={mob.squadPower}
                  stationedPower={stationedPower}
                  targetPower={targetPower}
                  isOwnRuler={isOwnRuler}
                />

                {/* Aktive eigene Besatzung im Vulkan (bleibt bis zur Vertreibung) */}
                {stationedGarrison ? (
                  <div className="volc-garrison-block">
                    <div className="volc-garrison-head">
                      <span className="volc-garrison-title">Im Vulkan stationiert</span>
                      <span className="volc-garrison-count mono">
                        {formatNumberDe(stationedGarrison.totalTroops)} Soldaten ·{' '}
                        {stationedGarrison.heroIds.length}/3 Helden
                      </span>
                    </div>
                    <div className="volc-garrison-meta mono">
                      <span>
                        {stationedGarrison.troops.slinger} S · {stationedGarrison.troops.clubman} K ·{' '}
                        {stationedGarrison.troops.dinorider} R
                      </span>
                      {stationedGarrison.heroNames.length > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="volc-mob-heroes">
                            {stationedGarrison.heroNames.join(', ')}
                          </span>
                        </>
                      ) : null}
                    </div>
                    <div className="volc-garrison-buff-strip mono">
                      <span className="is-prod">
                        +{stationedPreview.resourceProdPct}% Ressourcen-Produktion
                      </span>
                      <span>·</span>
                      <span className="is-speed">
                        +{stationedPreview.troopSpeedPct}% Truppengeschwindigkeit
                      </span>
                    </div>
                    <p className="volc-garrison-note">
                      Bleibt im Vulkan bis zur Vertreibung. Verletzte aus abgewehrten Angriffen
                      landen direkt im Krankenzelt
                      {mob.injuredTotal && mob.injuredTotal > 0
                        ? ` (${formatNumberDe(mob.injuredTotal)} derzeit verletzt).`
                        : '.'}
                    </p>
                  </div>
                ) : null}

                <div className="volc-mob-summary">
                  <div className="volc-mob-main">
                    <span className="volc-mob-count mono">
                      {isMobilizationMarching
                        ? `${formatNumberDe(mob.assignedTotal)} Einheiten im Einsatz`
                        : isOwnRuler
                        ? `${formatNumberDe(mob.assignedTotal)} / ${formatNumberDe(
                            mob.availableTotal
                          )} Verstärkung bereit`
                        : `${formatNumberDe(mob.assignedTotal)} / ${formatNumberDe(
                            mob.availableTotal
                          )} Einheiten zugewiesen`}
                    </span>
                    <span className="volc-mob-meta">
                      {isMobilizationMarching ? (
                        <>
                          <span>{formatMarchPhaseDe(mob.marchPhase)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="mono">
                            {mob.assignedHeroes}/{mob.maxHeroes} Helden
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="mono">
                            {mob.assignedHeroes}/{mob.maxHeroes} Helden
                          </span>
                          {mob.assignedHeroNames.length > 0 ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="volc-mob-heroes">
                                {mob.assignedHeroNames.join(', ')}
                              </span>
                            </>
                          ) : null}
                        </>
                      )}
                    </span>
                  </div>
                  <div className="volc-power-readout">
                    <span className="volc-power-label">
                      {isOwnRuler ? 'Verstärkung' : 'Truppstärke'}
                    </span>
                    <span className="volc-mob-power mono">{formatNumberDe(mob.squadPower)} KK</span>
                  </div>
                </div>

                {(mob.assignedTotal > 0 || mob.assignedHeroes > 0) && (
                  <div className="volc-draft-buff-preview">
                    <span className="volc-draft-buff-label">
                      Allianz-Boni durch zugewiesenen Trupp ({draftBuffPreview.tierLabel}):
                    </span>
                    <div className="volc-draft-buff-pills mono">
                      <span className="is-prod">
                        +{draftBuffPreview.resourceProdPct}% Ressourcen-Produktion
                      </span>
                      <span className="is-speed">
                        +{draftBuffPreview.troopSpeedPct}% Truppengeschwindigkeit
                      </span>
                    </div>
                  </div>
                )}

                {mob.availableTotal === 0 && mob.assignedTotal === 0 ? (
                  <p className="volc-empty-note">
                    Noch keine Soldaten verfügbar — rekrutiere Einheiten in den Kasernen, um sie für
                    den nächsten Vulkan-Kampf zuzuweisen.
                  </p>
                ) : (
                  <>
                    <ul className="volc-mob-unit-list">
                      {UNIT_ROWS.map((unit) => {
                        const assigned = mob.assignedTroops[unit.key] || 0;
                        const available = mob.availableTroops[unit.key] || 0;
                        const canDec = !isMobilizationMarching && assigned > 0;
                        const canInc = !isMobilizationMarching && assigned < available;
                        return (
                          <li key={unit.key} className="volc-mob-unit-row">
                            <span className="volc-mob-unit-name">{unit.label}</span>
                            <div className="volc-mob-unit-right">
                              <span className="volc-mob-unit-count mono">
                                {isMobilizationMarching
                                  ? formatNumberDe(assigned)
                                  : `${formatNumberDe(assigned)} / ${formatNumberDe(available)}`}
                              </span>
                              {!isMobilizationMarching ? (
                                <div className="volc-mob-stepper">
                                  <button
                                    type="button"
                                    className="volc-mob-step-btn"
                                    aria-label={`${unit.label} verringern`}
                                    disabled={!canDec}
                                    onClick={() => onAdjustTroop(unit.key, -1)}
                                  >
                                    −
                                  </button>
                                  <button
                                    type="button"
                                    className="volc-mob-step-btn"
                                    aria-label={`${unit.label} erhöhen`}
                                    disabled={!canInc}
                                    onClick={() => onAdjustTroop(unit.key, 1)}
                                  >
                                    +
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    {!isMobilizationMarching ? (
                      <div className="volc-mob-actions">
                        <button
                          type="button"
                          className="volc-mob-quick-btn"
                          disabled={!canFillAll}
                          onClick={onFillAllTroops}
                        >
                          Alle zuweisen
                        </button>
                        <button
                          type="button"
                          className="volc-mob-quick-btn"
                          disabled={!canClearAll}
                          onClick={onClearTroops}
                        >
                          Leeren
                        </button>
                      </div>
                    ) : null}
                  </>
                )}
              </section>
            </div>
          ) : (
            <div className="volc-tab-content" role="tabpanel">
              {/* Eroberungs-Belohnungen */}
              <section className="volc-hud-section">
                <h3 className="volc-section-heading">Eroberungs-Belohnungen</h3>
                <ul className="volc-reward-list">
                  <li className="volc-reward-row">
                    <div>
                      <div className="volc-reward-name">Goldene Knochen</div>
                      <div className="volc-reward-desc">Für legendäre Helden-Beschwörungen</div>
                    </div>
                    <span className="volc-reward-val mono">+3</span>
                  </li>
                  <li className="volc-reward-row">
                    <div>
                      <div className="volc-reward-name">Helden-Erfahrung</div>
                      <div className="volc-reward-desc">Direkt ins Stammes-Inventar</div>
                    </div>
                    <span className="volc-reward-val mono">+450 XP</span>
                  </li>
                  <li className="volc-reward-row">
                    <div>
                      <div className="volc-reward-name">Kriegsbeute-Vorrat</div>
                      <div className="volc-reward-desc">Fleisch, Holz &amp; Stein je +350</div>
                    </div>
                    <span className="volc-reward-val mono">+1.050</span>
                  </li>
                </ul>
              </section>

              {/* Letzte Server-Gefechte */}
              <section className="volc-hud-section">
                <h3 className="volc-section-heading">Letzte Kämpfe</h3>
                {recentBattles.length === 0 ? (
                  <p className="volc-empty-note">
                    Noch keine Gefechte in Zyklus {effective.cycleNumber} aufgezeichnet.
                  </p>
                ) : (
                  <ul className="volc-chronicle-list">
                    {recentBattles.slice(0, 5).map((entry) => {
                      const isReinforce = Boolean(entry.reinforced);
                      const isConquest = Boolean(entry.attackerWon && !isReinforce);
                      const woundedCount = entry.defenderWounded
                        ? (entry.defenderWounded.slinger || 0) +
                          (entry.defenderWounded.clubman || 0) +
                          (entry.defenderWounded.dinorider || 0)
                        : 0;
                      const outcome = isReinforce
                        ? 'Verstärkt'
                        : isConquest
                        ? 'Erobert'
                        : 'Abgewehrt';
                      return (
                        <li key={entry.battleId} className="volc-chronicle-row">
                          <div className="volc-chronicle-top">
                            <span className={`volc-chronicle-outcome${isConquest ? ' is-conquest' : ''}`}>
                              {outcome}: {entry.attackerTribeName}
                              {!isReinforce ? ` vs. ${entry.defenderTribeName}` : ''}
                            </span>
                            <span className="volc-chronicle-time mono">
                              {formatTimeDe(entry.timestamp)}
                            </span>
                          </div>
                          <div className="volc-chronicle-meta mono">
                            Angriff {formatNumberDe(entry.attackerPower)} KK · Verteidigung{' '}
                            {formatNumberDe(entry.defenderPower)} KK
                            {!isReinforce && woundedCount > 0
                              ? ` · ${formatNumberDe(woundedCount)} Besetzer verletzt`
                              : ''}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>

                <div className="volc-hud-footer">
                  <button
                    type="button"
                    className="volc-btn-primary"
                    onClick={handleOpenCitadelClick}
                  >
                    {isBattle ? 'Kampfmenü öffnen' : 'Zitadelle öffnen'}
                  </button>
                  <button
                    type="button"
                    className="volc-btn-secondary"
                    onClick={handleFocusClick}
                  >
                    Auf Karte zeigen
                  </button>
                </div>
              </>
            )}
            </div>
          </aside>
        </div>
      )}
    </>
  );

  return createPortal(content, portalHost);
};
