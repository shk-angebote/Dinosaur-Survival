/** Karten im Rallye-Fenster: ein Boss als Ziel und eine fertige Rallye. */
import React from 'react';
import { specialResult, squadFate } from '../game/rallyView';
import { resourceListText } from '../shared/allianceConfig';
import { useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { rallyMembers } from '../shared/rallyJoin';
import { canPlayerClaimRally, formatRallyCountdown, type RallyDTO, type RallyTargetDTO } from '../shared/rallyEngine';

export function renderTargetIcon(icon: string, isTitan: boolean): React.ReactNode {
  if (['🌋', '🥚', '🦴'].includes(icon)) return <span aria-hidden="true" className="text-xl">{icon}</span>;
  const stroke = isTitan ? '#f97316' : '#fbbf24';
  switch (icon) {
    case 'velociraptor':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 15c4-1 7-4 10-4l4-5 5 1-2 3-3 1 1 4-4 1-2 4" />
          <path d="M10 14l-1 5M14 14l2 5" />
        </svg>
      );
    case 'stegosaurus':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 16c2-4 5-6 9-6s7 2 9 6H3Z" />
          <path d="M6 12 7 8l2 3 2-4 2 3 2-3 2 4" />
          <path d="M6 16v4M11 16v4M16 16v4" />
        </svg>
      );
    case 'ankylosaurus':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 15c1-4 4-6 8-6s6 2 7 6H6Z" />
          <circle cx="3.5" cy="14.5" r="2" />
          <path d="M8 15v4M13 15v4M18 15v4" />
        </svg>
      );
    case 'spinosaurus':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 16c3-1 5-3 7-3 1-5 5-7 7-3l4-1 2 2-3 3-4 1-2 4" />
          <path d="M9 13V8M12 12V6M15 11V8" />
        </svg>
      );
    default:
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 17c4-1 6-5 9-5l3-6h6l1 3-3 1 2 2-4 1-1 4-3 1" />
          <path d="M10 15v5M14 15l2 5" />
        </svg>
      );
  }
}

export const RallyTargetCard: React.FC<{ target: RallyTargetDTO; marchMs: number; onPick: (target: RallyTargetDTO) => void }> = ({ target, marchMs, onPick }) => {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-900/75 p-3 transition hover:border-amber-500/45">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/25 bg-stone-950">
          {renderTargetIcon(target.icon, target.type === 'titan')}
        </div>
        <div className="min-w-0">
          <div className="break-words text-sm font-bold text-stone-100">{target.targetName}</div>
          <div className="font-mono text-[11px] text-stone-400 tabular-nums">
            {t('ali.tree.levelPrefix')} {target.level} · {t('hud.power.short')}{' '}
            {target.power.toLocaleString('de-DE')} · X:{target.x} | Y:{target.y}
          </div>
          <div className="font-mono text-[11px] text-sky-300/90 tabular-nums">
            {t('boss.march')}: {formatRallyCountdown(marchMs)}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-amber-300/90 tabular-nums">
            {t('ali.rally.lootLabel')} {resourceListText(target.rewardResources)}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onPick(target)}
        className="shrink-0 whitespace-nowrap rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
      >
        {t('ali.rally.rallyBtn')}
      </button>
    </div>
  );
};

export interface ResolvedRallyCardProps {
  rally: RallyDTO;
  playerId: string;
  nowMs: number;
  busyId: string | null;
  onClaim: (rally: RallyDTO) => void;
  onReport: (rallyId: string) => void;
  onBonus: (rallyId: string) => void;
}

export const ResolvedRallyCard: React.FC<ResolvedRallyCardProps> = ({ rally, playerId, nowMs, busyId, onClaim, onReport, onBonus }) => {
  const { t, lang } = useI18n();
  const br = rally.battleResult!;
  const myPart = rally.participants.find((p) => p.playerId === playerId);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-950/70 px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
            br.victory ? 'border-emerald-500/35 bg-emerald-950/40' : 'border-rose-500/35 bg-rose-950/40'
          }`}
        >
          {renderTargetIcon(rally.target.icon, rally.target.type === 'titan')}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
            <span className={br.victory ? 'text-emerald-400' : 'text-rose-400'}>
              {specialResult(rally) ?? (br.victory ? t('ali.rally.victory') : t('ali.rally.defeat'))}
            </span>
            <span className="min-w-0 break-words text-stone-100">{rally.target.targetName}</span>
          </div>
          <div className="font-mono text-[11px] text-stone-400 tabular-nums">
            {t('hud.power.short')} {br.totalRallyPower.toLocaleString('de-DE')} vs.{' '}
            {br.targetPower.toLocaleString('de-DE')} ·{' '}
            {t('ali.rally.lossRate', { loss: (br.lossRate * 100).toFixed(1).replace('.', ','), count: rallyMembers(rally).length })}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {canPlayerClaimRally(rally, playerId, nowMs) && (
          <button
            type="button"
            disabled={busyId === `claim:${rally.rallyId}`}
            onClick={() => onClaim(rally)}
            className="whitespace-nowrap rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-stone-950 transition hover:brightness-110 disabled:opacity-45"
          >
            {busyId === `claim:${rally.rallyId}` ? t('ali.rally.claimingBtn') : t('ali.rally.claimTroopsBtn')}
          </button>
        )}
        {myPart?.claimed && (
          <span className="text-[11px] font-semibold text-emerald-400">{squadFate(rally, myPart)}</span>
        )}
        <button
          type="button"
          data-rally-bonus={rally.rallyId}
          onClick={() => onBonus(rally.rallyId)}
          className="whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-1.5 text-xs font-bold text-emerald-300 transition hover:border-emerald-400"
        >
          {tm('Rally-Bonus', lang)}
        </button>
        <button
          type="button"
          onClick={() => onReport(rally.rallyId)}
          className="whitespace-nowrap rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-200 transition hover:border-amber-400/60 hover:text-amber-200"
        >
          {t('ali.rally.battleReportBtn')}
        </button>
      </div>
    </div>
  );
};
