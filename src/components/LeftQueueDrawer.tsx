import { gameNow } from '../game/gameClock';
import React, { useEffect, useState } from 'react';
import type {
  LeftDrawerDailyTaskSnapshot,
  LeftDrawerQueuesSnapshot,
  TroopKey,
  TroopTrainingSnapshot,
} from '../game/gameRuntime';
import { useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { useMultiplayer } from '../hooks/useMultiplayer';
import type { WeeklyView } from '../shared/weeklyRules';
import { WeeklyGoalsList } from './WeeklyGoalsList';

interface LeftQueueDrawerProps {
  visible: boolean;
  queues: LeftDrawerQueuesSnapshot | null;
  training: TroopTrainingSnapshot | null;
  onOpenBuilding: (buildingId?: string, subTab?: string) => void;
  onOpenBarracks: (troopType: TroopKey) => void;
  onOpenResearch: () => void;
  onOpenWorldMap: (tileX?: number, tileY?: number) => void;
  onOpenDailyLogin: () => void;
  onOpenVip: () => void;
  onOpenSpeedup: (kind: 'build' | 'research' | 'train' | 'heal', targetId?: string) => void;
  onOpenSecondQueueUnlock: () => void;
  onClaimWeekly: (tier: number) => Promise<{ ok: boolean; error?: string }>;
}

type DrawerTab = 'settlement' | 'wilderness' | 'daily' | 'weekly';

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (days > 0) {
    return `${days}d ${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}:${ss}`;
}

function calcProgressPct(startedAt: number, endsAt: number, nowMs: number): number {
  const total = Math.max(1000, endsAt - startedAt);
  const elapsed = Math.max(0, nowMs - startedAt);
  return Math.min(100, Math.max(4, (elapsed / total) * 100));
}

const TROOP_ROWS: Array<{
  key: TroopKey;
  labelKey: string;
  label: string;
  reqBonfire: number;
  iconType: 'clubman' | 'slinger' | 'dinorider';
}> = [
  { key: 'dinorider', labelKey: 'troop.dinorider', label: 'Dinoreiter', reqBonfire: 4, iconType: 'dinorider' },
  { key: 'clubman', labelKey: 'troop.clubman', label: 'Keulenschwinger', reqBonfire: 5, iconType: 'clubman' },
  { key: 'slinger', labelKey: 'troop.slinger', label: 'Steinschleuderer', reqBonfire: 5, iconType: 'slinger' },
];

const ActionJumpButton: React.FC<{
  onClick: () => void;
  title: string;
  showDot?: boolean;
}> = ({ onClick, title, showDot }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-label={title}
    className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-400/55 bg-gradient-to-b from-amber-500/35 via-orange-600/30 to-amber-900/55 text-amber-100 shadow-[inset_0_1px_0_rgba(254,243,199,0.35),0_2px_6px_rgba(0,0,0,0.5)] hover:border-amber-300 hover:from-amber-500/50 hover:to-orange-700/60 active:scale-95 transition"
  >
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h13" />
      <path d="m13 6 6 6-6 6" />
    </svg>
    {showDot && (
      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-[#1a130f] bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]" />
    )}
  </button>
);

const SpeedupActionButton: React.FC<{
  onClick: () => void;
  title: string;
  label?: string;
}> = ({ onClick, title, label = 'Beschleunigen' }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className="mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-lg border border-emerald-400/55 bg-gradient-to-b from-emerald-500/30 via-emerald-700/35 to-emerald-950/75 px-2 py-1 text-[10.5px] font-extrabold tracking-wide text-emerald-100 shadow-[inset_0_1px_0_rgba(167,243,208,0.3),0_2px_6px_rgba(0,0,0,0.45)] hover:border-emerald-300 hover:from-emerald-500/45 hover:to-emerald-800/75 active:scale-[0.98] transition"
  >
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
    <span>{label}</span>
  </button>
);

export const LeftQueueDrawer: React.FC<LeftQueueDrawerProps> = ({
  visible,
  queues,
  training,
  onOpenBuilding,
  onOpenBarracks,
  onOpenResearch,
  onOpenWorldMap,
  onOpenDailyLogin,
  onOpenVip,
  onOpenSpeedup,
  onOpenSecondQueueUnlock,
  onClaimWeekly,
}) => {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<DrawerTab>('settlement');
  const [nowMs, setNowMs] = useState<number>(() => gameNow());
  const [containerLeftPx, setContainerLeftPx] = useState<number>(0);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(gameNow()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Wochenziele nur laden, solange die Leiste offen ist (alle 30 s)
  const { fetchWeekly } = useMultiplayer();
  const [weekly, setWeekly] = useState<WeeklyView | null>(null);
  useEffect(() => {
    if (!expanded) return;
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
  }, [expanded, fetchWeekly]);

  useEffect(() => {
    const updatePosition = () => {
      const shellEl = document.getElementById('appShell');
      if (shellEl) {
        const rect = shellEl.getBoundingClientRect();
        setContainerLeftPx(Math.max(0, rect.left));
      } else {
        setContainerLeftPx(0);
      }
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    const obs = new ResizeObserver(updatePosition);
    const shellEl = document.getElementById('appShell');
    if (shellEl) obs.observe(shellEl);
    return () => {
      window.removeEventListener('resize', updatePosition);
      obs.disconnect();
    };
  }, []);

  if (!visible) return null;

  const activeBuild =
    queues?.activeBuild && queues.activeBuild.endsAt > nowMs
      ? queues.activeBuild
      : null;
  const activeBuild2 =
    queues?.activeBuild2 && queues.activeBuild2.endsAt > nowMs
      ? queues.activeBuild2
      : null;
  const secondQueue = queues?.secondBuildQueue || null;
  const secondQueuePermanent = Boolean(secondQueue?.isPermanent);
  const secondQueueUntil = secondQueue?.unlockedUntil ?? null;
  const secondQueueTimedActive =
    !secondQueuePermanent && Boolean(secondQueueUntil && secondQueueUntil > nowMs);
  const secondQueueUnlocked = secondQueuePermanent || secondQueueTimedActive;
  const activeResearch =
    queues?.activeResearch && queues.activeResearch.endsAt > nowMs
      ? queues.activeResearch
      : null;
  const marches = (queues?.marches || []).filter((m) => m.standing || m.phaseEndsAt > nowMs - 2000);
  const maxMarches = Math.max(1, queues?.maxMarches || 1);
  const nextMarchUnlock = queues?.nextMarchQueueUnlockLevel ?? null;
  const dailyTasks = queues?.dailyTasks || [];

  const settlementAlert = Boolean(queues?.hasSettlementIdleAlert);
  const wildernessAlert = marches.length > 0;
  const dailyAlert = Boolean(queues?.hasDailyReadyAlert);

  const handleDailyTaskAction = (task: LeftDrawerDailyTaskSnapshot) => {
    switch (task.actionKind) {
      case 'daily_login':
        onOpenDailyLogin();
        break;
      case 'vip':
        onOpenVip();
        break;
      case 'market':
        onOpenBuilding('marketplace');
        break;
      case 'building':
        onOpenBuilding(task.buildingId || queues?.nextUpgradeableBuildingId || 'bonfire');
        break;
      case 'train':
        onOpenBarracks('slinger');
        break;
      case 'research':
        onOpenResearch();
        break;
      case 'worldmap':
        onOpenWorldMap();
        break;
    }
  };

  return (
    <div
      className="queue-drawer fixed top-1/2 -translate-y-1/2 z-[45] select-none pointer-events-none"
      style={{ left: `${containerLeftPx}px` }}
      aria-label="Siedlungs- und Wildnis-Übersicht"
    >
      {/* Eingeklappter Pfeil-Button an der linken Kante des Spielfelds (vertikal mittig) */}
      {!expanded && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            title="Seiten-Drawer ausklappen"
            aria-label="Seiten-Drawer ausklappen"
            className="pointer-events-auto group relative flex h-14 w-7 items-center justify-center rounded-r-xl border border-l-0 border-amber-500/55 bg-gradient-to-b from-[#261c16]/95 via-[#1a130f]/95 to-[#120d0a]/95 text-amber-200 shadow-[4px_4px_18px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(254,243,199,0.2)] hover:w-8 hover:border-amber-400 hover:text-amber-100 active:scale-95 transition-all"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="text-amber-300 group-hover:translate-x-0.5 transition-transform"
            >
              <path d="M9 5v14l8-7-8-7z" />
            </svg>
            {(settlementAlert || dailyAlert) && (
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-[#140f0c] bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]" />
            )}
          </button>
        </div>
      )}

      {/* Ausgeklappter Seiten-Drawer im dunklen Basalt-/Glut-Design */}
      {expanded && (
        <div className="pointer-events-auto relative flex items-center">
          <div className="w-[282px] sm:w-[298px] rounded-r-2xl border border-l-0 border-amber-500/40 bg-gradient-to-b from-[#1e1713]/96 via-[#15100d]/96 to-[#0e0b09]/96 p-2.5 text-stone-100 shadow-[10px_14px_38px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(254,243,199,0.14)] backdrop-blur-md">
            {/* Obere 4 Tabs: Siedlung | Wildnis | Täglich | Woche */}
            <div className="flex gap-1 mb-2.5 [&>button]:flex-auto [&>button]:px-1 [&>button]:text-[11px]">
              <button
                type="button"
                onClick={() => setActiveTab('settlement')}
                className={`relative rounded-lg border py-1.5 text-xs font-extrabold tracking-wide transition ${
                  activeTab === 'settlement'
                    ? 'border-amber-400/80 bg-gradient-to-b from-amber-500/35 via-orange-600/30 to-amber-900/50 text-amber-100 shadow-[inset_0_1px_0_rgba(254,243,199,0.3)]'
                    : 'border-stone-700/70 bg-stone-900/75 text-stone-300 hover:border-amber-500/40 hover:text-amber-200'
                }`}
              >
                {t('drawer.tab.settlement')}
                {settlementAlert && (
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-red-500 shadow-[0_0_5px_rgba(239,68,68,0.9)]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const bfLvl = queues?.bonfireLevel ?? 0;
                  if (bfLvl < 4) {
                    onOpenWorldMap();
                    return;
                  }
                  setActiveTab('wilderness');
                }}
                title={
                  (queues?.bonfireLevel ?? 0) < 4
                    ? t('unlock.sfHint', { lv: 4 }, 'Freischaltung ab SF Stufe 4')
                    : undefined
                }
                className={`relative rounded-lg border py-1.5 text-xs font-extrabold tracking-wide transition ${
                  (queues?.bonfireLevel ?? 0) < 4
                    ? 'border-stone-700/60 bg-stone-950/75 text-stone-500 opacity-75 hover:border-amber-500/40'
                    : activeTab === 'wilderness'
                    ? 'border-amber-400/80 bg-gradient-to-b from-amber-500/35 via-orange-600/30 to-amber-900/50 text-amber-100 shadow-[inset_0_1px_0_rgba(254,243,199,0.3)]'
                    : 'border-stone-700/70 bg-stone-900/75 text-stone-300 hover:border-amber-500/40 hover:text-amber-200'
                }`}
              >
                <span className="inline-flex items-center justify-center gap-1">
                  {(queues?.bonfireLevel ?? 0) < 4 && (
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="4" y="11" width="16" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                  )}
                  <span>{t('drawer.tab.wilderness')}</span>
                </span>
                {(queues?.bonfireLevel ?? 0) >= 4 && wildernessAlert && (
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_5px_rgba(251,191,36,0.9)]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('daily')}
                className={`relative rounded-lg border py-1.5 text-xs font-extrabold tracking-wide transition ${
                  activeTab === 'daily'
                    ? 'border-amber-400/80 bg-gradient-to-b from-amber-500/35 via-orange-600/30 to-amber-900/50 text-amber-100 shadow-[inset_0_1px_0_rgba(254,243,199,0.3)]'
                    : 'border-stone-700/70 bg-stone-900/75 text-stone-300 hover:border-amber-500/40 hover:text-amber-200'
                }`}
              >
                {t('drawer.tab.daily')}
                {dailyAlert && (
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-red-500 shadow-[0_0_5px_rgba(239,68,68,0.9)]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('weekly')}
                className={`relative rounded-lg border py-1.5 text-xs font-extrabold tracking-wide transition ${
                  activeTab === 'weekly'
                    ? 'border-amber-400/80 bg-gradient-to-b from-amber-500/35 via-orange-600/30 to-amber-900/50 text-amber-100 shadow-[inset_0_1px_0_rgba(254,243,199,0.3)]'
                    : 'border-stone-700/70 bg-stone-900/75 text-stone-300 hover:border-amber-500/40 hover:text-amber-200'
                }`}
              >
                {tm('Woche')}
                {weekly?.tiers.some((tier) => tier.unlocked && !tier.claimed) && (
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-red-500 shadow-[0_0_5px_rgba(239,68,68,0.9)]" />
                )}
              </button>
            </div>

            {activeTab === 'weekly' && (
              <div className="max-h-[58vh] overflow-y-auto pr-0.5 text-xs">
                {weekly && (
                  <WeeklyGoalsList
                    weekly={weekly}
                    onClaim={async (tier) => {
                      const r = await onClaimWeekly(tier);
                      const w = await fetchWeekly();
                      if (w) setWeekly(w);
                      return r;
                    }}
                  />
                )}
              </div>
            )}

            {/* TAB 1: SIEDLUNG */}
            {activeTab === 'settlement' && (
              <div className="max-h-[58vh] overflow-y-auto pr-0.5 space-y-2.5">
                {/* Sektion: Bauschleife */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 px-1 text-[11px] font-extrabold tracking-wide text-amber-200/95">
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 21h18" />
                      <path d="M5 21V7l3-2 3 2v14" />
                      <path d="M13 21V11l3-2 3 2v10" />
                    </svg>
                    <span>{t('drawer.buildQueue')}</span>
                  </div>

                  {/* Bauschleife 1 */}
                  <div className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-[#231b16]/90 px-2.5 py-2 shadow-inner">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-400/45 bg-gradient-to-b from-amber-600/35 to-amber-950/80 text-amber-300">
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m15 12-8.5 8.5c-.83.83-2.17.83-3 0 0 0 0 0 0 0a2.12 2.12 0 0 1 0-3L12 9" />
                        <path d="M17.64 15 22 10.64" />
                        <path d="m20.91 11.7-1.25-1.25c-.6-.6-.93-1.4-.93-2.25v-.86L16.01 4.6a5.56 5.56 0 0 0-3.94-1.64H9l.92.82A6.18 6.18 0 0 1 12 8.4v1.56l2 2h2.47l2.26 1.91" />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1 text-center">
                      <div className="text-[11.5px] font-extrabold text-stone-100">
                        {activeBuild
                          ? `${activeBuild.buildingName} ${t('hud.levelShort')} ${activeBuild.targetLevel}`
                          : t('drawer.buildSlot1')}
                      </div>
                      {activeBuild ? (
                        <>
                          <div className="relative mt-1 h-4 w-full overflow-hidden rounded-full border border-emerald-500/40 bg-stone-950/90">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-lime-400 transition-all duration-500"
                              style={{
                                width: `${calcProgressPct(
                                  activeBuild.startedAt,
                                  activeBuild.endsAt,
                                  nowMs
                                ).toFixed(1)}%`,
                              }}
                            />
                            <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                              {formatCountdown(activeBuild.endsAt - nowMs)}
                            </span>
                          </div>
                          <SpeedupActionButton
                            onClick={() => onOpenSpeedup('build', activeBuild.buildingId)}
                            title={`${activeBuild.buildingName} (${t('drawer.speedup')})`}
                            label={t('drawer.speedup')}
                          />
                        </>
                      ) : (
                        <div className="text-[11px] font-semibold text-stone-400">
                          {t('drawer.empty')}
                        </div>
                      )}
                    </div>
                    <ActionJumpButton
                      onClick={() =>
                        onOpenBuilding(
                          activeBuild
                            ? activeBuild.buildingId
                            : queues?.nextUpgradeableBuildingId || 'bonfire'
                        )
                      }
                      title={
                        activeBuild
                          ? `Zu ${activeBuild.buildingName} springen`
                          : `Nächstes Gebäude ausbauen (${queues?.nextUpgradeableBuildingName || 'Signalfeuer'})`
                      }
                      showDot={!activeBuild}
                    />
                  </div>

                  {/* Bauschleife 2 (Gesperrt / Zeitlich 72h / Dauerhaft / Aktiver Bau) */}
                  <div
                    onClick={() => {
                      if (!secondQueueUnlocked && !activeBuild2) {
                        onOpenSecondQueueUnlock();
                      }
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 shadow-inner transition ${
                      !secondQueueUnlocked && !activeBuild2
                        ? 'cursor-pointer border-stone-700/75 bg-[#1b1512]/90 hover:border-amber-400/60'
                        : 'border-amber-500/25 bg-[#231b16]/90'
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                        secondQueueUnlocked || activeBuild2
                          ? 'border-orange-400/55 bg-gradient-to-b from-orange-500/40 to-orange-950/85 text-orange-200'
                          : 'border-stone-600/70 bg-stone-900/90 text-stone-400'
                      }`}
                    >
                      {secondQueueUnlocked || activeBuild2 ? (
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="m15 12-8.5 8.5c-.83.83-2.17.83-3 0 0 0 0 0 0 0a2.12 2.12 0 0 1 0-3L12 9" />
                          <path d="M17.64 15 22 10.64" />
                          <path d="m20.91 11.7-1.25-1.25c-.6-.6-.93-1.4-.93-2.25v-.86L16.01 4.6a5.56 5.56 0 0 0-3.94-1.64H9l.92.82A6.18 6.18 0 0 1 12 8.4v1.56l2 2h2.47l2.26 1.91" />
                        </svg>
                      ) : (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="4" y="11" width="16" height="10" rx="2" />
                          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                        </svg>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 text-center">
                      <div className="text-[11.5px] font-extrabold text-stone-100">
                        {activeBuild2
                          ? `${activeBuild2.buildingName} ${t('hud.levelShort')} ${activeBuild2.targetLevel}`
                          : t('drawer.buildSlot2')}
                      </div>

                      {activeBuild2 ? (
                        <>
                          <div className="relative mt-1 h-4 w-full overflow-hidden rounded-full border border-emerald-500/40 bg-stone-950/90">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-lime-400 transition-all duration-500"
                              style={{
                                width: `${calcProgressPct(
                                  activeBuild2.startedAt,
                                  activeBuild2.endsAt,
                                  nowMs
                                ).toFixed(1)}%`,
                              }}
                            />
                            <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                              {formatCountdown(activeBuild2.endsAt - nowMs)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[9.5px] font-bold text-amber-300/90">
                            {secondQueuePermanent
                              ? t('drawer.permanentActive')
                              : secondQueueTimedActive && secondQueueUntil
                              ? `${formatCountdown(secondQueueUntil - nowMs)}`
                              : t('drawer.expiredCompleting')}
                          </div>
                          <SpeedupActionButton
                            onClick={() => onOpenSpeedup('build', activeBuild2.buildingId)}
                            title={`${activeBuild2.buildingName} (${t('drawer.speedup')})`}
                            label={t('drawer.speedup')}
                          />
                        </>
                      ) : secondQueueUnlocked ? (
                        <>
                          <div className="text-[11px] font-semibold text-stone-300">
                            {t('drawer.empty')}
                          </div>
                          <div className="font-mono text-[9.5px] font-bold text-amber-300/95">
                            {secondQueuePermanent
                              ? t('drawer.permanentUnlocked')
                              : secondQueueUntil
                              ? `${t('drawer.active')} · ${formatCountdown(secondQueueUntil - nowMs)}`
                              : t('drawer.active')}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-[10.5px] font-semibold text-stone-400">
                            {t('drawer.locked')}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenSecondQueueUnlock();
                            }}
                            className="mt-1 inline-flex w-full items-center justify-center rounded-lg border border-amber-400/55 bg-gradient-to-b from-amber-500/30 via-orange-600/35 to-amber-950/70 px-2 py-1 text-[10px] font-extrabold tracking-wide text-amber-100 hover:border-amber-300 hover:from-amber-500/45 active:scale-[0.98] transition"
                          >
                            {t('drawer.unlock')}
                          </button>
                        </>
                      )}
                    </div>

                    {activeBuild2 ? (
                      <ActionJumpButton
                        onClick={() => onOpenBuilding(activeBuild2.buildingId)}
                        title={activeBuild2.buildingName}
                        showDot={false}
                      />
                    ) : secondQueueUnlocked ? (
                      <ActionJumpButton
                        onClick={() =>
                          onOpenBuilding(queues?.nextUpgradeableBuildingId || 'bonfire')
                        }
                        title={t('drawer.buildSlot2')}
                        showDot={true}
                      />
                    ) : (
                      <ActionJumpButton
                        onClick={() => onOpenSecondQueueUnlock()}
                        title={t('drawer.unlock')}
                        showDot={false}
                      />
                    )}
                  </div>
                </div>

                {/* Sektion: Ausbildung */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 px-1 text-[11px] font-extrabold tracking-wide text-amber-200/95">
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 2a8 8 0 0 0-8 8v5l3 3h10l3-3v-5a8 8 0 0 0-8-8Z" />
                      <path d="M9 12h6" />
                    </svg>
                    <span>{t('drawer.training')}</span>
                  </div>

                  {TROOP_ROWS.map((row) => {
                    const troopLabel = t(row.labelKey, undefined, row.label);
                    const slot = training?.slots?.[row.key];
                    const job =
                      slot?.activeJob && slot.activeJob.endsAt > nowMs
                        ? slot.activeJob
                        : null;
                    const isBuiltAndIdle = Boolean(
                      slot && slot.buildingLevel > 0 && !job
                    );
                    return (
                      <div
                        key={row.key}
                        className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-[#231b16]/90 px-2.5 py-2 shadow-inner"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-400/45 bg-gradient-to-b from-amber-600/30 to-stone-950 text-amber-300">
                          {row.iconType === 'clubman' && (
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                            </svg>
                          )}
                          {row.iconType === 'slinger' && (
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M4 20 20 4" />
                              <path d="M15 4h5v5" />
                              <path d="M6 12c0-4 2-6 6-6" />
                              <path d="M12 18c4 0 6-2 6-6" />
                            </svg>
                          )}
                          {row.iconType === 'dinorider' && (
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="m3 21 15-15" />
                              <path d="m15 3 6 6-4 2-4-4 2-4Z" />
                            </svg>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 text-center">
                          <div className="text-[11.5px] font-extrabold text-stone-100">
                            {job ? `${troopLabel} (${job.count.toLocaleString('de-DE')}×)` : troopLabel}
                          </div>
                          {job ? (
                            <>
                              <div className="relative mt-1 h-4 w-full overflow-hidden rounded-full border border-emerald-500/40 bg-stone-950/90">
                                <div
                                  className="h-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-lime-400 transition-all duration-500"
                                  style={{
                                    width: `${calcProgressPct(
                                      job.startedAt,
                                      job.endsAt,
                                      nowMs
                                    ).toFixed(1)}%`,
                                  }}
                                />
                                <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                                  {formatCountdown(job.endsAt - nowMs)}
                                </span>
                              </div>
                              <SpeedupActionButton
                                onClick={() => onOpenSpeedup('train', row.key)}
                                title={`${troopLabel} (${t('drawer.speedup')})`}
                                label={t('drawer.speedup')}
                              />
                            </>
                          ) : (
                            <div className="text-[11px] font-semibold text-stone-400">
                              {(slot?.buildingLevel || 0) === 0 &&
                              (queues?.bonfireLevel ?? 0) < row.reqBonfire
                                ? `🔒 ${t('unlock.sfShort', { lv: row.reqBonfire }, `Ab SF St. ${row.reqBonfire}`)}`
                                : t('drawer.empty')}
                            </div>
                          )}
                        </div>
                        <ActionJumpButton
                          onClick={() => onOpenBarracks(row.key)}
                          title={
                            (slot?.buildingLevel || 0) === 0 &&
                            (queues?.bonfireLevel ?? 0) < row.reqBonfire
                              ? `${troopLabel} (${t('unlock.sfHint', { lv: row.reqBonfire }, `Freischaltung ab SF Stufe ${row.reqBonfire}`)})`
                              : troopLabel
                          }
                          showDot={isBuiltAndIdle}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Sektion: Technologieforschung */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 px-1 text-[11px] font-extrabold tracking-wide text-amber-200/95">
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                    </svg>
                    <span>{t('drawer.research')}</span>
                  </div>

                  <div className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-[#231b16]/90 px-2.5 py-2 shadow-inner">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-400/45 bg-gradient-to-b from-amber-600/35 to-stone-950 text-amber-300">
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M6 18h8" />
                        <path d="M3 22h18" />
                        <path d="M14 22a7 7 0 1 0 0-14h-1" />
                        <path d="M9 14h2" />
                        <path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z" />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1 text-center">
                      <div className="text-[11.5px] font-extrabold text-stone-100">
                        {activeResearch ? activeResearch.techName : t('drawer.researchTent')}
                      </div>
                      {activeResearch ? (
                        <>
                          <div className="relative mt-1 h-4 w-full overflow-hidden rounded-full border border-emerald-500/40 bg-stone-950/90">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-lime-400 transition-all duration-500"
                              style={{
                                width: `${calcProgressPct(
                                  activeResearch.startedAt,
                                  activeResearch.endsAt,
                                  nowMs
                                ).toFixed(1)}%`,
                              }}
                            />
                            <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                              {formatCountdown(activeResearch.endsAt - nowMs)}
                            </span>
                          </div>
                          <SpeedupActionButton
                            onClick={() => onOpenSpeedup('research', activeResearch.techId)}
                            title={`${activeResearch.techName} (${t('drawer.speedup')})`}
                            label={t('drawer.speedup')}
                          />
                        </>
                      ) : (
                        <div className="text-[11px] font-semibold text-stone-400">
                          {(queues?.workshopLevel || 0) === 0 && (queues?.bonfireLevel ?? 0) < 2
                            ? `🔒 ${t('unlock.sfShort', { lv: 2 }, 'Ab SF St. 2')}`
                            : t('drawer.empty')}
                        </div>
                      )}
                    </div>
                    <ActionJumpButton
                      onClick={onOpenResearch}
                      title={
                        (queues?.workshopLevel || 0) === 0 && (queues?.bonfireLevel ?? 0) < 2
                          ? `${t('drawer.researchTent')} (${t('unlock.sfHint', { lv: 2 }, 'Freischaltung ab SF Stufe 2')})`
                          : t('drawer.researchTent')
                      }
                      showDot={Boolean((queues?.workshopLevel || 0) > 0 && !activeResearch)}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: WILDNIS (Marschschlange 1 bis 6 / Max.-Marschanzahl) */}
            {activeTab === 'wilderness' && (
              <div className="max-h-[58vh] overflow-y-auto pr-0.5 space-y-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-amber-200/95">
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="text-amber-300"
                    >
                      <path d="M5 3v18h2v-7h12l-2.5-4.5L19 5H7V3H5z" />
                    </svg>
                    <span>{t('drawer.marchQueue')}</span>
                  </div>
                  <span className="font-mono text-[10.5px] font-bold text-amber-300/90">
                    {t('drawer.activeCount', { cur: marches.length, max: maxMarches })}
                  </span>
                </div>

                {nextMarchUnlock !== null && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-950/40 px-2.5 py-1.5 text-[10.5px] font-semibold text-amber-200/95 flex items-center justify-between gap-1 shadow-inner">
                    <span>{t('drawer.nextMarchQueue')}</span>
                    <span className="font-bold text-amber-300">{t('drawer.nextMarchFromFire', { lvl: nextMarchUnlock })}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  {[1, 2, 3, 4, 5, 6].map((slotNum) => {
                    const march = marches[slotNum - 1] || null;
                    const isUnlocked = slotNum <= maxMarches;
                    const slotLabel = t('drawer.marchSlot', { num: slotNum });
                    return (
                      <div
                        key={slotNum}
                        onClick={() => {
                          if (march) {
                            onOpenWorldMap(march.tileX, march.tileY);
                          } else if (isUnlocked) {
                            onOpenWorldMap();
                          }
                        }}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 shadow-inner transition ${
                          march
                            ? 'cursor-pointer border-amber-400/45 bg-[#291e17]/95 hover:border-amber-300'
                            : isUnlocked
                            ? 'cursor-pointer border-amber-500/20 bg-[#231b16]/90 hover:border-amber-500/40'
                            : 'border-stone-800/70 bg-[#181310]/75 opacity-80'
                        }`}
                      >
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                            march
                              ? 'border-amber-400/60 bg-gradient-to-b from-amber-500/40 to-amber-950 text-amber-200'
                              : 'border-amber-500/35 bg-gradient-to-b from-amber-700/25 to-stone-950 text-amber-300/90'
                          }`}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                          >
                            <path d="M5 3v18h2v-7h12l-2.5-4.5L19 5H7V3H5z" />
                          </svg>
                        </div>

                        <div className="min-w-0 flex-1 text-center">
                          <div className="text-[11.5px] font-extrabold text-stone-100">
                            {march
                              ? `${slotLabel} · ${tm(march.targetName)}`
                              : slotLabel}
                          </div>
                          {march?.standing ? (
                            <div className="text-[11px] font-semibold text-amber-300/90">{tm(march.standing)}</div>
                          ) : march ? (
                            <div className="relative mt-1 h-4 w-full overflow-hidden rounded-full border border-amber-500/45 bg-stone-950/90">
                              <div
                                className="h-full bg-gradient-to-r from-amber-600 via-orange-500 to-amber-400 transition-all duration-500"
                                style={{
                                  width: `${calcProgressPct(
                                    march.startedAt,
                                    march.phaseEndsAt,
                                    nowMs
                                  ).toFixed(1)}%`,
                                }}
                              />
                              <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                                {formatCountdown(march.phaseEndsAt - nowMs)}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[11px] font-semibold text-stone-400">
                              {t('drawer.empty')}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: TÄGLICH (Kompakte Übersicht über tägliche Aufgaben/Fortschritte) */}
            {activeTab === 'daily' && (
              <div className="max-h-[58vh] overflow-y-auto pr-0.5 space-y-1.5">
                <div className="flex items-center justify-between px-1 mb-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-amber-200/95">
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M9 11l3 3L22 4" />
                      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                    </svg>
                    <span>{t('drawer.dailyTitle')}</span>
                  </div>
                </div>

                {dailyTasks.map((task) => {
                  const pct = Math.min(
                    100,
                    Math.max(0, (task.current / Math.max(1, task.target)) * 100)
                  );
                  return (
                    <div
                      key={task.id}
                      className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-[#231b16]/90 px-2.5 py-2 shadow-inner"
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                          task.completed
                            ? 'border-emerald-400/50 bg-emerald-950/70 text-emerald-300'
                            : 'border-amber-400/45 bg-gradient-to-b from-amber-600/35 to-stone-950 text-amber-300'
                        }`}
                      >
                        {task.completed ? (
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        ) : (
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 7v5l3 3" />
                          </svg>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11.5px] font-extrabold text-stone-100">
                            {task.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300">
                            {task.current}/{task.target}
                          </span>
                        </div>
                        <div className="text-[10px] text-stone-400">
                          {task.subtitle}
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full border border-stone-700/80 bg-stone-950">
                          <div
                            className={`h-full transition-all duration-300 ${
                              task.completed
                                ? 'bg-gradient-to-r from-emerald-500 to-lime-400'
                                : 'bg-gradient-to-r from-amber-600 to-orange-400'
                            }`}
                            style={{ width: `${pct.toFixed(0)}%` }}
                          />
                        </div>
                      </div>

                      <ActionJumpButton
                        onClick={() => handleDailyTaskAction(task)}
                        title={task.title}
                        showDot={Boolean(task.readyToClaim)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Rechter Einklapp-Pfeil direkt am rechten Rand des Drawers (wie in den Referenz-Screenshots) */}
          <button
            type="button"
            onClick={() => setExpanded(false)}
            title="Seiten-Drawer einklappen"
            aria-label="Seiten-Drawer einklappen"
            className="flex h-14 w-6 items-center justify-center rounded-r-xl border border-l-0 border-amber-500/50 bg-gradient-to-b from-[#261c16]/95 via-[#1a130f]/95 to-[#120d0a]/95 text-amber-200 shadow-[4px_4px_14px_rgba(0,0,0,0.75)] hover:border-amber-400 hover:text-white active:scale-95 transition"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M15 5v14l-8-7 8-7z" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
};
