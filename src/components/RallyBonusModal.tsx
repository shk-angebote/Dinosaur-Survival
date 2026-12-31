import React from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import type { RallyDTO } from '../shared/rallyEngine';
import { rallyMembers } from '../shared/rallyJoin';
import { countedRallyJoiners, rallySkillPct } from '../shared/rallyHeroes';

/** Wer mit welchen Helden dabei ist und welche Helden-Fähigkeiten der Rally helfen. */
export const RallyBonusModal: React.FC<{ rally: RallyDTO | null; onClose: () => void }> = ({ rally, onClose }) => {
  const { t, lang } = useI18n();
  if (!rally) return null;
  const members = rallyMembers(rally);
  const counted = new Set(countedRallyJoiners(members, rally.leaderId).map((p) => p.playerId));
  const pct = (n: number) => `+${Math.round(n * 10) / 10}%`;

  return createPortal(
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={tm('Rally-Bonus', lang)}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ui-window w-full max-w-md overflow-hidden rounded-2xl border border-amber-500/30 bg-[#18130f] text-stone-100 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-stone-800 bg-stone-950/70 px-5 py-4">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">{tm('Rally-Bonus', lang)}</span>
            <h3 className="mt-0.5 text-lg font-bold">{tm(rally.target.targetName, lang)}</h3>
            <div className="mt-0.5 font-mono text-xs tabular-nums text-stone-400">
              {rally.currentTroopCount.toLocaleString('de-DE')} / {rally.maxTroopCapacity.toLocaleString('de-DE')}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="font-mono text-xl font-extrabold text-emerald-300">{pct(rallySkillPct(members, rally.leaderId))}</span>
            <button type="button" onClick={onClose} className="ui-close rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-stone-300">
              {t('battle.closeBtn', undefined, 'Schließen')}
            </button>
          </div>
        </div>

        <div className="max-h-[70vh] space-y-2 overflow-y-auto px-5 py-4">
          <p className="text-[11px] leading-relaxed text-stone-400">
            {tm('Vom Starter zählen alle Fähigkeiten, von den 4 Mitstreitern mit den stärksten Startheldern je eine.', lang)}
          </p>
          {members.map((p) => {
            const leader = p.playerId === rally.leaderId;
            const bonus = leader ? p.skillPct ?? 0 : counted.has(p.playerId) ? p.leadSkillPct ?? 0 : 0;
            return (
              <div key={p.playerId} className="rounded-xl border border-stone-800 bg-stone-950/75 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold">
                    {leader ? '👑 ' : ''}
                    <span data-no-i18n>{p.name}</span>
                  </span>
                  <span className={`font-mono text-sm font-bold ${bonus > 0 ? 'text-emerald-300' : 'text-stone-500'}`}>{pct(bonus)}</span>
                </div>
                <div className="mt-1 text-xs text-amber-200">
                  {p.heroNames?.length ? p.heroNames.map((n, i) => (i === 0 ? `★ ${n}` : n)).join(' · ') : <span className="text-stone-500">{tm('Ohne Helden', lang)}</span>}
                </div>
                <div className="mt-1 font-mono text-[11px] tabular-nums text-stone-400">
                  🏹 {p.troops.slinger.toLocaleString('de-DE')} · 🪓 {p.troops.clubber.toLocaleString('de-DE')} · 🦖 {p.troops.rider.toLocaleString('de-DE')} ·{' '}
                  {`KK ${p.power.toLocaleString('de-DE')}`}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
};
