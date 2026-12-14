import React from 'react';
import type { PlayerPowerStatsSnapshot } from '../game/gameRuntime';
import { useI18n } from '../shared/i18n';

interface PlayerPowerStatsModalProps {
  open: boolean;
  stats: PlayerPowerStatsSnapshot | null;
  playerName?: string;
  onClose: () => void;
}

export const PlayerPowerStatsModal: React.FC<PlayerPowerStatsModalProps> = ({
  open,
  stats,
  playerName,
  onClose,
}) => {
  const { t } = useI18n();
  if (!open || !stats) return null;

  const {
    powerBreakdown,
    combatStats,
    percentagesAndLimits,
    troopsAndHealing,
  } = stats;

  const totalPower = Math.max(1, powerBreakdown.total);
  const powerSources = [
    {
      key: 'heroes',
      label: t('power.heroes'),
      value: powerBreakdown.heroes,
      barColor: 'from-amber-500 to-orange-500',
    },
    {
      key: 'heroGear',
      label: t('power.heroGear'),
      value: powerBreakdown.heroGear,
      barColor: 'from-purple-500 to-fuchsia-500',
    },
    {
      key: 'buildings',
      label: t('power.buildings'),
      value: powerBreakdown.buildings,
      barColor: 'from-emerald-500 to-teal-500',
    },
    {
      key: 'troops',
      label: t('power.troops'),
      value: powerBreakdown.troops,
      barColor: 'from-rose-500 to-orange-600',
    },
    {
      key: 'research',
      label: t('power.research'),
      value: powerBreakdown.research,
      barColor: 'from-sky-500 to-cyan-400',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[1350] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3"
      onClick={onClose}
    >
      <div
        className="ui-window w-full max-w-lg rounded-2xl border border-amber-500/35 bg-gradient-to-b from-[#1c1613] via-[#14100e] to-[#0d0a09] text-stone-100 shadow-[0_24px_70px_rgba(0,0,0,0.88)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-500/20 bg-gradient-to-r from-amber-950/60 via-stone-900/85 to-stone-950 px-4 py-3.5">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400/90">
              {playerName ? `${playerName.toUpperCase()} · ${t('power.kicker')}` : t('power.kicker')}
            </div>
            <h3 className="text-base font-extrabold tracking-tight text-amber-100">
              {t('power.title')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ui-close flex h-8 w-8 items-center justify-center rounded-lg border border-stone-700/80 bg-stone-900/80 text-stone-300 hover:border-amber-500/50 hover:text-white transition"
            aria-label={t('common.close')}
          >
            ✕
          </button>
        </div>

        <div className="max-h-[82vh] overflow-y-auto p-4 space-y-4">
          {/* Gesamte Kampfkraft Banner */}
          <div className="rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-950/50 via-orange-950/35 to-stone-950 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
                ⚔
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
                  {t('power.totalTitle')}
                </div>
                <div className="text-xs text-stone-400">
                  {t('power.totalSub')}
                </div>
              </div>
            </div>
            <div className="font-mono text-xl font-black text-amber-300">
              {powerBreakdown.total.toLocaleString('de-DE')}
            </div>
          </div>

          {/* 1. Kraftquellen */}
          <div className="rounded-xl border border-stone-800 bg-stone-900/60 p-3.5 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
              {t('power.sources')}
            </div>
            <div className="space-y-2">
              {powerSources.map((src) => {
                const pct = Math.min(100, Math.round((src.value / totalPower) * 100));
                return (
                  <div key={src.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-stone-200">{src.label}</span>
                      <span className="font-mono font-bold text-amber-200">
                        {src.value.toLocaleString('de-DE')}{' '}
                        <span className="text-[11px] font-normal text-stone-400">
                          ({pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-stone-950 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${src.barColor}`}
                        style={{ width: `${Math.max(3, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Kampf- & Späh-Statistiken */}
          <div className="rounded-xl border border-stone-800 bg-stone-900/60 p-3.5 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
              {t('power.combatStats')}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.battlesWon')}</span>
                <span className="font-mono text-sm font-bold text-emerald-400">
                  {combatStats.battlesWon.toLocaleString('de-DE')}
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.battlesLost')}</span>
                <span className="font-mono text-sm font-bold text-rose-400">
                  {combatStats.battlesLost.toLocaleString('de-DE')}
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.scoutAttempts')}</span>
                <span className="font-mono text-sm font-bold text-amber-300">
                  {combatStats.scoutAttempts.toLocaleString('de-DE')}
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.scoutsSucceeded')}</span>
                <span className="font-mono text-sm font-bold text-sky-300">
                  {combatStats.scoutsSucceeded.toLocaleString('de-DE')}
                </span>
              </div>
            </div>
          </div>

          {/* 3. Aktuelle Spieler-% & Limits */}
          <div className="rounded-xl border border-stone-800 bg-stone-900/60 p-3.5 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
              {t('power.playerLimits')}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.troopHealth')}</span>
                <span className="font-mono text-xs font-bold text-emerald-300">
                  {percentagesAndLimits.troopHealthPct.toFixed(1).replace('.', ',')}%
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.critChance')}</span>
                <span className="font-mono text-xs font-bold text-amber-300">
                  {percentagesAndLimits.critChancePct.toFixed(1).replace('.', ',')}%
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.lethality')}</span>
                <span className="font-mono text-xs font-bold text-orange-300">
                  {percentagesAndLimits.lethalityPct.toFixed(1).replace('.', ',')}%
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.defense')}</span>
                <span className="font-mono text-xs font-bold text-sky-300">
                  {percentagesAndLimits.defensePct.toFixed(1).replace('.', ',')}%
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.blockChance')}</span>
                <span className="font-mono text-xs font-bold text-teal-300">
                  {percentagesAndLimits.blockChancePct.toFixed(1).replace('.', ',')}%
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.maxRallySize')}</span>
                <span className="font-mono text-xs font-bold text-amber-200">
                  {percentagesAndLimits.maxRallySize.toLocaleString('de-DE')}
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.maxMarchSize')}</span>
                <span className="font-mono text-xs font-bold text-amber-200">
                  {percentagesAndLimits.maxMarchSize.toLocaleString('de-DE')}
                </span>
              </div>
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.maxMarchCount')}</span>
                <span className="font-mono text-xs font-bold text-amber-200">
                  {percentagesAndLimits.maxMarchCount}
                </span>
              </div>
              <div className="col-span-2 rounded-lg border border-stone-800/90 bg-stone-950/75 px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-stone-300">{t('power.stat.maxBuildQueues')}</span>
                <span className="font-mono text-xs font-bold text-amber-200">
                  {percentagesAndLimits.maxBuildQueues}
                </span>
              </div>
            </div>
          </div>

          {/* 4. Truppen & Heilung */}
          <div className="rounded-xl border border-stone-800 bg-stone-900/60 p-3.5 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
              {t('power.troopsHealing')}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 p-2.5">
                <div className="text-[11px] text-stone-400">{t('power.stat.totalTroops')}</div>
                <div className="font-mono text-base font-extrabold text-amber-200 mt-0.5">
                  {troopsAndHealing.totalTroops.toLocaleString('de-DE')}
                </div>
                <div className="text-[10px] text-stone-400 mt-1">
                  {troopsAndHealing.troopsByType.slinger} {t('power.stat.slingerAbbr')} ·{' '}
                  {troopsAndHealing.troopsByType.clubman} {t('power.stat.clubmanAbbr')} ·{' '}
                  {troopsAndHealing.troopsByType.dinorider} {t('power.stat.riderAbbr')}
                </div>
              </div>

              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 p-2.5">
                <div className="text-[11px] text-stone-400">{t('power.stat.totalLosses')}</div>
                <div className="font-mono text-base font-extrabold text-rose-400 mt-0.5">
                  {troopsAndHealing.totalLosses.toLocaleString('de-DE')}
                </div>
                <div className="text-[10px] text-stone-400 mt-1">
                  {troopsAndHealing.fallenTroops} {t('power.stat.fallen')} ·{' '}
                  {troopsAndHealing.injuredTroops} {t('power.stat.injured')}
                </div>
              </div>

              <div className="rounded-lg border border-stone-800/90 bg-stone-950/75 p-2.5">
                <div className="text-[11px] text-stone-400">{t('power.stat.healingSpeed')}</div>
                <div className="font-mono text-base font-extrabold text-emerald-400 mt-0.5">
                  {troopsAndHealing.healingSpeedPct}%
                </div>
                <div className="text-[10px] text-stone-400 mt-1">
                  {t('power.stat.infirmaryInfo', {
                    lvl: troopsAndHealing.infirmaryLevel,
                    cap: troopsAndHealing.infirmaryCapacity,
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
