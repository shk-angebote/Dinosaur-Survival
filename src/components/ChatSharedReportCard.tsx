import React from 'react';
import { cleanBattleReport, type BattleSide } from '../shared/battleReport';
import {
  formatFullMailDateTime,
  openSharedReportInModal,
  type SharedReportPayload,
} from '../shared/mailboxStore';
import { localizeMail, tm } from '../shared/mailI18n';

export interface ChatSharedReportCardProps {
  report: SharedReportPayload;
  onJumpToCoordinates?: (tileX: number, tileY: number) => void;
  onOpenReport?: (report: SharedReportPayload) => void;
}

function formatNumDe(val: number): string {
  return Math.max(0, Math.round(Number(val || 0))).toLocaleString('de-DE');
}

const sideName = (s: BattleSide): string => (s.tag ? `[${s.tag}] ` : '') + (s.uid ? s.name : tm(s.name));

export const ChatSharedReportCard: React.FC<ChatSharedReportCardProps> = ({
  report: rawReport,
  onJumpToCoordinates,
  onOpenReport,
}) => {
  const report = localizeMail(rawReport);
  const isScout = report.reportType === 'scout' || Boolean(report.scoutDetail);
  const scout = report.scoutDetail;
  const combat = report.combatDetail;
  const battle = cleanBattleReport(report.battle);

  const coords =
    report.coordinates ||
    scout?.coordinates ||
    combat?.coordinates || { x: battle?.x ?? 600, y: battle?.y ?? 600 };

  const handleOpen = () => {
    if (onOpenReport) {
      onOpenReport(rawReport);
    }
    openSharedReportInModal(rawReport);
  };

  const handleCoordClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onJumpToCoordinates) {
      onJumpToCoordinates(coords.x, coords.y);
    } else {
      handleOpen();
    }
  };

  if (isScout && scout) {
    const targetDisplay = scout.allianceTag
      ? `[${scout.allianceTag}] ${scout.targetName}`
      : scout.targetName;
    const totalPlunder =
      (scout.plunderable?.meat || 0) +
      (scout.plunderable?.wood || 0) +
      (scout.plunderable?.stone || 0) +
      (scout.plunderable?.fur || 0);

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={handleOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpen();
          }
        }}
        title={tm('Tippen, um den vollständigen Spähbericht zu öffnen')}
        className="group mt-1.5 flex w-full cursor-pointer flex-col gap-2 rounded-xl border border-sky-400/45 bg-gradient-to-br from-[#142534]/95 via-[#121c26]/95 to-[#120e0b]/95 p-2.5 text-left shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-all hover:border-sky-300/80 hover:brightness-110 active:scale-[0.99]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/40 bg-sky-950/70 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
            <span>🔭</span>
            <span>{tm('Spähbericht')}</span>
          </div>

          <button
            type="button"
            onClick={handleCoordClick}
            title={`${tm('Auf Weltkarte zeigen')} (X:${coords.x} Y:${coords.y})`}
            className="mono inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-200 transition-colors hover:bg-amber-500/30 hover:text-white"
          >
            <span>📍</span>
            <span>
              X:{coords.x} Y:{coords.y}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/55 bg-gradient-to-b from-[#1a354a] to-[#0e1d29] text-lg text-sky-200 shadow-inner">
            🔭
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-extrabold text-amber-50">
              {tm('Ziel')}: {targetDisplay}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-stone-300">
              <span>
                {tm('Macht')}: <strong className="mono text-amber-200">{formatNumDe(scout.power)}</strong>
              </span>
              <span>
                {tm('Barrikade')}: <strong className="mono text-sky-200">{tm(`St. ${scout.barricadeLevel}`)}</strong>
              </span>
              <span>
                {tm('Truppen')}: <strong className="mono text-stone-100">{formatNumDe(scout.totalTroops)}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-sky-400/20 pt-1.5 text-[11px]">
          <span className="mono text-[10px] text-stone-400">
            {tm('Plünderbar')}: {formatNumDe(totalPlunder)} · {formatFullMailDateTime(report.createdAt)}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-500/20 px-2 py-0.5 text-[11px] font-extrabold text-sky-100 group-hover:bg-sky-500/35 group-hover:text-white">
            <span>{tm('Bericht öffnen')}</span>
            <span>›</span>
          </span>
        </div>
      </div>
    );
  }

  const isVictory = combat ? combat.victory : report.outcome !== 'defeat';
  const isDefender = (combat?.role || report.combatRole) === 'defender';
  const atkName = combat
    ? combat.attacker.allianceTag
      ? `[${combat.attacker.allianceTag}] ${combat.attacker.name}`
      : combat.attacker.name
    : battle ? sideName(battle.attacker) : tm('Angreifer');
  const defName = combat
    ? combat.defender.allianceTag
      ? `[${combat.defender.allianceTag}] ${combat.defender.name}`
      : combat.defender.name
    : battle ? sideName(battle.defender) : tm('Verteidiger');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
      title={tm('Tippen, um den vollständigen Kampfbericht zu öffnen')}
      className={`group mt-1.5 flex w-full cursor-pointer flex-col gap-2 rounded-xl border p-2.5 text-left shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-all hover:brightness-110 active:scale-[0.99] ${
        isVictory
          ? 'border-amber-400/55 bg-gradient-to-br from-[#331f13]/95 via-[#22150e]/95 to-[#120c09]/95 hover:border-amber-300/85'
          : 'border-red-500/50 bg-gradient-to-br from-[#311515]/95 via-[#201010]/95 to-[#120b0b]/95 hover:border-red-400/80'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
              isVictory
                ? 'border-amber-400/50 bg-amber-950/75 text-amber-200'
                : 'border-red-400/50 bg-red-950/75 text-red-200'
            }`}
          >
            <span>{isDefender ? '🛡️' : '⚔️'}</span>
            <span>{report.title || tm('Kampfbericht')}</span>
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-black uppercase ${
              isVictory
                ? 'bg-emerald-500/25 text-emerald-300'
                : 'bg-red-500/25 text-red-300'
            }`}
          >
            {isVictory ? tm('SIEG') : tm('NIEDERLAGE')}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCoordClick}
          title={`${tm('Auf Weltkarte zeigen')} (X:${coords.x} Y:${coords.y})`}
          className="mono inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-200 transition-colors hover:bg-amber-500/30 hover:text-white"
        >
          <span>📍</span>
          <span>
            X:{coords.x} Y:{coords.y}
          </span>
        </button>
      </div>

      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-lg shadow-inner ${
            isVictory
              ? 'border-amber-400/60 bg-gradient-to-b from-[#452817] to-[#1e110a] text-amber-200'
              : 'border-red-400/60 bg-gradient-to-b from-[#421818] to-[#1e0b0b] text-red-200'
          }`}
        >
          {isDefender ? '🛡️' : '⚔️'}
        </div>

        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-extrabold text-amber-50">
            {atkName} <span className="text-amber-400/80">vs.</span> {defName}
          </div>
          {combat ? (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-stone-300">
              <span>
                {tm('Schwadron')}:{' '}
                <strong className="mono text-sky-200">
                  {formatNumDe(combat.attacker.squadTotal)}
                </strong>{' '}
                /{' '}
                <strong className="mono text-rose-200">
                  {formatNumDe(combat.defender.squadTotal)}
                </strong>
              </span>
              <span>
                {tm('Verluste')}:{' '}
                <strong className="mono text-red-300">
                  {formatNumDe(combat.attacker.fallen)}/{formatNumDe(combat.defender.fallen)}
                </strong>
              </span>
              <span>
                {tm('Verletzt')}:{' '}
                <strong className="mono text-amber-200">
                  {formatNumDe(combat.attacker.injured)}/{formatNumDe(combat.defender.injured)}
                </strong>
              </span>
            </div>
          ) : (
            <div className="mt-0.5 text-[11px] text-stone-300">{report.summary}</div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-amber-500/20 pt-1.5 text-[11px]">
        <span className="mono text-[10px] text-stone-400">
          {formatFullMailDateTime(report.createdAt)}
        </span>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold transition-colors ${
            isVictory
              ? 'border-amber-400/55 bg-amber-500/20 text-amber-100 group-hover:bg-amber-500/35 group-hover:text-white'
              : 'border-red-400/55 bg-red-500/20 text-red-100 group-hover:bg-red-500/35 group-hover:text-white'
          }`}
        >
          <span>{tm('Bericht öffnen')}</span>
          <span>›</span>
        </span>
      </div>
    </div>
  );
};
