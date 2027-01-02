import { gameNow } from '../game/gameClock';
import { HUD_ICONS } from '../game/hudIcons';
import React, { useEffect, useMemo, useState } from 'react';
import { AllianceEmblem } from './alliance/AllianceEmblem';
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
import { VolcanoTroopSlider } from './VolcanoTroopSlider';
import { troopSliderMax } from '../shared/marchSize';
import { emptySquadNoteKey } from './volcanoSquadNote';
import { useTabSwipe } from '../hooks/useTabSwipe';
import { EventCalendarView } from './EventCalendarView';
import { buildCalendar, formatCountdown, type CalendarInput } from '../shared/eventCalendar';
import { dodoPhase } from '../shared/dodoEvent';
import { worldBossWindow } from '../shared/worldBossRules';
import { weekEndsAt, weekIndex, type WeeklyView } from '../shared/weeklyRules';
import { getNextMarketResetTimestamp } from '../game/staminaAndResources';
import { volcanoGuardianPower } from '../shared/volcanoGuardians';
import { tm } from '../shared/mailI18n';
import { getUnitDisplayMeta, t as translate, useI18n } from '../shared/i18n';

interface VolcanoStatusWidgetProps {
  visible?: boolean;
  mobilization: VolcanoMobilizationSnapshot | null;
  onClaimWeekly?: (tier: number) => Promise<{ ok: boolean; error?: string }>;
  onFocusVolcano: () => void;
  onOpenVolcano: () => void;
  onAdjustTroop: (troopType: TroopKey, delta: number) => void;
  onFillAllTroops: () => void;
  onClearTroops: () => void;
}

type EventTabId = 'volcano' | 'buffs' | 'territory' | 'calendar';
type PanelTab = 'control' | 'rewards';

const UNIT_KEYS: TroopKey[] = ['slinger', 'clubman', 'dinorider'];

const DEFAULT_MOBILIZATION: VolcanoMobilizationSnapshot = {
  status: 'idle',
  marchPhase: null,
  assignedTroops: { slinger: 0, clubman: 0, dinorider: 0 },
  availableTroops: { slinger: 0, clubman: 0, dinorider: 0 },
  totalTroops: { slinger: 0, clubman: 0, dinorider: 0 },
  assignedTotal: 0,
  availableTotal: 0,
  assignableTotal: 0,
  assignedHeroes: 0,
  assignedHeroNames: [],
  maxHeroes: 3,
  squadPower: 0,
};

function formatMarchPhaseLocalized(phase: VolcanoMobilizationSnapshot['marchPhase']): string {
  if (phase === 'marching_out') return translate('ev.march.marchingOut');
  if (phase === 'attacking') return translate('ev.march.attacking');
  if (phase === 'marching_back') return translate('ev.march.marchingBack');
  return translate('ev.march.default');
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
  const compact = days > 0 ? translate('ev.compactDaysHours', { d: days, h: hh }) : `${hh}:${mm}:${ss}`;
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
  onClaimWeekly,
  onAdjustTroop,
  onFillAllTroops,
  onClearTroops,
}) => {
  const { session, volcano, alliances, allianceNodes, myAlliance, nextBossUnlockAt, fireRain, caves, plannedEvents, fetchWeekly, refreshVolcanoState } =
    useMultiplayer();
  const { lang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [activeEventTab, setActiveEventTab] = useState<EventTabId>('calendar');
  const [activeTab, setActiveTab] = useState<PanelTab>('control');
  const [nowMs, setNowMs] = useState<number>(() => gameNow());
  const [weekly, setWeekly] = useState<WeeklyView | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!visible) {
      setOpen(false);
    }
  }, [visible]);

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
      setNowMs(gameNow());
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
      garrisonPower: volcanoGuardianPower('volcano'),
      garrisonHeroNames: ['Vulkan-Wächter'],
      garrisonTroops: { slinger: 0, clubman: 0, dinorider: 0 },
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
        holderTribeName: session.tribeName || t('ev.ownTribe'),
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
  }, [effective, stationedGarrison, session.uid, session.tribeName, myAlliance, lang, t]);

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
    [effectiveForBuffs, myAlliance, lang]
  );

  const isAllianceRuler = Boolean(
    myAlliance &&
      ((liveBuffs.holderAllianceId && myAlliance.allianceId === liveBuffs.holderAllianceId) ||
        stationedGarrison)
  );
  const isBuffBeneficiary = Boolean(liveBuffs.active && (isOwnRuler || isAllianceRuler));
  const controlLabel = isOwnRuler
    ? t('ev.control.ownTribeRules')
    : isAllianceRuler
    ? t('ev.control.ownAllianceRules', { tag: liveBuffs.holderAllianceTag || myAlliance?.tag || '' })
    : hasRuler
    ? liveBuffs.holderAllianceTag
      ? t('ev.control.allianceRules', { tag: liveBuffs.holderAllianceTag })
      : t('ev.control.foreignTribeRules')
    : t('ev.control.unoccupiedNeutral');
  const rulerDisplay = effectiveForBuffs.holderTribeName
    ? liveBuffs.holderAllianceTag
      ? `[${liveBuffs.holderAllianceTag}] ${effectiveForBuffs.holderTribeName}`
      : effectiveForBuffs.holderTribeName
    : t('ev.volcanoGuardians');

  // Solange die Wächter den Vulkan halten, zeigt die Übersicht der Boni die eigene Auswahl
  const troops = (hasRuler ? effectiveForBuffs.garrisonTroops : mob.assignedTroops) || { slinger: 0, clubman: 0, dinorider: 0 };
  const shownHeroIds = hasRuler ? effectiveForBuffs.garrisonHeroIds : undefined;
  const shownHeroNames = hasRuler ? effectiveForBuffs.garrisonHeroNames : mob.assignedHeroNames;
  const totalGarrisonTroops =
    (troops.slinger || 0) + (troops.clubman || 0) + (troops.dinorider || 0);
  const recentBattles = Array.isArray(effective.recentBattles) ? effective.recentBattles : [];

  const stationedPreview = useMemo(
    () =>
      previewVolcanoSquadBuffs(
        Array.isArray(shownHeroIds) ? shownHeroIds : [],
        Array.isArray(shownHeroNames) ? shownHeroNames : [],
        troops
      ),
    [shownHeroIds, shownHeroNames, troops, lang]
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
    [mob.assignedHeroNames, mob.assignedTroops, lang]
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
    ? t('ev.mob.inAction')
    : stationedGarrison && !isMobilizationReady
    ? t('ev.mob.garrisonActive')
    : isMobilizationReady
    ? t('ev.mob.ready')
    : t('ev.mob.notAssigned');
  const targetPower = Math.round(effective.garrisonPower || volcanoGuardianPower('volcano'));
  const stationedPower = isOwnRuler
    ? Math.max(effective.garrisonPower || 0, stationedGarrison?.squadPower || 0)
    : 0;
  const emptyNoteKey = emptySquadNoteKey(mob);
  const [troopPreview, setTroopPreview] = useState<{ unit: TroopKey; value: number } | null>(null);
  const canFillAll = !isMobilizationMarching && mob.assignedTotal < mob.assignableTotal;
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

  const calendarInput = useMemo<CalendarInput>(
    () =>
      ({
        nowMs,
        volcano: { phase: effective.phase, battleEndsAt: effective.battleEndsAt, nextBattleStartAt: effective.nextBattleStartAt },
        nextBossUnlockAt: nextBossUnlockAt ?? null,
        nextMarketResetAt: getNextMarketResetTimestamp(nowMs),
        nextWeekAt: weekEndsAt(weekIndex(nowMs)),
        fireRain,
        caves,
        planned: plannedEvents,
        dodo: myAlliance ? { ...dodoPhase(myAlliance, nowMs), plannedAt: myAlliance.dodoPlan?.startAt ?? null } : null,
        // Zeiten vom Server, solange noch keine da sind die eigene Rechnung
        worldBoss: window.AshvaleWorldBoss ? (window.AshvaleWorldBoss.enabled ? window.AshvaleWorldBoss : null) : worldBossWindow(nowMs),
      }),
    [nowMs, effective, nextBossUnlockAt, fireRain, caves, plannedEvents, myAlliance]
  );
  const calendarEntries = useMemo(() => buildCalendar(calendarInput), [calendarInput]);
  const nextCalendarEntry = calendarEntries.find((e) => e.status !== 'ready' && e.at != null) ?? null;

  const eventTabs: SwipeableTabItem<EventTabId>[] = useMemo(
    () => [
      {
        id: 'calendar',
        label: tm('Kalender'),
        leading: <span className="events-tab-dot is-peace" aria-hidden="true" />,
        trailing: <span className="events-tab-timer mono">{nextCalendarEntry && nextCalendarEntry.at != null ? formatCountdown(nextCalendarEntry.at - nowMs) : ''}</span>,
      },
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
              : t('ev.buff.inactive')}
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
      nextCalendarEntry,
      nowMs,
      isBattle,
      countdown.compact,
      isBuffBeneficiary,
      liveBuffs.active,
      liveBuffs.resourceProdPct,
      liveBuffs.troopSpeedPct,
      claimedNodesTotal,
      allianceNodes.length,
      lang,
      t,
    ]
  );

  // Wochenziele nur laden, solange der Kalender offen ist (alle 30 s)
  useEffect(() => {
    if (!open || activeEventTab !== 'calendar') return;
    let alive = true;
    const load = () => {
      void fetchWeekly().then((w) => {
        if (alive && w) setWeekly(w);
      });
    };
    load();
    const id = window.setInterval(load, 30000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [open, activeEventTab, fetchWeekly]);

  const eventTabIds = useMemo(() => eventTabs.map((tItem) => tItem.id), [eventTabs]);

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
        aria-label={isBattle ? t('ev.openAriaBattle') : t('ev.openAriaShield')}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="events-hud-icon-wrap" aria-hidden="true">
          <svg className="gi" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: HUD_ICONS.events }} />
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
                    {activeEventTab === 'calendar'
                      ? tm('Eventkalender')
                      : activeEventTab === 'volcano'
                      ? t('ev.meta.volcano', { cycle: Math.max(1, effective.cycleNumber) })
                      : activeEventTab === 'buffs'
                      ? isBuffBeneficiary
                        ? t('ev.meta.buffsActiveFor', {
                            target: liveBuffs.holderAllianceTag
                              ? `[${liveBuffs.holderAllianceTag}]`
                              : t('ev.meta.yourTribe'),
                            tier: liveBuffs.tierLabel,
                          })
                        : t('ev.meta.buffsDesc')
                      : t('ev.meta.territory', {
                          claimed: claimedNodesTotal,
                          total: allianceNodes.length,
                        })}
                  </span>
                </p>
              </div>
              <div className="volc-hud-head-actions">
                {(activeEventTab === 'volcano' || activeEventTab === 'buffs') && (
                  <button
                    type="button"
                    className="volc-hud-icon-btn"
                    aria-label={t('ev.refreshAria')}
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
                  aria-label={t('ev.closeAria')}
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
              ariaLabel={t('ev.activeEventsAria')}
              variant="events"
            />

            <div
              key={activeEventTab}
              className={`events-swipe-pane${eventSwipe.isSwiping ? ' is-swiping' : ''}`}
              {...eventSwipe.bind()}
              style={
                eventSwipe.dragOffsetX !== 0
                  ? { transform: `translate3d(${eventSwipe.dragOffsetX}px, 0, 0)` }
                  : undefined
              }
            >
            {activeEventTab === 'calendar' ? (
              <EventCalendarView
                entries={calendarEntries}
                input={calendarInput}
                nowMs={nowMs}
                weekly={weekly}
                onClaim={async (tier) => {
                  const r = (await onClaimWeekly?.(tier)) ?? { ok: false };
                  const w = await fetchWeekly();
                  if (w) setWeekly(w);
                  return r;
                }}
              />
            ) : activeEventTab === 'buffs' ? (
              <div className="volc-hud-body">
                <section className={`volc-buff-hero-card${isBuffBeneficiary ? ' is-active' : ''}`}>
                  <div className="volc-buff-hero-top">
                    <div>
                      <div className="volc-buff-hero-title">{t('ev.buff.heroCardTitle')}</div>
                      <div className="volc-buff-hero-sub">
                        {liveBuffs.active
                          ? liveBuffs.holderAllianceTag
                            ? t('ev.buff.heldByAlliance', {
                                tag: liveBuffs.holderAllianceTag,
                                name: liveBuffs.holderAllianceName || '',
                                time: countdown.compact,
                              })
                            : t('ev.buff.heldByTribe', {
                                name: liveBuffs.holderTribeName || t('ev.ownTribe'),
                                time: countdown.compact,
                              })
                          : t('ev.buff.conquerHint')}
                      </div>
                    </div>
                    <span className={`volc-buff-state${isBuffBeneficiary ? ' is-active' : ''}`}>
                      {isBuffBeneficiary
                        ? t('ev.buff.activeForYou')
                        : liveBuffs.active
                        ? t('ev.buff.foreignAlliance')
                        : t('ev.buff.inactive')}
                    </span>
                  </div>

                  <div className="volc-buff-kpi-grid">
                    <div className={`volc-buff-kpi is-prod${isBuffBeneficiary ? ' is-live' : ''}`}>
                      <span className="volc-buff-kpi-label">{t('ev.buff.resourceProd')}</span>
                      <strong className="volc-buff-kpi-val mono">+{liveBuffs.resourceProdPct} %</strong>
                      <span className="volc-buff-kpi-sub mono">
                        {t('ev.buff.heroesTroopsSplit', {
                          h: liveBuffs.heroResourceProdPct,
                          t: liveBuffs.troopResourceProdPct,
                        })}
                      </span>
                    </div>
                    <div className={`volc-buff-kpi is-speed${isBuffBeneficiary ? ' is-live' : ''}`}>
                      <span className="volc-buff-kpi-label">{t('ev.buff.troopSpeed')}</span>
                      <strong className="volc-buff-kpi-val mono">+{liveBuffs.troopSpeedPct} %</strong>
                      <span className="volc-buff-kpi-sub mono">
                        {t('ev.buff.heroesTroopsSplit', {
                          h: liveBuffs.heroTroopSpeedPct,
                          t: liveBuffs.troopSpeedFromUnitsPct,
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="volc-buff-tier-bar">
                    <div className="volc-buff-tier-meta">
                      <span>{liveBuffs.tierLabel}</span>
                      <span className="mono">
                        {formatNumberDe(liveBuffs.stationedTroopsTotal)}
                        {liveBuffs.nextTierTroops
                          ? ` / ${formatNumberDe(liveBuffs.nextTierTroops)} ${t('ev.buff.unitsSuffix')}`
                          : t('ev.buff.unitsMaxSuffix')}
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
                  <h3 className="volc-section-heading">{t('ev.buff.garrisonTiersTitle')}</h3>
                  <div className="volc-buff-tier-grid">
                    {VOLCANO_GARRISON_TIERS.filter((tierItem) => tierItem.tier > 0).map((tierItem) => {
                      const reached = liveBuffs.tier >= tierItem.tier && liveBuffs.active;
                      return (
                        <div
                          key={tierItem.tier}
                          className={`volc-buff-tier-row${reached ? ' is-reached' : ''}`}
                        >
                          <div>
                            <div className="volc-buff-tier-name">{tierItem.label}</div>
                            <div className="volc-buff-tier-req mono">
                              {t('ev.buff.fromUnits', { count: tierItem.minTroops })}
                            </div>
                          </div>
                          <div className="volc-buff-tier-vals mono">
                            <span className="is-prod">
                              +{tierItem.resourceProdPct}% {t('ev.buff.prodShort')}
                            </span>
                            <span className="is-speed">
                              +{tierItem.troopSpeedPct}% {t('ev.buff.speedShort')}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="volc-phase-note">{t('ev.buff.unitTypesNote')}</p>
                </section>

                <section className="volc-hud-section">
                  <h3 className="volc-section-heading">{t('ev.buff.heroBuffsTitle')}</h3>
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
                                <span className="volc-hero-stationed-tag">{t('ev.buff.inVolcanoTag')}</span>
                              )}
                            </div>
                            <div className="volc-hero-buff-note">
                              {hp.buffTitle} · {hp.note}
                            </div>
                          </div>
                          <div className="volc-hero-buff-nums mono">
                            {hp.resourceProdPct > 0 && (
                              <span className="is-prod">
                                +{hp.resourceProdPct}% {t('ev.buff.prodShort')}
                              </span>
                            )}
                            {hp.troopSpeedPct > 0 && (
                              <span className="is-speed">
                                +{hp.troopSpeedPct}% {t('ev.buff.speedShort')}
                              </span>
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
                  <div className="events-terr-title">{t('ev.terr.title')}</div>
                  <p className="events-terr-sub">{t('ev.terr.sub')}</p>
                  <div className="events-terr-stats">
                    <div className="events-terr-stat">
                      <span>{t('ev.terr.nodes')}</span>
                      <strong className="mono">
                        {claimedNodesTotal}/{allianceNodes.length}
                      </strong>
                    </div>
                    <div className="events-terr-stat">
                      <span>{t('ev.terr.activeAlliances')}</span>
                      <strong className="mono">{alliances.length}</strong>
                    </div>
                    <div className="events-terr-stat">
                      <span>{t('ev.terr.ownControl')}</span>
                      <strong className="mono">
                        {myAlliance ? myAlliance.capturedNodeCount || 0 : 0}
                      </strong>
                    </div>
                  </div>
                </section>

                <section className="volc-section">
                  <h3 className="volc-section-heading">{t('ev.terr.rankingTitle')}</h3>
                  {territoryRanking.length === 0 ? (
                    <p className="volc-empty-note">{t('ev.terr.emptyNote')}</p>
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
                              <AllianceEmblem symbol={ali.emblemSymbol} size={12} />
                              {ali.tag}
                            </span>
                            <div className="events-terr-rank-copy">
                              <strong>{ali.name}</strong>
                              <span>
                                {ali.hq ? t('ev.terr.hqActive') : t('ev.terr.noHq')} ·{' '}
                                {t('ev.terr.totems', { count: ali.totems?.length || 0 })} ·{' '}
                                {formatNumberDe(ali.totalPower)} {t('ev.powerAbbr')}
                              </span>
                            </div>
                            <span className="events-terr-nodes mono">
                              {t('ev.terr.points', { count: ali.capturedNodeCount || 0 })}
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
          <section className="volc-hud-section" aria-label={t('ev.phase.countdownAria')}>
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
                <span>{isBattle ? t('ev.phase.battleActive') : t('ev.phase.shieldActive')}</span>
              </span>
              <span className="volc-phase-date mono">
                {isBattle
                  ? t('ev.phase.endsAt', { time: formatDateTimeDe(effective.battleEndsAt) })
                  : t('ev.phase.startsAt', { time: formatDateTimeDe(effective.nextBattleStartAt) })}
              </span>
            </div>

            <div className="volc-countdown-grid" role="timer" aria-live="off">
              <div className="volc-cd-cell">
                <span className="volc-cd-num mono">{String(countdown.days).padStart(2, '0')}</span>
                <span className="volc-cd-unit">{t('ev.cd.days')}</span>
              </div>
              <div className="volc-cd-cell">
                <span className="volc-cd-num mono">{String(countdown.hours).padStart(2, '0')}</span>
                <span className="volc-cd-unit">{t('ev.cd.hours')}</span>
              </div>
              <div className="volc-cd-cell">
                <span className="volc-cd-num mono">{String(countdown.minutes).padStart(2, '0')}</span>
                <span className="volc-cd-unit">{t('ev.cd.minutes')}</span>
              </div>
              <div className="volc-cd-cell">
                <span className="volc-cd-num mono">{String(countdown.seconds).padStart(2, '0')}</span>
                <span className="volc-cd-unit">{t('ev.cd.seconds')}</span>
              </div>
            </div>

            <div className="volc-progress-track" aria-hidden="true">
              <div
                className={`volc-progress-fill${isBattle ? ' is-battle' : ' is-peace'}`}
                style={{ width: `${progressPct.toFixed(1)}%` }}
              />
            </div>

            <p className="volc-phase-note">
              {isBattle ? t('ev.phase.battleNote') : t('ev.phase.peaceNote')}
            </p>
          </section>

          {/* Segmented Switcher */}
          <div className="volc-tabs" role="tablist" aria-label={t('ev.tabs.detailsAria')}>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'control'}
              className={`volc-tab-btn${activeTab === 'control' ? ' active' : ''}`}
              onClick={() => setActiveTab('control')}
            >
              {t('ev.tabs.control')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'rewards'}
              className={`volc-tab-btn${activeTab === 'rewards' ? ' active' : ''}`}
              onClick={() => setActiveTab('rewards')}
            >
              {t('ev.tabs.rewards')}
            </button>
          </div>

          {activeTab === 'control' ? (
            <div className="volc-tab-content" role="tabpanel">
              {/* Kontroll-Status */}
              <section className="volc-hud-section">
                <h3 className="volc-section-heading">{t('ev.control.title')}</h3>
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
                          <span>{t('ev.control.since', { date: formatDateTimeDe(effective.holderSince) })}</span>
                        </>
                      ) : null}
                    </span>
                  </div>
                  <div className="volc-power-readout">
                    <span className="volc-power-label">{t('ev.control.garrison')}</span>
                    <span className="volc-power-value mono">
                      {formatNumberDe(effective.garrisonPower)} {t('ev.powerAbbr')}
                    </span>
                  </div>
                </div>

                <dl className="volc-detail-list">
                  <div className="volc-detail-row">
                    <dt>{t('ev.control.defendingHeroes')}</dt>
                    <dd>
                      {effectiveForBuffs.garrisonHeroNames &&
                      effectiveForBuffs.garrisonHeroNames.length > 0
                        ? effectiveForBuffs.garrisonHeroNames.join(', ')
                        : t('ev.calderaGuard')}
                    </dd>
                  </div>
                  {hasRuler && (
                    <div className="volc-detail-row">
                      <dt>{t('ev.control.garrisonTroops')}</dt>
                      <dd className="mono">
                        {t('ev.control.totalTroopsBreakdown', {
                          total: formatNumberDe(totalGarrisonTroops),
                          s: troops.slinger || 0,
                          k: troops.clubman || 0,
                          r: troops.dinorider || 0,
                        })}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              {/* Übersicht der aktuellen Boni durch im Vulkan stationierte Helden & Truppen */}
              <section
                className="volc-hud-section volc-bonus-overview-section"
                aria-label={t('ev.bonus.ariaLabel')}
              >
                <div className="volc-section-head-inline">
                  <h3 className="volc-section-heading">
                    {t('ev.bonus.title')}
                  </h3>
                  <span className={`volc-buff-state${isBuffBeneficiary ? ' is-active' : ''}`}>
                    {isBuffBeneficiary
                      ? liveBuffs.holderAllianceTag || myAlliance?.tag
                        ? t('ev.bonus.activeForTag', {
                            tag: liveBuffs.holderAllianceTag || myAlliance?.tag || '',
                          })
                        : t('ev.bonus.activeForTribe')
                      : liveBuffs.active
                      ? liveBuffs.holderAllianceTag
                        ? t('ev.bonus.activeForTag', { tag: liveBuffs.holderAllianceTag })
                        : t('ev.bonus.foreignRuler')
                      : t('ev.bonus.activeOnConquest')}
                  </span>
                </div>

                <p className="volc-bonus-overview-lead">
                  {hasRuler
                    ? t('ev.bonus.unlockedByLead', {
                        heroes: (effectiveForBuffs.garrisonHeroNames || []).filter(
                          (n) => n !== 'Vulkan-Wächter' && n !== 'Kaldera-Wache'
                        ).length,
                        units: formatNumberDe(totalGarrisonTroops),
                      })
                    : t('ev.bonus.unoccupiedLead', {
                        units: formatNumberDe(totalGarrisonTroops),
                      })}
                </p>

                <div className="volc-buff-kpi-grid">
                  <div className={`volc-buff-kpi is-prod${isBuffBeneficiary ? ' is-live' : ''}`}>
                    <span className="volc-buff-kpi-label">{t('ev.buff.resourceProd')}</span>
                    <strong className="volc-buff-kpi-val mono">
                      +{stationedPreview.resourceProdPct} %
                    </strong>
                    <span className="volc-buff-kpi-sub mono">
                      {t('ev.buff.heroesTroopsSplit', {
                        h: stationedPreview.heroResourceProdPct,
                        t: stationedPreview.troopResourceProdPct,
                      })}
                    </span>
                  </div>
                  <div className={`volc-buff-kpi is-speed${isBuffBeneficiary ? ' is-live' : ''}`}>
                    <span className="volc-buff-kpi-label">{t('ev.buff.troopSpeed')}</span>
                    <strong className="volc-buff-kpi-val mono">
                      +{stationedPreview.troopSpeedPct} %
                    </strong>
                    <span className="volc-buff-kpi-sub mono">
                      {t('ev.buff.heroesTroopsSplit', {
                        h: stationedPreview.heroTroopSpeedPct,
                        t: stationedPreview.troopSpeedFromUnitsPct,
                      })}
                    </span>
                  </div>
                </div>

                <div className="volc-buff-tier-bar">
                  <div className="volc-buff-tier-meta">
                    <span>
                      {t('ev.bonus.garrisonTierPrefix', { tier: stationedPreview.tierLabel })}
                    </span>
                    <span className="mono">
                      {formatNumberDe(stationedPreview.stationedTroopsTotal)}
                      {stationedPreview.nextTierTroops
                        ? ` / ${formatNumberDe(stationedPreview.nextTierTroops)} ${t('ev.buff.unitsSuffix')}`
                        : t('ev.buff.unitsMaxSuffix')}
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
                      <span>{t('ev.bonus.stationedHeroesHead')}</span>
                      <span className="mono">
                        +{stationedPreview.heroResourceProdPct}% {t('ev.buff.prodShort')} · +
                        {stationedPreview.heroTroopSpeedPct}% {t('ev.buff.speedShort')}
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
                                <strong>{t('ev.bonus.heroPrefix', { name: item.sourceLabel })}</strong>
                                <span>{item.note}</span>
                              </div>
                              <div className="volc-buff-breakdown-vals mono">
                                {item.resourceProdPct > 0 && (
                                  <span className="is-prod">
                                    +{item.resourceProdPct}% {t('ev.buff.resourceProd')}
                                  </span>
                                )}
                                {item.troopSpeedPct > 0 && (
                                  <span className="is-speed">
                                    +{item.troopSpeedPct}% {t('ev.buff.troopSpeed')}
                                  </span>
                                )}
                              </div>
                            </li>
                          ))}
                      </ul>
                    ) : (
                      <div className="volc-bonus-empty-row">{t('ev.bonus.noHeroesEmpty')}</div>
                    )}
                  </div>

                  <div className="volc-bonus-source-group">
                    <div className="volc-bonus-source-head">
                      <span>
                        {t('ev.bonus.stationedTroopsHead', {
                          count: formatNumberDe(totalGarrisonTroops),
                        })}
                      </span>
                      <span className="mono">
                        +{stationedPreview.troopResourceProdPct}% {t('ev.buff.prodShort')} · +
                        {stationedPreview.troopSpeedFromUnitsPct}% {t('ev.buff.speedShort')}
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
                                  +{item.resourceProdPct}% {t('ev.buff.resourceProd')}
                                </span>
                              )}
                              {item.troopSpeedPct > 0 && (
                                <span className="is-speed">
                                  +{item.troopSpeedPct}% {t('ev.buff.troopSpeed')}
                                </span>
                              )}
                            </div>
                          </li>
                        ))}
                      <li className="volc-buff-breakdown-row">
                        <div className="volc-buff-breakdown-copy">
                          <strong>
                            {getUnitDisplayMeta('clubman').name} ({formatNumberDe(unitBonusBreakdown.clubmanCount)})
                          </strong>
                          <span>{t('ev.bonus.clubmanSpec')}</span>
                        </div>
                        <div className="volc-buff-breakdown-vals mono">
                          <span className="is-prod">
                            +{unitBonusBreakdown.clubProdPct}% {t('ev.buff.resourceProd')}
                          </span>
                        </div>
                      </li>
                      <li className="volc-buff-breakdown-row">
                        <div className="volc-buff-breakdown-copy">
                          <strong>
                            {getUnitDisplayMeta('slinger').name} ({formatNumberDe(unitBonusBreakdown.slingerCount)})
                          </strong>
                          <span>{t('ev.bonus.slingerSpec')}</span>
                        </div>
                        <div className="volc-buff-breakdown-vals mono">
                          <span className="is-prod">
                            +{unitBonusBreakdown.slingerProdPct}% {t('ev.buff.resourceProd')}
                          </span>
                          <span className="is-speed">
                            +{unitBonusBreakdown.slingerSpeedPct}% {t('ev.buff.troopSpeed')}
                          </span>
                        </div>
                      </li>
                      <li className="volc-buff-breakdown-row">
                        <div className="volc-buff-breakdown-copy">
                          <strong>
                            {getUnitDisplayMeta('dinorider').name} ({formatNumberDe(unitBonusBreakdown.dinoriderCount)})
                          </strong>
                          <span>{t('ev.bonus.riderSpec')}</span>
                        </div>
                        <div className="volc-buff-breakdown-vals mono">
                          <span className="is-speed">
                            +{unitBonusBreakdown.riderSpeedPct}% {t('ev.buff.troopSpeed')}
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
                  {t('ev.bonus.viewAllDetailsBtn')}
                </button>
              </section>

              {/* Mobilisierungs-Status */}
              <section className="volc-hud-section" aria-label={t('ev.mob.title')}>
                <div className="volc-section-head-inline">
                  <h3 className="volc-section-heading">{t('ev.mob.title')}</h3>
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
                      <span className="volc-garrison-title">{t('ev.mob.stationedTitle')}</span>
                      <span className="volc-garrison-count mono">
                        {t('ev.mob.soldiersAndHeroes', {
                          troops: formatNumberDe(stationedGarrison.totalTroops),
                          heroes: stationedGarrison.heroIds.length,
                        })}
                      </span>
                    </div>
                    <div className="volc-garrison-meta mono">
                      <span>
                        {UNIT_KEYS.filter((uKey) => stationedGarrison.troops[uKey] > 0)
                          .map((uKey) => `${formatNumberDe(stationedGarrison.troops[uKey])} ${getUnitDisplayMeta(uKey).name}`)
                          .join(' · ')}
                      </span>
                      {stationedGarrison.heroNames.length > 0 ? (
                        <span className="volc-mob-heroes">{stationedGarrison.heroNames.join(', ')}</span>
                      ) : null}
                    </div>
                    <div className="volc-garrison-buff-strip mono">
                      <span className="is-prod">
                        +{stationedPreview.resourceProdPct}% {t('ev.buff.resourceProd')}
                      </span>
                      <span>·</span>
                      <span className="is-speed">
                        +{stationedPreview.troopSpeedPct}% {t('ev.buff.troopSpeed')}
                      </span>
                    </div>
                    <p className="volc-garrison-note">
                      {mob.injuredTotal && mob.injuredTotal > 0
                        ? t('ev.mob.stationedNoteWithInjured', {
                            injured: formatNumberDe(mob.injuredTotal),
                          })
                        : t('ev.mob.stationedNote', { injured: '' })}
                    </p>
                  </div>
                ) : null}

                <div className="volc-mob-summary">
                  <div className="volc-mob-main">
                    <span className="volc-mob-count mono">
                      {isMobilizationMarching
                        ? t('ev.mob.unitsInAction', { count: formatNumberDe(mob.assignedTotal) })
                        : isOwnRuler
                        ? t('ev.mob.reinforcementReady', {
                            assigned: formatNumberDe(mob.assignedTotal),
                            avail: formatNumberDe(mob.assignableTotal),
                          })
                        : t('ev.mob.unitsAssigned', {
                            cur: formatNumberDe(mob.assignedTotal),
                            avail: formatNumberDe(mob.assignableTotal),
                          })}
                    </span>
                    <span className="volc-mob-meta">
                      {isMobilizationMarching ? (
                        <>
                          <span>{formatMarchPhaseLocalized(mob.marchPhase)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="mono">
                            {t('ev.mob.heroesCount', {
                              cur: mob.assignedHeroes,
                              max: mob.maxHeroes,
                            })}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="mono">
                            {t('ev.mob.heroesCount', {
                              cur: mob.assignedHeroes,
                              max: mob.maxHeroes,
                            })}
                          </span>
                          {mob.assignedHeroNames.length > 0 ? (
                            <span className="volc-mob-heroes">{mob.assignedHeroNames.join(', ')}</span>
                          ) : null}
                        </>
                      )}
                    </span>
                  </div>
                  <div className="volc-power-readout">
                    <span className="volc-power-label">
                      {isOwnRuler ? t('ev.mob.reinforcementLabel') : t('ev.mob.squadStrengthLabel')}
                    </span>
                    <span className="volc-mob-power mono">
                      {formatNumberDe(mob.squadPower)} {t('ev.powerAbbr')}
                    </span>
                  </div>
                </div>

                {(mob.assignedTotal > 0 || mob.assignedHeroes > 0) && (
                  <div className="volc-draft-buff-preview">
                    <span className="volc-draft-buff-label">
                      {t('ev.mob.draftBuffLabel', { tier: draftBuffPreview.tierLabel })}
                    </span>
                    <div className="volc-draft-buff-pills mono">
                      <span className="is-prod">
                        +{draftBuffPreview.resourceProdPct}% {t('ev.buff.resourceProd')}
                      </span>
                      <span className="is-speed">
                        +{draftBuffPreview.troopSpeedPct}% {t('ev.buff.troopSpeed')}
                      </span>
                    </div>
                  </div>
                )}

                {emptyNoteKey ? (
                  <p className="volc-empty-note">{t(emptyNoteKey)}</p>
                ) : (
                  <>
                    <ul className="volc-mob-unit-list">
                      {UNIT_KEYS.map((uKey) => {
                        const unitLabel = getUnitDisplayMeta(uKey).name;
                        const assigned = mob.assignedTroops[uKey] || 0;
                        const available = mob.availableTroops[uKey] || 0;
                        const canDec = !isMobilizationMarching && assigned > 0;
                        const canInc = canFillAll && assigned < available;
                        const shown = troopPreview?.unit === uKey ? troopPreview.value : assigned;
                        return (
                          <li key={uKey} className="volc-mob-unit-row">
                            <span className="volc-mob-unit-name">{unitLabel}</span>
                            <div className="volc-mob-unit-right">
                              <span className="volc-mob-unit-count mono">
                                {isMobilizationMarching
                                  ? formatNumberDe(assigned)
                                  : `${formatNumberDe(shown)} / ${formatNumberDe(available)}`}
                              </span>
                              {!isMobilizationMarching ? (
                                <div className="volc-mob-stepper">
                                  <button
                                    type="button"
                                    className="volc-mob-step-btn"
                                    aria-label={t('ev.mob.decreaseUnitAria', { unit: unitLabel })}
                                    disabled={!canDec}
                                    onClick={() => onAdjustTroop(uKey, -1)}
                                  >
                                    −
                                  </button>
                                  <button
                                    type="button"
                                    className="volc-mob-step-btn"
                                    aria-label={t('ev.mob.increaseUnitAria', { unit: unitLabel })}
                                    disabled={!canInc}
                                    onClick={() => onAdjustTroop(uKey, 1)}
                                  >
                                    +
                                  </button>
                                </div>
                              ) : null}
                            </div>
                            {!isMobilizationMarching ? (
                              <VolcanoTroopSlider
                                value={assigned}
                                max={troopSliderMax(available, assigned, mob.assignedTotal, mob.assignableTotal)}
                                label={unitLabel}
                                onPreview={(n) => setTroopPreview(n === null ? null : { unit: uKey, value: n })}
                                onCommit={(n) => onAdjustTroop(uKey, n - assigned)}
                              />
                            ) : null}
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
                          {t('ev.mob.assignAllBtn')}
                        </button>
                        <button
                          type="button"
                          className="volc-mob-quick-btn"
                          disabled={!canClearAll}
                          onClick={onClearTroops}
                        >
                          {t('ev.mob.clearBtn')}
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
                <h3 className="volc-section-heading">{t('ev.rew.conquestRewardsTitle')}</h3>
                <ul className="volc-reward-list">
                  <li className="volc-reward-row">
                    <div>
                      <div className="volc-reward-name">{t('ev.rew.goldenBonesName')}</div>
                      <div className="volc-reward-desc">{t('ev.rew.goldenBonesDesc')}</div>
                    </div>
                    <span className="volc-reward-val mono">+3</span>
                  </li>
                  <li className="volc-reward-row">
                    <div>
                      <div className="volc-reward-name">{t('ev.rew.heroXpName')}</div>
                      <div className="volc-reward-desc">{t('ev.rew.heroXpDesc')}</div>
                    </div>
                    <span className="volc-reward-val mono">+450 XP</span>
                  </li>
                  <li className="volc-reward-row">
                    <div>
                      <div className="volc-reward-name">{t('ev.rew.warLootName')}</div>
                      <div className="volc-reward-desc">{t('ev.rew.warLootDesc')}</div>
                    </div>
                    <span className="volc-reward-val mono">+1.050</span>
                  </li>
                </ul>
              </section>

              {/* Letzte Server-Gefechte */}
              <section className="volc-hud-section">
                <h3 className="volc-section-heading">{t('ev.rew.recentBattlesTitle')}</h3>
                {recentBattles.length === 0 ? (
                  <p className="volc-empty-note">
                    {t('ev.rew.noBattlesEmpty', { cycle: Math.max(1, effective.cycleNumber) })}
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
                        ? t('ev.rew.outcomeReinforced')
                        : isConquest
                        ? t('ev.rew.outcomeConquered')
                        : t('ev.rew.outcomeRepelled');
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
                            {t('ev.rew.battlePowerLine', {
                              atk: formatNumberDe(entry.attackerPower),
                              def: formatNumberDe(entry.defenderPower),
                            })}
                            {!isReinforce && woundedCount > 0
                              ? t('ev.rew.woundedLine', { count: formatNumberDe(woundedCount) })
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
                    {isBattle ? t('ev.footer.openBattleMenu') : t('ev.footer.openCitadel')}
                  </button>
                  <button
                    type="button"
                    className="volc-btn-secondary"
                    onClick={handleFocusClick}
                  >
                    {t('ev.footer.showOnMap')}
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
