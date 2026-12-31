/** Teilnehmer einer Rallye mit Helden, Soldaten und Ankunft. Starter, R4 und R5 können Mitglieder entfernen. */
import React, { useState } from 'react';
import { getHeroDisplayName } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { formatRallyCountdown, type RallyDTO, type RallyParticipantDTO } from '../shared/rallyEngine';
import { canKickFromRally, isLateJoiner, joinerArrivesAt, rallyMembers } from '../shared/rallyJoin';

const num = (n: number) => Math.round(n).toLocaleString('de-DE');

export interface RallyKick {
  /** Rang des Spielers in der Allianz. */
  rank: number;
  busyId: string | null;
  /** Liefert den Grund, wenn es nicht geklappt hat. */
  onKick: (rally: RallyDTO, uid: string) => Promise<string | undefined>;
}

function arrival(rally: RallyDTO, p: RallyParticipantDTO, nowMs: number): { text: string; tone: string } {
  if (isLateJoiner(rally, p)) return { text: tm('Kommt zu spät'), tone: 'is-bad' };
  const left = joinerArrivesAt(p) - nowMs;
  return left > 0 ? { text: `${tm('Unterwegs')} ${formatRallyCountdown(left)}`, tone: 'is-away' } : { text: tm('Angekommen'), tone: 'is-good' };
}

export const RallyMembers: React.FC<{ rally: RallyDTO; playerId: string; nowMs: number; kick: RallyKick }> = ({ rally, playerId, nowMs, kick }) => {
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const ask = (uid: string | null) => {
    setError(undefined);
    setAsking(uid);
  };
  return (
    <ul className="ra-members">
      {rallyMembers(rally).map((p) => {
        const state = arrival(rally, p, nowMs);
        return (
          <li key={p.playerId} className="ra-member">
            <div>
              <b data-no-i18n>{p.name}</b>
              <span className={`ra-state ${state.tone}`}>{state.text}</span>
            </div>
            <div>
              <span>{p.heroIds?.length ? p.heroIds.map((id, i) => getHeroDisplayName({ id, name: p.heroNames?.[i] ?? id })).join(', ') : tm('Ohne Helden')}</span>
              <span className="ra-num">{tm(`${num(p.totalTroops)} Soldaten`)}</span>
            </div>
            {canKickFromRally(rally, playerId, kick.rank, p.playerId, nowMs) &&
              (asking === p.playerId ? (
                <div className="ra-ask">
                  <p>{tm('Wirklich entfernen? Ein neuer Beitritt zu dieser Rallye ist dann nicht möglich.')}</p>
                  <button type="button" className="ra-btn" onClick={() => ask(null)}>{tm('Abbrechen')}</button>
                  <button
                    type="button"
                    className="ra-btn is-danger"
                    disabled={kick.busyId === `kick:${rally.rallyId}`}
                    onClick={async () => setError(await kick.onKick(rally, p.playerId))}
                  >
                    {tm('Aus der Rallye entfernen')}
                  </button>
                  {error && <p className="ra-late" role="alert">{tm(error)}</p>}
                </div>
              ) : (
                <button type="button" className="ra-kick" onClick={() => ask(p.playerId)}>{tm('Aus der Rallye entfernen')}</button>
              ))}
          </li>
        );
      })}
    </ul>
  );
};
