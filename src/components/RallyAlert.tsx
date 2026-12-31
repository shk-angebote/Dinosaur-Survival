/**
 * Rallye-Knopf in Dorf und Weltkarte: Er erscheint, sobald in der eigenen Allianz eine Rallye sammelt, und öffnet die
 * Liste zum Beitreten.
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { RallyTroopSnapshot } from '../game/gameRuntime';
import { tm } from '../shared/mailI18n';
import { formatRallyCountdown, type RallyDTO } from '../shared/rallyEngine';
import { RallyAutoButton } from './RallyAutoModal';
import { RallyJoinModal, rallyTravelMs, type JoinRally } from './RallyJoinModal';
import { RallyList, gatheringRallies } from './RallyList';
import type { RallyKick } from './RallyMembers';

export const RallyAlert: React.FC<{
  visible: boolean;
  rallies: RallyDTO[];
  playerId: string;
  nowMs: number;
  busyId: string | null;
  getTroopSnapshot: () => RallyTroopSnapshot;
  onJoinRally: JoinRally;
  rank: number;
  onKick: RallyKick['onKick'];
}> = ({ visible, rallies, playerId, nowMs, busyId, getTroopSnapshot, onJoinRally, rank, onKick }) => {
  const [open, setOpen] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHost(document.querySelector<HTMLElement>('.phone-shell'));
    if (!visible) setOpen(false);
  }, [visible]);

  if (!visible || !host) return null;
  const gathering = gatheringRallies(rallies, nowMs);
  const joinable = gathering.some((r) => !r.participants.some((p) => p.playerId === playerId));
  const snapshot = open ? getTroopSnapshot() : null;

  return (
    <>
      {gathering.length > 0 &&
        createPortal(
          <button type="button" className={`rally-fab${joinable ? ' is-new' : ''}`} aria-label={tm('Rallyes der Allianz')} onClick={() => setOpen(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3l9 9M4 3v4l8 8M4 3h4l8 8M20 3l-9 9M20 3v4l-8 8M20 3h-4M7 14l3 3M17 14l-3 3M5 21l3.5-3.5M19 21l-3.5-3.5" /></svg>
            <i>{gathering.length}</i>
            <time>{formatRallyCountdown(gathering[0].gatherEndsAt - nowMs)}</time>
          </button>,
          host
        )}
      {open &&
        snapshot &&
        createPortal(
          <div className="ra-backdrop" role="dialog" aria-modal="true" aria-label={tm('Rallyes der Allianz')} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
            <section className="ra ui-window">
              <div className="ra-head">
                <h3>{tm('Rallyes der Allianz')}</h3>
                <button type="button" className="ui-close" aria-label={tm('Schließen')} onClick={() => setOpen(false)}>✕</button>
              </div>
              <div className="ra-body">
                <RallyList rallies={gathering} playerId={playerId} nowMs={nowMs} travelMs={(r) => rallyTravelMs(r, snapshot.marchSpeed)} onJoin={(r) => setJoining(r.rallyId)} kick={{ rank, busyId, onKick }} />
              </div>
              <div className="ra-foot"><RallyAutoButton /></div>
            </section>
          </div>,
          document.body
        )}
      {snapshot && (
        <RallyJoinModal
          rally={gathering.find((r) => r.rallyId === joining) ?? null}
          nowMs={nowMs}
          busyId={busyId}
          troopSnapshot={snapshot}
          onClose={() => setJoining(null)}
          onJoinRally={onJoinRally}
        />
      )}
    </>
  );
};
