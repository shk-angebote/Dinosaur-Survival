import React, { useEffect, useState } from 'react';
import type { RallyTroopSnapshot } from '../../game/gameRuntime';
import type { AllianceDTO, AllianceRank } from '../../shared/apiTypes';
import { ALLIANCE_RESOURCE_LABELS, canBuildAllianceStructure } from '../../shared/allianceConfig';
import { dodoNextTier, dodoPersonalReward, dodoPhase, dodoRanking, dodoTarget } from '../../shared/dodoEvent';
import { type RallyDTO, type RallyTroopsDTO } from '../../shared/rallyEngine';
import { OPEN_DODO_NEST_EVENT, nestClock, nestCountdown } from '../../game/dodoNestView';
import { gameNow } from '../../game/gameClock';
import { tm } from '../../shared/mailI18n';
import { dodoSupply } from '../../shared/companionRules';
import { stableSupplyList } from '../../game/companionStore';
import { RallyTroopModal } from '../RallyTroopModal';

export interface DodoEventCardProps {
  alliance: AllianceDTO;
  myUid: string;
  myRank: AllianceRank;
  busy: boolean;
  rallies: RallyDTO[];
  getTroopSnapshot: () => RallyTroopSnapshot;
  onStart: () => void | Promise<void>;
  onJumpToTile: (tileX: number, tileY: number) => void;
  onStartRally: (params: {
    target: ReturnType<typeof dodoTarget>;
    troops: RallyTroopsDTO;
    heroIds?: string[];
    heroNames?: string[];
    gatherDurationMs: number;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const num = (n: number) => Math.round(n).toLocaleString('de-DE');

export const DodoEventCard: React.FC<DodoEventCardProps> = ({
  alliance,
  myUid,
  myRank,
  busy,
  rallies,
  getTroopSnapshot,
  onStart,
  onJumpToTile,
  onStartRally,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [rallyBusy, setRallyBusy] = useState(false);
  const [rallyError, setRallyError] = useState<string | null>(null);
  // Eigene Uhr: Die der Rallyes steht still, solange keine läuft
  const [nowMs, setNowMs] = useState(() => gameNow());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(gameNow()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const nest = alliance.nest;
  if (!nest) return null; // ohne Nest gibt es kein Event, die Nest-Karte erklärt den Bau

  const state = alliance.dodo ?? null;
  const { phase } = dodoPhase(alliance, nowMs);
  const count = nestCountdown(alliance, nowMs);
  const names = new Map(alliance.members.map((m) => [m.uid, m.tribeName] as const));
  const ranking = dodoRanking(state);
  const myDamage = state?.damage[myUid] ?? 0;
  const next = dodoNextTier(myDamage);
  const reward = dodoPersonalReward(myDamage, state?.level ?? 1);
  const alreadyStarted = Boolean(state?.rallies[myUid]);
  const dodoRallies = rallies.filter((r) => r.target.type === 'dodo' && r.allianceId === alliance.allianceId && r.status !== 'resolved').length;
  const level = state?.level ?? 1;
  const canStart = canBuildAllianceStructure(myRank);
  const phaseText = count ? `${tm(count.label)} ${nestClock(count.ms)}` : tm('Bereit');

  return (
    <div className="ali-section alidash-struct-card" style={{ marginBottom: 12 }}>
      <div className="ali-section-head">
        <h3 className="ali-section-title">{tm('Dodo-Jagd')}</h3>
        <span className="ali-inline-meta mono">{`${tm('Dodo-Stufe')} ${level}`}</span>
      </div>
      <div className="alidash-struct-body">
        <p className="alidash-struct-desc">
          {tm('Greift den Dodo am Dodonest gemeinsam per Rallye an. Je mehr Schaden du machst, desto höher deine Stufe und deine Belohnung.')}
        </p>
        <p className="mono" aria-live="polite">{phaseText}</p>

        {phase === 'ready' && (
          <button type="button" className="ali-btn-primary" disabled={!canStart || busy} onClick={() => void onStart()}>
            {canStart ? tm('Dodo-Jagd starten') : tm('Nur Anführer (R5) und Vize-Anführer (R4)')}
          </button>
        )}

        {phase !== 'active' && canStart && (
          <button type="button" className="ali-btn-subtle" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_DODO_NEST_EVENT, { detail: 'plan' }))}>
            {tm('Startzeit planen')}
          </button>
        )}

        {phase === 'active' && (
          <div className="ali-btn-group">
            <button
              type="button"
              className="ali-btn-primary"
              disabled={alreadyStarted || rallyBusy}
              onClick={() => {
                setRallyError(null);
                setModalOpen(true);
              }}
            >
              {alreadyStarted ? tm('Du hast schon eine Rallye gestartet') : tm('Dodo-Rallye starten')}
            </button>
            <button type="button" className="ali-btn-subtle ali-btn-compact" onClick={() => onJumpToTile(nest.tileX, nest.tileY)}>
              {tm('Zum Nest')}
            </button>
          </div>
        )}
        {phase === 'active' && dodoRallies > 0 && (
          <p className="mono">{`${tm('Laufende Dodo-Rallyes')}: ${dodoRallies} · ${tm('Beitreten im Reiter Rallyes')}`}</p>
        )}
        {rallyError && <p className="mono" style={{ color: '#f87171' }}>{rallyError}</p>}

        {state && (
          <>
            <p className="mono">
              {`${tm('Dein Schaden')}: ${num(myDamage)} · ${tm('Stufe')} ${next.tier} · ${tm('Nächste Stufe bei')} ${num(next.nextAt)}`}
            </p>
            {reward.tier > 0 && (
              <p className="mono">
                {`${tm('Deine Belohnung')}: ${(['meat', 'wood', 'stone', 'fur'] as const).map((k) => `${num(reward.resources[k] ?? 0)} ${ALLIANCE_RESOURCE_LABELS[k]}`).join(' · ')} · ${reward.items.goldenBones ?? 0} ${tm('Goldene Knochen')} · ${reward.items.dodoEssence ?? 0} ${tm('Riesen-Dodo-Runensteine')} · ${[`${num(reward.items.heroXp ?? 0)} ${tm('Helden-XP')}`, ...stableSupplyList(dodoSupply(reward.tier))].join(' · ')}`}
              </p>
            )}
            <p className="alidash-struct-desc">{tm('Die Belohnung wird nach dem Ende ausgezahlt, sobald alle Rallyes zurück sind.')}</p>
            {ranking.length > 0 && (
              <ol className="alidash-req-list" style={{ listStyle: 'none', padding: 0 }}>
                {ranking.slice(0, 20).map((e) => (
                  <li key={e.uid} className={e.uid === myUid ? 'is-met' : ''}>
                    <span>{`${e.rank}. ${names.get(e.uid) ?? '–'}`}</span>
                    <span className="mono">{`${num(e.damage)} · ${tm('Stufe')} ${e.tier}`}</span>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>

      <RallyTroopModal
        open={modalOpen}
        mode="start"
        target={modalOpen ? dodoTarget(alliance.allianceId, level, nest) : null}
        troopSnapshot={getTroopSnapshot()}
        busy={rallyBusy}
        onClose={() => setModalOpen(false)}
        onConfirmStart={async (payload) => {
          setRallyBusy(true);
          const res = await onStartRally(payload);
          setRallyBusy(false);
          if (res.ok) setModalOpen(false);
          else setRallyError(res.error || tm('Die Rallye konnte nicht gestartet werden.'));
        }}
      />
    </div>
  );
};
