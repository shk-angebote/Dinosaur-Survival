import React, { useState } from 'react';
import {
  formatFullMailDateTime,
  RESOURCE_MAIL_LABELS,
  type MailEntry,
  type ScoutReportDetail,
} from '../shared/mailboxStore';
import type { ResourceKey } from '../shared/apiTypes';
import { getHeroDisplayMeta, getTroopDisplayMeta, useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';

export interface MailboxScoutReportViewProps {
  mail: MailEntry;
  detail: ScoutReportDetail;
  onJumpToCoordinates?: (x: number, y: number) => void;
}

function formatCompactDe(val: number): string {
  const n = Math.max(0, Math.round(Number(val || 0)));
  if (n >= 1_000_000_000) {
    return `${(n / 1_000_000_000).toFixed(1).replace('.', ',')}B`;
  }
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  return n.toLocaleString('de-DE');
}

const ResourceBadgeIcon: React.FC<{ resKey: ResourceKey }> = ({ resKey }) => {
  switch (resKey) {
    case 'meat':
      return (
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-red-500/40 bg-red-950/70 text-xs">
          🥩
        </span>
      );
    case 'wood':
      return (
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-500/40 bg-amber-950/70 text-xs">
          🪵
        </span>
      );
    case 'stone':
      return (
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-stone-500/40 bg-stone-800/80 text-xs">
          🪨
        </span>
      );
    case 'fur':
      return (
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-orange-400/40 bg-orange-950/70 text-xs">
          🦌
        </span>
      );
  }
};

export const MailboxScoutReportView: React.FC<MailboxScoutReportViewProps> = ({
  mail,
  detail,
  onJumpToCoordinates,
}) => {
  const { t } = useI18n();
  const [squadExpanded, setSquadExpanded] = useState(true);
  const displayTarget = detail.allianceTag
    ? `[${detail.allianceTag}] ${detail.targetName}`
    : detail.targetName;

  const clubmanMeta = getTroopDisplayMeta('clubman', { name: 'Keulenschwinger', role: 'Nahkampf' });
  const dinoriderMeta = getTroopDisplayMeta('dinorider', { name: 'Dinoreiter', role: 'Tank / Reiter' });
  const slingerMeta = getTroopDisplayMeta('slinger', { name: 'Steinschleuderer', role: 'Fernkampf' });

  return (
    <div className="flex flex-col gap-3.5 pb-4">
      {/* Oberes Späh-Panorama-Banner mit Zeitstempel */}
      <div className="relative overflow-hidden rounded-xl border border-amber-500/35 bg-gradient-to-br from-[#352015] via-[#1f1611] to-[#120d0a] px-4 py-4 shadow-inner">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 22% 40%, rgba(251, 146, 60, 0.45), transparent 55%), radial-gradient(circle at 80% 65%, rgba(56, 189, 248, 0.25), transparent 50%)',
          }}
        />
        <div className="relative flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-lg border border-sky-400/40 bg-sky-950/60 px-2.5 py-1 text-xs font-bold text-sky-200">
            <span>🔭</span>
            <span>{t('scout.reportTitle', undefined, 'Späh-Aufklärung')} · {t('scout.bonfireLv', { lv: detail.bonfireLevel }, `Signalfeuer St. ${detail.bonfireLevel}`)}</span>
          </div>
          <span className="mono text-xs font-bold text-amber-100/90 drop-shadow">
            {formatFullMailDateTime(mail.createdAt)}
          </span>
        </div>
      </div>

      {/* Ziel-Profilkarte (Avatar, Name, Allianz, Koordinaten X/Y, Macht, Barrikade) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-700/80 bg-[#1d1510] p-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-amber-400/70 bg-gradient-to-b from-[#3b261a] to-[#1a110c] text-xl font-black text-amber-200 shadow-md">
            {detail.targetName.slice(0, 2).toUpperCase()}
            <span className="mono absolute -bottom-1.5 -right-1.5 rounded-md border border-amber-300/60 bg-amber-700 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-amber-50">
              St.{detail.bonfireLevel}
            </span>
          </div>
          <div>
            <div className="text-base font-extrabold text-amber-50">{displayTarget}</div>
            <button
              type="button"
              onClick={() =>
                onJumpToCoordinates?.(detail.coordinates.x, detail.coordinates.y)
              }
              className="mono mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-amber-300 underline decoration-amber-400/70 underline-offset-2 hover:text-amber-200"
            >
              <span>{detail.serverTag || '#1'}</span>
              <span>
                X:{detail.coordinates.x} Y:{detail.coordinates.y}
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-amber-200">
            <span className="text-sky-300" aria-hidden="true">
              ✊
            </span>
            <span className="mono tabular-nums">{formatCompactDe(detail.power)}</span>
          </div>
          <div
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-300"
            title={tm(`Barrikade Stufe ${detail.barricadeLevel}`)}
          >
            <span className="text-amber-400" aria-hidden="true">
              🛡️
            </span>
            {detail.barricadeDurability.max > 0 && (
              <span className="mono tabular-nums">
                {detail.barricadeDurability.current.toLocaleString('de-DE')}/
                {detail.barricadeDurability.max.toLocaleString('de-DE')}
              </span>
            )}
            <span className="text-[11px] text-amber-300/80">({tm(`Barrikade St.${detail.barricadeLevel}`)})</span>
          </div>
        </div>
      </div>

      {/* Block: Plünderbar */}
      <div className="overflow-hidden rounded-xl border border-stone-700/80 bg-[#1a130e]">
        <div className="border-b border-stone-800 bg-gradient-to-r from-[#2c1f16] via-[#241912] to-[#2c1f16] px-4 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-amber-100">
          {t('scout. spottedRes', undefined, 'Plünderbar')}
        </div>
        <div className="grid grid-cols-2 gap-2.5 p-3.5 sm:grid-cols-4">
          {(['meat', 'wood', 'stone', 'fur'] as ResourceKey[]).map((rk) => (
            <div
              key={rk}
              className="flex items-center gap-2 rounded-lg border border-stone-800/90 bg-[#130e0b] px-3 py-2"
            >
              <ResourceBadgeIcon resKey={rk} />
              <div className="min-w-0">
                <div className="text-[11px] text-stone-400">{RESOURCE_MAIL_LABELS[rk]}</div>
                <div className="mono text-xs font-extrabold text-amber-100 tabular-nums">
                  {formatCompactDe(detail.plunderable[rk] || 0)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Block: Schwadron insgesamt */}
      <div className="overflow-hidden rounded-xl border border-stone-700/80 bg-[#1a130e]">
        <div className="flex items-center justify-center gap-2 border-b border-stone-800 bg-gradient-to-r from-[#2c1f16] via-[#241912] to-[#2c1f16] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-amber-100">
          <span>{t('scout.garrisonTroops', undefined, 'Schwadron insgesamt')}: {formatCompactDe(detail.totalTroops)}</span>
          <span
            className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-amber-400/50 bg-amber-950/80 text-[10px] font-bold text-amber-200"
            title={t('scout.defendingForce', undefined, 'Stationierte Verteidigungstruppen & Helden in der Siedlung')}
          >
            !
          </span>
        </div>

        <div className="p-3.5">
          <button
            type="button"
            onClick={() => setSquadExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between gap-3 rounded-lg border border-stone-800 bg-[#140f0c] px-3 py-2.5 text-left transition-colors hover:border-amber-500/40"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-400/50 bg-[#2a1c13] text-xs font-extrabold text-amber-200">
                {detail.targetName.slice(0, 2).toUpperCase()}
              </div>
              <span className="text-sm font-bold text-amber-50">{displayTarget}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="mono text-sm font-extrabold text-amber-200 tabular-nums">
                ♟ {detail.totalTroops.toLocaleString('de-DE')}
              </span>
              <span
                className={`text-xs text-stone-400 transition-transform ${
                  squadExpanded ? 'rotate-90' : ''
                }`}
              >
                ▶
              </span>
            </div>
          </button>

          {squadExpanded && (
            <div className="mt-3 space-y-3">
              {/* Stationierte Helden */}
              {detail.heroes.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-400">
                    {t('nav.heroes', undefined, 'Stationierte Helden')}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {detail.heroes.map((h) => {
                      const hMeta = getHeroDisplayMeta(h.id, { name: h.name, role: h.role });
                      return (
                        <div
                          key={h.id}
                          className="flex items-center justify-between rounded-lg border border-amber-500/25 bg-[#140f0c] px-2.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-bold text-amber-100">{hMeta.name}</div>
                            <div className="text-[11px] text-stone-400">{hMeta.role}</div>
                          </div>
                          <span className="mono shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-bold text-amber-300">
                            Lv. {h.level}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3 Truppentypen-Karten */}
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  {
                    key: 'clubman',
                    label: clubmanMeta.name,
                    role: clubmanMeta.role,
                    icon: '🛡️',
                    count: detail.troops.clubman,
                  },
                  {
                    key: 'dinorider',
                    label: dinoriderMeta.name,
                    role: dinoriderMeta.role,
                    icon: '🦖',
                    count: detail.troops.dinorider,
                  },
                  {
                    key: 'slinger',
                    label: slingerMeta.name,
                    role: slingerMeta.role,
                    icon: '🏹',
                    count: detail.troops.slinger,
                  },
                ].map((unit) => (
                  <div
                    key={unit.key}
                    className="flex flex-col items-center rounded-xl border border-amber-500/30 bg-gradient-to-b from-[#251a13] to-[#130e0b] p-2.5 text-center"
                  >
                    <div className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-amber-400/50 bg-[#18110d] text-xl">
                      <span>{unit.icon}</span>
                      <span className="mono absolute -right-1.5 -top-1.5 rounded-full border border-amber-300/70 bg-red-700 px-1.5 py-0.2 text-[10px] font-black text-white">
                        T{detail.troops.tier}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-amber-100">{unit.label}</div>
                    <div className="text-[10px] text-stone-400">{unit.role}</div>
                    <div className="mono mt-1 text-xs font-extrabold text-amber-300 tabular-nums">
                      {unit.count.toLocaleString('de-DE')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Block: Stat-Boni */}
      {detail.statBonuses.length > 0 && (
      <div className="overflow-hidden rounded-xl border border-stone-700/80 bg-[#1a130e]">
        <div className="border-b border-stone-800 bg-gradient-to-r from-[#2c1f16] via-[#241912] to-[#2c1f16] px-4 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-amber-100">
          {tm('Stat-Boni')}
        </div>
        <div className="divide-y divide-stone-800/70 text-xs">
          {detail.statBonuses.map((row, idx) => (
            <div
              key={`${row.label}-${idx}`}
              className={`flex items-center justify-between px-4 py-2 ${
                idx % 2 === 0 ? 'bg-[#16100c]' : 'bg-[#1b140f]'
              }`}
            >
              <span className="font-semibold text-stone-300">{row.label}</span>
              <span className="mono font-extrabold text-emerald-400 tabular-nums">
                +{row.valuePct.toFixed(1).replace('.', ',')}%
              </span>
            </div>
          ))}
        </div>
      </div>
      )}
    </div>
  );
};
