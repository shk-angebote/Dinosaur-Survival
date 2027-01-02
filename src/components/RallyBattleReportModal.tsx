import React from 'react';
import { createPortal } from 'react-dom';
import { ALLIANCE_RESOURCE_LABELS } from '../shared/allianceConfig';
import type { ResourceKey } from '../shared/apiTypes';
import { powerShare, specialResult, squadFate } from '../game/rallyView';
import { useI18n } from '../shared/i18n';
import {
  canPlayerClaimRally,
  formatRallyCountdown,
  RALLY_TROOP_KEYS,
  RALLY_TROOP_META,
  sumRallyTroops,
  type RallyDTO,
} from '../shared/rallyEngine';
import { rallyMembers } from '../shared/rallyJoin';
import { LOOT_LABELS, rallyCompanions } from '../shared/rallyReport';
import { tm } from '../shared/mailI18n';
import { companionReport } from '../shared/companionReport';
import { CompanionCard, FightCompanions } from './FightCompanions';

const RESOURCE_KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

export interface RallyBattleReportCardProps {
  rally: RallyDTO;
  playerId: string;
  nowMs: number;
  busy?: boolean;
  onClose: () => void;
  onClaim?: (rally: RallyDTO) => Promise<void> | void;
  /** Dodo-Rallye: Schadensrangliste statt der einfachen Teilnehmerliste. */
  ranking?: React.ReactNode;
}

export const RallyBattleReportModal: React.FC<Omit<RallyBattleReportCardProps, 'rally'> & { rally: RallyDTO | null }> = ({ rally, ...props }) => {
  if (!rally?.battleResult) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[1310] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Rally-Kampfbericht"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <RallyBattleReportCard rally={rally} {...props} />
    </div>,
    document.body
  );
};

/** Inhalt des Fensters. */
export const RallyBattleReportCard: React.FC<RallyBattleReportCardProps> = ({
  rally,
  playerId,
  nowMs,
  busy = false,
  onClose,
  onClaim,
  ranking,
}) => {
  const { t } = useI18n();
  const br = rally.battleResult!;
  // Vulkan, Nest und Dino-Höhle haben keine Stufe
  const fortress = rally.target.type === 'volcano';
  // Fest in 70 und 30 Prozent teilen sich die Verluste nur bei Bossen: Der Dodo verletzt nur, sonst entscheiden die freien Betten
  const fixedSplit = !fortress && rally.target.type !== 'dodo';
  const myParticipant = rally.participants.find((p) => p.playerId === playerId) || null;
  const myOutcome = br.participantOutcomes[playerId] || null;
  const returnRemainingMs = Math.max(0, br.returnEndsAt - nowMs);
  const canClaimNow = canPlayerClaimRally(rally, playerId, nowMs);

  const mySurvivingTotal = myOutcome ? sumRallyTroops(myOutcome.surviving) : 0;
  const myWoundedTotal = myOutcome ? sumRallyTroops(myOutcome.wounded) : 0;
  const myDeadTotal = myOutcome ? sumRallyTroops(myOutcome.dead) : 0;
  const myLootTotal = myOutcome
    ? RESOURCE_KEYS.reduce((s, rk) => s + (myOutcome.loot[rk] || 0), 0)
    : 0;
  const items: Record<string, number> = { ...myOutcome?.items };

  return (
      <div className="ui-window w-full max-w-2xl overflow-hidden rounded-2xl border border-amber-500/30 bg-[#17120e] text-stone-100 shadow-2xl">
        {/* Sieges-/Niederlagen-Banner */}
        <div
          className={`flex items-start justify-between gap-3 border-b px-5 py-4 ${
            br.victory
              ? 'border-emerald-500/30 bg-gradient-to-r from-emerald-950/75 via-stone-950/90 to-stone-950'
              : 'border-rose-500/30 bg-gradient-to-r from-rose-950/75 via-stone-950/90 to-stone-950'
          }`}
        >
          <div>
            <div
              className={`text-xs font-bold uppercase tracking-widest ${
                br.victory ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {specialResult(rally) ?? (br.victory ? t('rally.reportVictory', undefined, 'Allianz-Sieg errungen') : t('rally.reportDefeat', undefined, 'Angriff abgewehrt'))}
            </div>
            <h3 className="mt-0.5 text-xl font-extrabold text-stone-100">
              {rally.target.targetName}{' '}
              <span className="font-mono text-sm font-semibold text-stone-300">
                ({!fortress && <>{t('ali.tree.levelPrefix')} {rally.target.level} · </>}X:{rally.target.x} | Y:{rally.target.y})
              </span>
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-stone-300">
              <span className="font-mono tabular-nums">
                Rally-KK: <strong>{br.totalRallyPower.toLocaleString('de-DE')}</strong>
              </span>
              <span className="font-mono tabular-nums">
                Ziel-KK: <strong>{br.targetPower.toLocaleString('de-DE')}</strong>
              </span>
              <span className="font-mono tabular-nums">
                Verluste: <strong>{(br.lossRate * 100).toFixed(1).replace('.', ',')}%</strong>
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ui-close shrink-0 rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-300 transition hover:border-stone-500 hover:text-white"
          >
            {t('battle.closeBtn', undefined, 'Schließen')}
          </button>
        </div>

        {/* Bericht-Inhalt */}
        <div className="max-h-[74vh] space-y-4 overflow-y-auto px-5 py-4">
          {/* Eigene Auswertung */}
          {myParticipant && myOutcome ? (
            <div className="space-y-3 rounded-xl border border-amber-500/25 bg-stone-950/75 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Dein persönliches Gefechtsergebnis
                </div>
                <div className="font-mono text-xs tabular-nums">
                  {myParticipant.claimed ? (
                    <span className="font-semibold text-emerald-400">
                      {squadFate(rally, myParticipant)}
                    </span>
                  ) : returnRemainingMs > 0 ? (
                    <span className="text-amber-300">
                      Rückmarsch: {formatRallyCountdown(returnRemainingMs)}
                    </span>
                  ) : (
                    <span className="font-semibold text-sky-300">Bereit zur Abholung</span>
                  )}
                </div>
              </div>

              {/* Kennzahlen-Raster */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/20 p-2.5">
                  <div className="text-[11px] text-stone-400">{t('report.survivedCount', undefined, 'Überlebend')}</div>
                  <div className="font-mono text-lg font-extrabold text-emerald-400 tabular-nums">
                    {mySurvivingTotal.toLocaleString('de-DE')}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/25 bg-amber-950/20 p-2.5">
                  <div className="text-[11px] text-stone-400">{t('report.woundedCount', undefined, 'Krankenzelt')}{fixedSplit && ' (70%)'}</div>
                  <div className="font-mono text-lg font-extrabold text-amber-300 tabular-nums">
                    {myWoundedTotal.toLocaleString('de-DE')}
                  </div>
                </div>
                <div className="rounded-lg border border-rose-500/25 bg-rose-950/20 p-2.5">
                  <div className="text-[11px] text-stone-400">{t('report.fallenCount', undefined, 'Friedhof')}{fixedSplit && ' (30%)'}</div>
                  <div className="font-mono text-lg font-extrabold text-rose-400 tabular-nums">
                    {myDeadTotal.toLocaleString('de-DE')}
                  </div>
                </div>
                <div className="rounded-lg border border-sky-500/25 bg-sky-950/20 p-2.5">
                  <div className="text-[11px] text-stone-400">{t('report.plunderedLoot', undefined, 'Eigene Beute')}</div>
                  <div className="font-mono text-lg font-extrabold text-sky-300 tabular-nums">
                    {myLootTotal.toLocaleString('de-DE')}
                  </div>
                </div>
              </div>

              {/* Beute-Aufschlüsselung */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ...RESOURCE_KEYS.map((rk): [string, number] => [ALLIANCE_RESOURCE_LABELS[rk], myOutcome.loot[rk] || 0]),
                  ...LOOT_LABELS.filter(([key]) => items[key] > 0).map(([key, label]): [string, number] => [label, items[key]]),
                ].map(([label, amount]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-900/70 px-3 py-2 text-xs"
                  >
                    <span className="text-stone-400">{label}</span>
                    <span className="font-mono font-bold text-amber-200 tabular-nums">{`+${amount.toLocaleString('de-DE')}`}</span>
                  </div>
                ))}
              </div>

              {/* Einheiten-Tabelle */}
              <div className="overflow-x-auto rounded-lg border border-stone-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-900/90 text-[11px] uppercase text-stone-400">
                    <tr>
                      <th className="px-3 py-2">Einheit</th>
                      <th className="px-3 py-2 text-right">{t('report.sentCount', undefined, 'Entsendet')}</th>
                      <th className="px-3 py-2 text-right text-emerald-400">{t('report.survivedCount', undefined, 'Überlebend')}</th>
                      <th className="px-3 py-2 text-right text-amber-300">{t('report.woundedCount', undefined, 'Krankenzelt')}</th>
                      <th className="px-3 py-2 text-right text-rose-400">{t('report.fallenCount', undefined, 'Friedhof')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/80 font-mono tabular-nums">
                    {RALLY_TROOP_KEYS.map((tk) => (
                      <tr key={tk} className="bg-stone-950/40">
                        <td className="px-3 py-2 font-sans font-semibold text-stone-200">
                          {RALLY_TROOP_META[tk].label}
                        </td>
                        <td className="px-3 py-2 text-right text-stone-300">
                          {(myParticipant.troops[tk] || 0).toLocaleString('de-DE')}
                        </td>
                        <td className="px-3 py-2 text-right text-emerald-300">
                          {(myOutcome.surviving[tk] || 0).toLocaleString('de-DE')}
                        </td>
                        <td className="px-3 py-2 text-right text-amber-200">
                          {(myOutcome.wounded[tk] || 0).toLocaleString('de-DE')}
                        </td>
                        <td className="px-3 py-2 text-right text-rose-300">
                          {(myOutcome.dead[tk] || 0).toLocaleString('de-DE')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-stone-800 bg-stone-900/60 px-4 py-3 text-xs text-stone-400">
              Du warst an dieser Allianz-Rally nicht mit eigenen Truppen beteiligt.
            </div>
          )}

          {ranking && (
            <div className="space-y-2">
              <div className="text-sm font-bold text-amber-200">{tm('Schaden in dieser Rallye')}</div>
              {ranking}
            </div>
          )}
          {ranking && <FightCompanions list={rallyCompanions(rally)} />}
          {/* Alle Allianz-Teilnehmer */}
          {!ranking && <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-stone-400">
              {t('rally.contributionsTitle', undefined, 'Beteiligte Allianz-Stämme')} ({rallyMembers(rally).length})
            </div>
            <div className="divide-y divide-stone-800/80 overflow-hidden rounded-xl border border-stone-800 bg-stone-950/60">
              {rallyMembers(rally).map((p) => {
                const oc = br.participantOutcomes[p.playerId];
                const pWounded = oc ? sumRallyTroops(oc.wounded) : 0;
                const pDead = oc ? sumRallyTroops(oc.dead) : 0;
                return (
                  <div
                    key={p.playerId}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-bold text-stone-100" data-no-i18n>{p.name}</span>
                      {p.playerId === rally.leaderId && (
                        <span className="ml-2 text-[11px] font-semibold text-amber-400">
                          ★
                        </span>
                      )}
                      <div className="font-mono text-[11px] text-stone-400 tabular-nums">
                        {p.totalTroops.toLocaleString('de-DE')} ·{' '}
                        {p.power.toLocaleString('de-DE')} {t('hud.power.short')} ({powerShare(rally, p)})
                      </div>
                    </div>
                    <div className="font-mono text-[11px] text-stone-300 tabular-nums">
                      <span className="text-amber-300">{pWounded}</span> ·{' '}
                      <span className="text-rose-400">{pDead}</span>
                    </div>
                    {p.companion?.look && <CompanionCard companion={companionReport(p.companion)} />}
                  </div>
                );
              })}
            </div>
          </div>}
          {/* Die eigenen stehen oben bei den Teilnehmern */}
          <FightCompanions list={(br.companions ?? []).filter((c) => c.side === 'defender')} />
        </div>

        {/* Fußzeile */}
        <div className="flex items-center justify-end gap-2 border-t border-stone-800 bg-stone-950/75 px-5 py-3.5">
          {canClaimNow && onClaim && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onClaim(rally)}
              className="whitespace-nowrap rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-sm font-bold text-stone-950 transition hover:brightness-110 disabled:opacity-45"
            >
              {busy ? '...' : myLootTotal > 0 ? 'Truppen & Beute jetzt abholen' : 'Truppen jetzt abholen'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-xl border border-stone-700 bg-stone-900 px-4 py-2 text-sm font-semibold text-stone-200 transition hover:border-stone-500 hover:text-white"
          >
            {t('battle.closeBtn', undefined, 'Schließen')}
          </button>
        </div>
      </div>
  );
};
