import React, { useEffect, useMemo, useState } from 'react';
import bridge from '../multiplayerBridge';
import { bossMarchMs, bossTarget } from '../shared/bossRules';
import { isLateJoiner, joinerArrivesAt, onTimeParticipants, rallyMembers } from '../shared/rallyJoin';
import { gameNow } from '../game/gameClock';
import { rallyPowerNow, specialResult } from '../game/rallyView';
import type { RallyTroopSnapshot } from '../game/gameRuntime';
import { RallyBoostButtons } from './RallyBoostButtons';
import {
  formatRallyCountdown,
  getRallyVisualPhase,
  type RallyDTO,
  type RallyTargetDTO,
  type RallyTroopsDTO,
} from '../shared/rallyEngine';
import { DamageRankList } from './DamageRankList';
import { RallyBattleReportModal } from './RallyBattleReportModal';
import { renderTargetIcon, RallyTargetCard, ResolvedRallyCard } from './RallyCards';
import { RallyAutoButton } from './RallyAutoModal';
import { RallyJoinModal } from './RallyJoinModal';
import { RallyMembers, type RallyKick } from './RallyMembers';
import { RallyTroopModal } from './RallyTroopModal';
import { RallyBonusModal } from './RallyBonusModal';
import { useI18n as useLang } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { useI18n } from '../shared/i18n';

export interface RallyPanelProps {
  rallies: RallyDTO[];
  playerId: string;
  nowMs: number;
  busyId: string | null;
  feedback: { kind: 'ok' | 'err'; text: string } | null;
  onClearFeedback: () => void;
  getTroopSnapshot: () => RallyTroopSnapshot;
  onJumpToTile: (tileX: number, tileY: number) => void;
  onStartRally: (params: {
    target: RallyTargetDTO;
    troops: RallyTroopsDTO;
    heroIds?: string[];
    heroNames?: string[];
    gatherDurationMs: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onJoinRally: (params: {
    rally: RallyDTO;
    troops: RallyTroopsDTO;
    heroIds?: string[];
    heroNames?: string[];
  }) => Promise<{ ok: boolean; error?: string }>;
  onClaimRally: (rally: RallyDTO) => Promise<boolean>;
  rank: number;
  onKick: RallyKick['onKick'];
}

export const RallyPanel: React.FC<RallyPanelProps> = ({
  rallies,
  playerId,
  nowMs,
  busyId,
  feedback,
  onClearFeedback,
  getTroopSnapshot,
  onJumpToTile,
  onStartRally,
  onJoinRally,
  onClaimRally,
  rank,
  onKick,
}) => {
  const { t } = useI18n();
  const [startTarget, setStartTarget] = useState<RallyTargetDTO | null>(null);
  const [joinTargetRally, setJoinTargetRally] = useState<RallyDTO | null>(null);
  const [reportRallyId, setReportRallyId] = useState<string | null>(null);
  const [showTargetPicker, setShowTargetPicker] = useState<boolean>(false);
  // Boss-Dinos vom Server (Karte und Rallye-Fenster zeigen dieselben)
  const [world, setWorld] = useState(() => bridge.getWorldData());
  useEffect(() => bridge.subscribe(() => setWorld(bridge.getWorldData())), []);
  const myUid = bridge.getSession().uid;
  const myVillage = world.settlements.find((s) => s.uid === myUid);
  const bosses = (world.bosses || []).flatMap((boss) => {
    const target = bossTarget(boss);
    return target ? [{ boss, target }] : [];
  });
  const nextBossDays = world.nextBossUnlockAt ? Math.max(1, Math.ceil((world.nextBossUnlockAt - gameNow()) / 86_400_000)) : null;

  const troopSnap = getTroopSnapshot();
  const { lang } = useLang();
  const [membersRallyId, setMembersRallyId] = useState<string | null>(null);
  const [bonusRallyId, setBonusRallyId] = useState<string | null>(null);

  const { activeRallies, resolvedRallies } = useMemo(() => {
    const active: RallyDTO[] = [];
    const resolved: RallyDTO[] = [];
    for (const r of rallies) {
      const phase = getRallyVisualPhase(r, nowMs);
      if (phase === 'completed') {
        resolved.push(r);
      } else {
        active.push(r);
      }
    }
    return { activeRallies: active, resolvedRallies: resolved };
  }, [rallies, nowMs]);

  const reportRally = useMemo(
    () => (reportRallyId ? rallies.find((r) => r.rallyId === reportRallyId) || null : null),
    [rallies, reportRallyId]
  );

  const totalInRally =
    (troopSnap.inRally.slinger || 0) +
    (troopSnap.inRally.rider || 0) +
    (troopSnap.inRally.clubber || 0);

  const totalAvailable =
    (troopSnap.available.slinger || 0) +
    (troopSnap.available.rider || 0) +
    (troopSnap.available.clubber || 0);

  return (
    <div className="space-y-4">
      {/* Kopfzeile mit Truppenstatus & Start-Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-stone-950/75 p-4">
        <div className="space-y-1">
          <h4 className="text-base font-bold text-stone-100">
            {t('ali.rally.headerTitle')}
          </h4>
          <div className="flex flex-wrap items-center gap-4 text-xs text-stone-400">
            <span className="font-mono tabular-nums">
              {t('ali.rally.freeTroops')}{' '}
              <strong className="text-stone-100">{totalAvailable.toLocaleString('de-DE')}</strong>
            </span>
            <span className="font-mono tabular-nums">
              {t('ali.rally.inRallyTroops')}{' '}
              <strong className="text-amber-300">{totalInRally.toLocaleString('de-DE')}</strong>
            </span>
            <span className="font-mono tabular-nums">
              {t('ali.rally.activeCount')}{' '}
              <strong className="text-sky-300">{activeRallies.length}</strong>
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowTargetPicker((v) => !v)}
          className="whitespace-nowrap rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-xs font-bold text-stone-950 shadow-md transition hover:brightness-110"
        >
          {showTargetPicker ? t('ali.rally.closePickerBtn') : t('ali.rally.startNewBtn')}
        </button>
        <RallyAutoButton />
      </div>

      {/* Feedback-Leiste */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'border-emerald-500/35 bg-emerald-950/40 text-emerald-200'
              : 'border-rose-500/35 bg-rose-950/40 text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={onClearFeedback}
            className="shrink-0 rounded-lg border border-current px-3 py-1 text-[11px] font-bold uppercase tracking-wide opacity-90 hover:opacity-100"
          >
            OK
          </button>
        </div>
      )}

      {/* Boss-/Titan-Zielauswahl zum Starten einer neuen Rally */}
      {showTargetPicker && (
        <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-stone-950/85 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              {t('ali.rally.pickTargetTitle')}
            </span>
            <span className="text-[11px] text-stone-400">
              {t('ali.rally.pickTargetTip')}
            </span>
          </div>
          {bosses.length === 0 && (
            <div className="rounded-xl border border-stone-800 bg-stone-900/75 p-4 text-center text-sm text-stone-400">
              {t('boss.none')}
              {nextBossDays !== null && <div className="mt-1 text-amber-300">{t('boss.nextIn', { days: nextBossDays })}</div>}
            </div>
          )}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {bosses.map(({ target }) => (
              <RallyTargetCard
                key={target.targetId}
                target={target}
                marchMs={Math.round(bossMarchMs(myVillage, target) / troopSnap.marchSpeed)}
                onPick={setStartTarget}
              />
            ))}
          </div>
        </div>
      )}

      {/* Aktive Allianzmärsche & Rallies */}
      <div className="space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-stone-400">
          {t('ali.rally.activeSectionTitle', { count: activeRallies.length })}
        </div>

        {activeRallies.length === 0 ? (
          <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-6 text-center text-sm text-stone-400">
            {t('ali.rally.noActiveEmpty')}
          </div>
        ) : (
          <div className="space-y-3">
            {activeRallies.map((rally) => {
              const phase = getRallyVisualPhase(rally, nowMs);
              const members = rallyMembers(rally);
              const showMembers = phase === 'gathering' && membersRallyId === rally.rallyId;
              const isParticipant = rally.participants.some((p) => p.playerId === playerId);
              const fillPct = Math.min(
                100,
                Math.round((rally.currentTroopCount / Math.max(1, rally.maxTroopCapacity)) * 100)
              );
              const totalPower = rallyPowerNow(rally);
              const me = rally.participants.find((p) => p.playerId === playerId);
              const canJoin =
                phase === 'gathering' &&
                !isParticipant &&
                rally.currentTroopCount < rally.maxTroopCapacity;

              let phaseText = t('ali.rally.phaseGathering');
              let countdownText = formatRallyCountdown(rally.gatherEndsAt - nowMs);
              let phaseColor = 'text-amber-300';

              if (phase === 'marching') {
                phaseText = t('ali.rally.phaseMarching');
                countdownText = formatRallyCountdown(
                  rally.gatherEndsAt + rally.marchDurationMs - nowMs
                );
                phaseColor = 'text-orange-400';
              } else if (phase === 'evaluating') {
                phaseText = t('ali.rally.phaseEvaluating');
                countdownText = '00:00';
                phaseColor = 'text-sky-300';
              } else if (phase === 'returning' && rally.battleResult) {
                phaseText = specialResult(rally)
                  ?? (rally.battleResult.victory ? t('ali.rally.phaseReturningWin') : t('ali.rally.phaseReturningLoss'));
                countdownText = formatRallyCountdown(rally.battleResult.returnEndsAt - nowMs);
                phaseColor = rally.battleResult.victory ? 'text-emerald-400' : 'text-rose-400';
              }

              return (
                <div
                  key={rally.rallyId}
                  className="rounded-xl border border-amber-500/25 bg-stone-950/80 p-4 shadow-md"
                >
                  {/* Kopfzeile der Rally-Karte */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-stone-900">
                        {renderTargetIcon(rally.target.icon, rally.target.type === 'titan')}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 break-words text-sm font-extrabold text-stone-100">
                            {rally.target.targetName}
                          </span>
                          {rally.target.type !== 'volcano' && (
                            <span className="font-mono text-xs font-semibold text-amber-300">
                              {t('ali.tree.levelPrefix')} {rally.target.level}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-stone-400">
                          <span>{t('ali.rally.leaderLabel', { name: rally.leaderName })}</span>
                          <button
                            type="button"
                            onClick={() => onJumpToTile(rally.target.x, rally.target.y)}
                            className="font-mono text-sky-300 underline decoration-sky-500/40 underline-offset-2 hover:text-sky-200"
                          >
                            X:{rally.target.x} | Y:{rally.target.y}
                          </button>
                          <span className="font-mono tabular-nums">
                            {t('hud.power.short')} {totalPower.toLocaleString('de-DE')} /{' '}
                            {rally.target.power.toLocaleString('de-DE')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Lokaler Countdown */}
                    <div className="text-right">
                      <div className={`text-xs font-bold ${phaseColor}`}>{phaseText}</div>
                      <div className="font-mono text-lg font-extrabold text-stone-100 tabular-nums">
                        {countdownText}
                      </div>
                    </div>
                  </div>

                  {/* Füllstandsbalken (Truppen / Max) */}
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-stone-400">
                        {t('ali.rally.fillStatus', { count: members.length })}
                      </span>
                      <span className="font-mono font-semibold text-stone-200 tabular-nums">
                        {rally.currentTroopCount.toLocaleString('de-DE')} /{' '}
                        {rally.maxTroopCapacity.toLocaleString('de-DE')} ({fillPct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-300"
                        style={{ width: `${Math.max(2, fillPct)}%` }}
                      />
                    </div>
                  </div>

                  {phase === 'gathering' && rally.bossSpawn !== undefined && onTimeParticipants(rally).length < 2 && (
                    <div className="mt-2 text-[11px] text-amber-300/90">{t('boss.needJoiner')}</div>
                  )}
                  {showMembers && (
                    <div className="mt-3">
                      <RallyMembers rally={rally} playerId={playerId} nowMs={nowMs} kick={{ rank, busyId, onKick }} />
                    </div>
                  )}
                  {/* Teilnehmer-Kurzliste + Aktionen */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-800/80 pt-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-400">
                      {members.slice(0, 5).map((p) => (
                        <span key={p.playerId} className="font-mono tabular-nums">
                          <span className="font-sans font-semibold text-stone-200" data-no-i18n>{p.name}</span> (
                          {p.totalTroops.toLocaleString('de-DE')})
                          {isLateJoiner(rally, p) ? (
                            <span className="ml-1 font-sans text-rose-300">{t('boss.lateShort')}</span>
                          ) : nowMs < joinerArrivesAt(p) ? (
                            <span className="ml-1 text-sky-300">
                              {t('boss.enRoute')} {formatRallyCountdown(joinerArrivesAt(p) - nowMs)}
                            </span>
                          ) : null}
                        </span>
                      ))}
                      {members.length > 5 && (
                        <span>
                          {t('ali.rally.moreParticipants', {
                            count: members.length - 5,
                          })}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {phase === 'gathering' && (
                        <button
                          type="button"
                          aria-expanded={showMembers}
                          onClick={() => setMembersRallyId(showMembers ? null : rally.rallyId)}
                          className="whitespace-nowrap rounded-lg border border-amber-500/40 bg-stone-900 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:border-amber-400"
                        >
                          {tm(showMembers ? 'Einklappen' : 'Teilnehmer', lang)}
                        </button>
                      )}
                      <button
                        type="button"
                        data-rally-bonus={rally.rallyId}
                        onClick={() => setBonusRallyId(rally.rallyId)}
                        className="whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-1.5 text-xs font-bold text-emerald-300 transition hover:border-emerald-400"
                      >
                        {tm('Rally-Bonus', lang)}
                      </button>
                      <RallyBoostButtons rally={rally} playerId={playerId} nowMs={nowMs} boosts={troopSnap.rallyBoosts} />
                      {rally.battleResult && (
                        <button
                          type="button"
                          onClick={() => setReportRallyId(rally.rallyId)}
                          className="whitespace-nowrap rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25"
                        >
                          {t('ali.rally.battleReportBtn')}
                        </button>
                      )}
                      {canJoin && (
                        <button
                          type="button"
                          disabled={busyId === `join:${rally.rallyId}`}
                          onClick={() => setJoinTargetRally(rally)}
                          className="whitespace-nowrap rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 px-3.5 py-1.5 text-xs font-bold text-stone-950 transition hover:brightness-110 disabled:opacity-45"
                        >
                          {t('ali.rally.joinBtn')}
                        </button>
                      )}
                      {me && phase === 'gathering' && (
                        <span className={`text-xs font-semibold ${isLateJoiner(rally, me) ? 'text-rose-300' : 'text-emerald-400'}`}>
                          {me.kickedAt !== undefined ? tm('Du wurdest aus dieser Rallye entfernt.', lang) : isLateJoiner(rally, me) ? t('boss.late') : t('ali.rally.participatingBadge')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Abgeschlossene Rally-Kampfberichte & Lazy Claim */}
      {resolvedRallies.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-stone-400">
            {t('ali.rally.resolvedSectionTitle', { count: resolvedRallies.length })}
          </div>
          <div className="space-y-2">
            {resolvedRallies.slice(0, 12).map((rally) => (
              <ResolvedRallyCard
                key={rally.rallyId}
                rally={rally}
                playerId={playerId}
                nowMs={nowMs}
                busyId={busyId}
                onClaim={(r) => void onClaimRally(r)}
                onReport={setReportRallyId}
                onBonus={setBonusRallyId}
              />
            ))}
          </div>
        </div>
      )}

      <RallyBonusModal rally={rallies.find((r) => r.rallyId === bonusRallyId) ?? null} onClose={() => setBonusRallyId(null)} />

      {/* Modal: Neue Rally starten */}
      <RallyTroopModal
        open={Boolean(startTarget)}
        mode="start"
        target={startTarget}
        troopSnapshot={troopSnap}
        busy={busyId === 'start'}
        onClose={() => setStartTarget(null)}
        onConfirmStart={async (payload) => {
          const res = await onStartRally(payload);
          if (!res.ok) return res.error;
          setStartTarget(null);
          setShowTargetPicker(false);
        }}
      />

      {/* Modal: Bestehender Rally beitreten */}
      <RallyJoinModal
        rally={joinTargetRally}
        nowMs={nowMs}
        busyId={busyId}
        troopSnapshot={troopSnap}
        onClose={() => setJoinTargetRally(null)}
        onJoinRally={onJoinRally}
      />

      {/* Modal: Detaillierter Kampfbericht */}
      <RallyBattleReportModal
        rally={reportRally}
        playerId={playerId}
        nowMs={nowMs}
        busy={Boolean(reportRally && busyId === `claim:${reportRally.rallyId}`)}
        ranking={reportRally?.battleResult?.ranking && <DamageRankList rows={reportRally.battleResult.ranking} myUid={playerId} />}
        onClose={() => setReportRallyId(null)}
        onClaim={async (r) => {
          await onClaimRally(r);
        }}
      />
    </div>
  );
};
