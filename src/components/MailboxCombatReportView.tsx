import React, { useState } from 'react';
import {
  formatFullMailDateTime,
  RESOURCE_MAIL_LABELS,
  type CombatReportDetail,
  type MailEntry,
} from '../shared/mailboxStore';
import type { ResourceKey } from '../shared/apiTypes';
import { getHeroDisplayMeta, getTroopDisplayMeta, useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { FightCompanions } from './FightCompanions';

export interface MailboxCombatReportViewProps {
  mail: MailEntry;
  detail: CombatReportDetail;
  onJumpToCoordinates?: (x: number, y: number) => void;
}

export const MailboxCombatReportView: React.FC<MailboxCombatReportViewProps> = ({
  mail,
  detail,
  onJumpToCoordinates,
}) => {
  const { t } = useI18n();
  const [showBattleDetails, setShowBattleDetails] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const atk = detail.attacker;
  const def = detail.defender;
  const isVictory = detail.victory;

  const atkDisplayName = atk.allianceTag ? `[${atk.allianceTag}]${atk.name}` : atk.name;
  const defDisplayName = def.allianceTag ? `[${def.allianceTag}]${def.name}` : def.name;

  const clubmanMeta = getTroopDisplayMeta('clubman', { name: 'Keulenschwinger', role: 'Nahkampf' });
  const dinoriderMeta = getTroopDisplayMeta('dinorider', { name: 'Dinoreiter', role: 'Tank / Reiter' });
  const slingerMeta = getTroopDisplayMeta('slinger', { name: 'Steinschleuderer', role: 'Fernkampf' });

  const troopComparisons = [
    {
      key: 'clubman',
      label: clubmanMeta.name,
      sub: clubmanMeta.role,
      icon: '🛡️',
      atkCount: atk.troops.clubman,
      defCount: def.troops.clubman,
    },
    {
      key: 'dinorider',
      label: dinoriderMeta.name,
      sub: dinoriderMeta.role,
      icon: '🦖',
      atkCount: atk.troops.dinorider,
      defCount: def.troops.dinorider,
    },
    {
      key: 'slinger',
      label: slingerMeta.name,
      sub: slingerMeta.role,
      icon: '🏹',
      atkCount: atk.troops.slinger,
      defCount: def.troops.slinger,
    },
  ];

  const lootEntries = (['meat', 'wood', 'stone', 'fur'] as ResourceKey[])
    .map((rk) => ({
      key: rk,
      label: tm(RESOURCE_MAIL_LABELS[rk]),
      amount: Math.max(0, Math.floor(Number(detail.lootResources?.[rk] || 0))),
    }))
    .filter((item) => item.amount > 0);

  const handleCopyMailId = () => {
    try {
      void navigator.clipboard?.writeText(mail.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex flex-col gap-3.5 pb-4">
      {/* Kopf-Banner mit Koordinaten, Zeitstempel & Kampfergebnis */}
      <div className="relative overflow-hidden rounded-xl border border-amber-500/40 bg-gradient-to-br from-[#3f2014] via-[#26160f] to-[#130d0a] px-4 py-4 shadow-inner">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage: isVictory
              ? 'radial-gradient(circle at 50% 35%, rgba(245, 158, 11, 0.5), transparent 60%)'
              : 'radial-gradient(circle at 50% 35%, rgba(239, 68, 68, 0.45), transparent 60%)',
          }}
        />
        <div className="relative flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              onJumpToCoordinates?.(detail.coordinates.x, detail.coordinates.y)
            }
            className="mono inline-flex items-center gap-1 text-xs font-extrabold text-amber-100 underline decoration-amber-300/80 underline-offset-2 hover:text-amber-300"
          >
            <span>
              X:{detail.coordinates.x} Y:{detail.coordinates.y}
            </span>
          </button>
          <span className="mono text-xs font-bold text-amber-100/90">
            {formatFullMailDateTime(mail.createdAt)}
          </span>
        </div>

        <div className="relative mt-2 flex items-center justify-center">
          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-1.5 text-sm font-black tracking-wider shadow-lg ${
              isVictory
                ? 'border-amber-300/80 bg-gradient-to-b from-amber-500 to-amber-700 text-stone-950'
                : 'border-red-400/70 bg-gradient-to-b from-red-700 to-red-950 text-red-50'
            }`}
          >
            <span>{isVictory ? `🏆 ${t('report.combatVictory', undefined, 'SIEG!')}` : `⚔️ ${t('report.combatDefeat', undefined, 'BESIEGT!')}`}</span>
          </div>
        </div>
      </div>

      {/* Block 1: Schlachtübersicht (Angreifer links vs. Verteidiger rechts) */}
      <div className="overflow-hidden rounded-xl border border-stone-700/80 bg-[#1a130e]">
        <div className="border-b border-stone-800 bg-gradient-to-r from-[#2c1f16] via-[#241912] to-[#2c1f16] px-4 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-amber-100">
          {t('report.battleGround', undefined, 'Schlachtübersicht')}
        </div>

        {/* Zweigeteilter Kopf: Angreifer (Glutrot) vs. Verteidiger (Basaltblau) */}
        <div
          className="relative grid grid-cols-2 gap-2 border-b border-stone-800 p-3.5"
          style={{
            background:
              'linear-gradient(108deg, rgba(153, 27, 27, 0.36) 0%, rgba(120, 53, 15, 0.25) 49%, rgba(30, 58, 138, 0.34) 51%, rgba(15, 23, 42, 0.35) 100%)',
          }}
        >
          {/* Angreifer (Links) */}
          <div className="flex flex-col items-center text-center">
            <div className="relative flex h-14 w-14 items-center justify-center rounded-xl border-2 border-red-400/80 bg-gradient-to-b from-[#3f1d16] to-[#1a0d0a] text-base font-black text-amber-100 shadow-md">
              {atk.name.slice(0, 2).toUpperCase()}
              <span
                className="absolute -left-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-amber-300/70 bg-red-700 text-xs shadow"
                title={tm('Angreifer')}
              >
                ⚔️
              </span>
            </div>
            <div className="mt-1.5 max-w-[140px] truncate text-xs font-extrabold text-amber-50">
              {atkDisplayName}
            </div>
            <button
              type="button"
              onClick={() => onJumpToCoordinates?.(atk.coordinates.x, atk.coordinates.y)}
              className="mono mt-0.5 text-[11px] font-bold text-amber-300 underline decoration-amber-400/60 underline-offset-2 hover:text-amber-200"
            >
              X:{atk.coordinates.x} Y:{atk.coordinates.y}
            </button>
            <div className="mono mt-1.5 inline-flex items-center gap-1 rounded-md border border-red-500/35 bg-red-950/60 px-2 py-0.5 text-xs font-extrabold text-red-300 tabular-nums">
              <span aria-hidden="true">✊</span>
              <span>-{atk.powerLost.toLocaleString('de-DE')}</span>
            </div>
          </div>

          {/* Mittiges Ergebnis-Abzeichen */}
          <div className="pointer-events-none absolute left-1/2 top-7 -translate-x-1/2">
            <span
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-black uppercase tracking-wider shadow-md ${
                isVictory
                  ? 'border-amber-300/80 bg-amber-600/90 text-stone-950'
                  : 'border-sky-300/70 bg-slate-800/95 text-sky-100'
              }`}
            >
              {isVictory ? t('report.combatVictory', undefined, 'SIEG!') : t('report.combatDefeat', undefined, 'BESIEGT!')}
            </span>
          </div>

          {/* Verteidiger (Rechts) */}
          <div className="flex flex-col items-center text-center">
            <div className="relative flex h-14 w-14 items-center justify-center rounded-xl border-2 border-sky-400/80 bg-gradient-to-b from-[#17283b] to-[#0d1520] text-base font-black text-sky-100 shadow-md">
              {def.name.slice(0, 2).toUpperCase()}
              <span
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-sky-300/70 bg-sky-800 text-xs shadow"
                title={t('report.roleDefender', undefined, 'Verteidiger')}
              >
                🛡️
              </span>
            </div>
            <div className="mt-1.5 max-w-[140px] truncate text-xs font-extrabold text-amber-50">
              {defDisplayName}
            </div>
            <button
              type="button"
              onClick={() => onJumpToCoordinates?.(def.coordinates.x, def.coordinates.y)}
              className="mono mt-0.5 text-[11px] font-bold text-sky-300 underline decoration-sky-400/60 underline-offset-2 hover:text-sky-200"
            >
              X:{def.coordinates.x} Y:{def.coordinates.y}
            </button>
            <div className="mono mt-1.5 inline-flex items-center gap-1 rounded-md border border-red-500/35 bg-red-950/60 px-2 py-0.5 text-xs font-extrabold text-red-300 tabular-nums">
              <span aria-hidden="true">✊</span>
              <span>-{def.powerLost.toLocaleString('de-DE')}</span>
            </div>
          </div>
        </div>

        {/* Truppenbilanz: Schwadron, Verluste, Verletzt, Überlebende („Leicht verletzt“ gibt es nur in alten Berichten) */}
        <div className="divide-y divide-stone-800/80 text-xs">
          {[
            {
              label: t('report.sentCount', undefined, 'Schwadron'),
              left: atk.squadTotal,
              right: def.squadTotal,
              tone: 'text-amber-100',
            },
            {
              label: t('report.fallenCount', undefined, 'Verluste'),
              left: atk.fallen,
              right: def.fallen,
              tone: 'text-red-400',
            },
            {
              label: t('report.woundedCount', undefined, 'Verletzt'),
              left: atk.injured,
              right: def.injured,
              tone: 'text-amber-400',
            },
            ...(atk.lightlyInjured + def.lightlyInjured > 0
              ? [{ label: tm('Leicht verletzt'), left: atk.lightlyInjured, right: def.lightlyInjured, tone: 'text-stone-300' }]
              : []),
            {
              label: t('report.survivedCount', undefined, 'Überlebende'),
              left: atk.survivors,
              right: def.survivors,
              tone: 'text-emerald-300',
            },
          ].map((row, idx) => (
            <div
              key={row.label}
              className={`grid grid-cols-3 items-center px-4 py-2.5 ${
                idx % 2 === 0 ? 'bg-[#15100c]' : 'bg-[#1b140f]'
              }`}
            >
              <span className={`mono font-extrabold tabular-nums ${row.tone}`}>
                {row.left.toLocaleString('de-DE')}
              </span>
              <span className="text-center font-bold text-stone-400 underline decoration-stone-700 underline-offset-2">
                {row.label}
              </span>
              <span className={`mono text-right font-extrabold tabular-nums ${row.tone}`}>
                {row.right.toLocaleString('de-DE')}
              </span>
            </div>
          ))}
        </div>

        {/* Regel-Hinweis & Beute */}
        <div className="border-t border-stone-800 bg-[#130e0b] px-4 py-3 text-xs">
          <div className="text-stone-300">{detail.ruleSummary}</div>
          {lootEntries.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="font-bold text-amber-300">{t('report.plunderedLoot', undefined, 'Beute')}:</span>
              {lootEntries.map((r) => (
                <span
                  key={r.key}
                  className="mono inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-950/50 px-2 py-0.5 text-[11px] font-bold text-amber-200"
                >
                  +{r.amount.toLocaleString('de-DE')} {r.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Block 2: Heldenvergleich (Angreifer vs. Verteidiger) */}
      <div className="overflow-hidden rounded-xl border border-stone-700/80 bg-[#1a130e]">
        <div className="border-b border-stone-800 bg-gradient-to-r from-[#2c1f16] via-[#241912] to-[#2c1f16] px-4 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-amber-100">
          {t('report.heroPower', undefined, 'Heldenvergleich')}
        </div>

        <div className="grid grid-cols-2 divide-x divide-stone-800 p-3">
          {/* Angreifer-Helden */}
          <div className="space-y-2 pr-2.5">
            <div className="text-[11px] font-bold text-red-300">
              {t('report.roleAttacker', undefined, 'Angreifer')} ({atk.heroes.length})
            </div>
            {atk.heroes.length === 0 ? (
              <div className="text-xs text-stone-500">—</div>
            ) : (
              atk.heroes.map((h) => {
                const hMeta = getHeroDisplayMeta(h.id, { name: h.name, role: h.role });
                return (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-[#130e0b] px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-100">{hMeta.name}</div>
                      <div className="text-[10px] text-stone-400">{hMeta.role}</div>
                    </div>
                    <span className="mono shrink-0 rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                      Lv. {h.level}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* Verteidiger-Helden */}
          <div className="space-y-2 pl-2.5">
            <div className="text-right text-[11px] font-bold text-sky-300">
              {t('report.roleDefender', undefined, 'Verteidiger')} ({def.heroes.length})
            </div>
            {def.heroes.length === 0 ? (
              <div className="text-right text-xs text-stone-500">—</div>
            ) : (
              def.heroes.map((h) => {
                const hMeta = getHeroDisplayMeta(h.id, { name: h.name, role: h.role });
                return (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-sky-500/25 bg-[#130e0b] px-2.5 py-2"
                  >
                    <span className="mono shrink-0 rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-300">
                      Lv. {h.level}
                    </span>
                    <div className="min-w-0 text-right">
                      <div className="text-xs font-bold text-amber-100">{hMeta.name}</div>
                      <div className="text-[10px] text-stone-400">{hMeta.role}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <FightCompanions
        list={(['attacker', 'defender'] as const).flatMap((side) => {
          const { companion, name } = detail[side];
          return companion ? [{ ...companion, side, name }] : [];
        })}
      />

      {/* Block 3: Truppenkraft Vergleich (Balken + Einheitenkarten) */}
      <div className="overflow-hidden rounded-xl border border-stone-700/80 bg-[#1a130e]">
        <div className="border-b border-stone-800 bg-gradient-to-r from-[#2c1f16] via-[#241912] to-[#2c1f16] px-4 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-amber-100">
          {t('report.troopPower', undefined, 'Truppenkraft Vergleich')}
        </div>

        <div className="space-y-3 p-3.5">
          {/* 3 Vergleichsbalken */}
          {troopComparisons.map((tc) => {
            const total = tc.atkCount + tc.defCount;
            const atkPct = total > 0 ? Math.max(8, Math.min(92, Math.round((tc.atkCount / total) * 100))) : 50;
            return (
              <div key={tc.key} className="flex items-center gap-2.5">
                <div className="flex w-32 shrink-0 items-center gap-1.5 text-xs">
                  <span>{tc.icon}</span>
                  <div className="min-w-0">
                    <div className="font-bold text-stone-200">{tc.label}</div>
                    <div className="text-[10px] text-stone-400">{tc.sub}</div>
                  </div>
                </div>

                <div className="relative flex h-4 flex-1 overflow-hidden rounded-full border border-stone-700 bg-sky-500">
                  <div
                    className="h-full bg-red-600/85 transition-all"
                    style={{ width: `${atkPct}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-white shadow"
                    style={{ left: `${atkPct}%` }}
                  />
                </div>
              </div>
            );
          })}

          {/* Einheiten-Karten links (Angreifer) vs. rechts (Verteidiger) */}
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-stone-800/80 pt-3">
            <div className="grid grid-cols-3 gap-1.5">
              {troopComparisons.map((tc) => (
                <div
                  key={`atk-${tc.key}`}
                  className="flex flex-col items-center rounded-lg border border-amber-500/30 bg-[#140f0c] p-1.5 text-center"
                >
                  <div className="relative flex h-10 w-10 items-center justify-center rounded-md border border-amber-400/50 bg-[#231811] text-base">
                    <span>{tc.icon}</span>
                    <span className="mono absolute -right-1 -top-1 rounded-full bg-purple-700 px-1 text-[9px] font-black text-white">
                      {atk.troops.tier}
                    </span>
                  </div>
                  <span className="mono mt-1 text-[10px] font-bold text-stone-300">
                    T{atk.troops.tier}
                  </span>
                  <span className="mono text-[11px] font-extrabold text-amber-200 tabular-nums">
                    {tc.atkCount.toLocaleString('de-DE')}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {troopComparisons.map((tc) => (
                <div
                  key={`def-${tc.key}`}
                  className="flex flex-col items-center rounded-lg border border-sky-500/30 bg-[#140f0c] p-1.5 text-center"
                >
                  <div className="relative flex h-10 w-10 items-center justify-center rounded-md border border-sky-400/50 bg-[#14202e] text-base">
                    <span>{tc.icon}</span>
                    <span className="mono absolute -right-1 -top-1 rounded-full bg-red-700 px-1 text-[9px] font-black text-white">
                      {def.troops.tier}
                    </span>
                  </div>
                  <span className="mono mt-1 text-[10px] font-bold text-stone-300">
                    T{def.troops.tier}
                  </span>
                  <span className="mono text-[11px] font-extrabold text-sky-200 tabular-nums">
                    {tc.defCount.toLocaleString('de-DE')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Block 4: Stat-Boni Vergleich (nur alte Berichte, der Server schreibt keine) */}
      {atk.statBonuses.length > 0 && (
      <div className="overflow-hidden rounded-xl border border-stone-700/80 bg-[#1a130e]">
        <div className="border-b border-stone-800 bg-gradient-to-r from-[#2c1f16] via-[#241912] to-[#2c1f16] px-4 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-amber-100">
          {tm('Stat-Boni')}
        </div>

        <div className="divide-y divide-stone-800/75 text-xs">
          {atk.statBonuses.map((row, idx) => {
            const defVal = def.statBonuses[idx]?.valuePct ?? row.valuePct;
            const atkHigher = row.valuePct >= defVal;
            return (
              <div
                key={row.label}
                className={`grid grid-cols-3 items-center gap-2 px-3.5 py-2 ${
                  idx % 2 === 0 ? 'bg-[#15100c]' : 'bg-[#1b140f]'
                }`}
              >
                <span
                  className={`mono font-extrabold tabular-nums ${
                    atkHigher ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  +{row.valuePct.toFixed(1).replace('.', ',')}%
                </span>
                <span className="text-center text-[11px] font-semibold text-stone-300">
                  {row.label}
                </span>
                <span
                  className={`mono text-right font-extrabold tabular-nums ${
                    !atkHigher ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  +{defVal.toFixed(1).replace('.', ',')}%
                </span>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* Untere Buttons: Schlachtdetails & Weltkarten-Sprung */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <button
          type="button"
          onClick={() => setShowBattleDetails((prev) => !prev)}
          className="rounded-xl border border-amber-400/50 bg-gradient-to-b from-[#332218] to-[#1d140e] px-4 py-2.5 text-xs font-extrabold text-amber-100 shadow transition-colors hover:border-amber-400 hover:text-white"
        >
          {showBattleDetails ? tm('Schlachtdetails ausblenden') : tm('Schlachtdetails')}
        </button>
        <button
          type="button"
          onClick={() =>
            onJumpToCoordinates?.(detail.coordinates.x, detail.coordinates.y)
          }
          className="rounded-xl border border-amber-400/60 bg-gradient-to-b from-amber-500 to-amber-700 px-4 py-2.5 text-xs font-extrabold text-stone-950 shadow transition-transform hover:brightness-110 active:scale-[0.99]"
        >
          {tm('Zum Kampfort')} (X:{detail.coordinates.x} Y:{detail.coordinates.y})
        </button>
      </div>

      {showBattleDetails && (
        <div className="rounded-xl border border-amber-500/30 bg-[#15100c] p-3.5 text-xs">
          <div className="mb-2 font-extrabold text-amber-200">
            Rundenprotokoll &amp; Verlustregeln
          </div>
          <ul className="space-y-1.5 text-stone-300">
            {detail.roundLogs.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mono font-bold text-amber-400">{i + 1}.</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Mail-ID Zeile */}
      <div className="flex items-center justify-center gap-2 pt-1 text-xs text-stone-500">
        <span className="mono">{`Mail-ID: ${mail.id}`}</span>
        <button
          type="button"
          onClick={handleCopyMailId}
          className="rounded border border-stone-700 bg-[#1d1510] px-1.5 py-0.5 text-[11px] font-semibold text-stone-300 hover:border-amber-400/50 hover:text-amber-200"
        >
          {copiedId ? tm('Kopiert!') : '📋'}
        </button>
      </div>
    </div>
  );
};
