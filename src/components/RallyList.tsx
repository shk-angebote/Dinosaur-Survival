/** Liste der sammelnden Rallyes hinter dem Rallye-Knopf (RallyAlert.tsx). Reine Anzeige. */
import React, { useState } from 'react';
import { rallyPowerNow } from '../game/rallyView';
import { tm } from '../shared/mailI18n';
import { formatRallyCountdown, type RallyDTO } from '../shared/rallyEngine';
import { rallyMembers } from '../shared/rallyJoin';
import { renderTargetIcon } from './RallyCards';
import { RallyMembers, type RallyKick } from './RallyMembers';

const num = (n: number) => Math.round(n).toLocaleString('de-DE');

/** Rallyes, denen man noch beitreten kann, die am ehesten losziehende zuerst. */
export const gatheringRallies = (rallies: readonly RallyDTO[], nowMs: number): RallyDTO[] =>
  rallies.filter((r) => r.status === 'gathering' && nowMs < r.gatherEndsAt).sort((a, b) => a.gatherEndsAt - b.gatherEndsAt);

export const RallyList: React.FC<{
  rallies: RallyDTO[];
  playerId: string;
  nowMs: number;
  /** Weg vom eigenen Dorf zum Starter. */
  travelMs: (rally: RallyDTO) => number | undefined;
  onJoin: (rally: RallyDTO) => void;
  kick: RallyKick;
}> = ({ rallies, playerId, nowMs, travelMs, onJoin, kick }) => {
  const [shown, setShown] = useState<string | null>(null);
  if (rallies.length === 0) return <p className="ra-empty">{tm('Gerade sammelt keine Rallye.')}</p>;
  return (
    <>
      {rallies.map((rally) => {
        const { target } = rally;
        const left = rally.gatherEndsAt - nowMs;
        const mine = rally.participants.find((p) => p.playerId === playerId);
        const full = rally.currentTroopCount >= rally.maxTroopCapacity;
        const way = travelMs(rally);
        const late = !mine && way !== undefined && way > left;
        const details = shown === rally.rallyId;
        return (
          <article key={rally.rallyId} className="ra-card">
            <header>
              <span className="ra-icon">{renderTargetIcon(target.icon, target.type === 'titan')}</span>
              <span className="ra-goal">
                <b>
                  {tm(target.targetName)}
                  {target.type !== 'volcano' && ` ${tm('St.')} ${target.level}`}
                </b>
                <small>
                  {tm('Starter:')} <span data-no-i18n>{rally.leaderName}</span>
                </small>
              </span>
              <time className="ra-time">{formatRallyCountdown(left)}</time>
            </header>
            <dl>
              <div><dt>{tm('Soldaten')}</dt><dd>{num(rally.currentTroopCount)} / {num(rally.maxTroopCapacity)}</dd></div>
              {target.type !== 'dodo' && <div><dt>{tm('Kampfkraft')}</dt><dd>{num(rallyPowerNow(rally))} / {num(target.power)}</dd></div>}
              <div><dt>{tm('Teilnehmer')}</dt><dd>{rallyMembers(rally).length}</dd></div>
              {!mine && way !== undefined && <div><dt>{tm('Dein Weg zum Starter')}</dt><dd>{formatRallyCountdown(way)}</dd></div>}
            </dl>
            {details && <RallyMembers rally={rally} playerId={playerId} nowMs={nowMs} kick={kick} />}
            {late && <p className="ra-late">{tm('Du würdest erst nach der Sammelzeit ankommen.')}</p>}
            <footer>
              <button type="button" className="ra-btn" aria-expanded={details} onClick={() => setShown(details ? null : rally.rallyId)}>
                {tm(details ? 'Einklappen' : 'Ansehen')}
              </button>
              {mine?.kickedAt !== undefined ? (
                <span className="ra-in is-out">{tm('Du wurdest aus dieser Rallye entfernt.')}</span>
              ) : mine ? (
                <span className="ra-in">✓ {tm(mine.auto ? 'Automatisch dabei' : 'Du bist dabei')}</span>
              ) : (
                <button type="button" className="ra-btn is-main" disabled={late || full} onClick={() => onJoin(rally)}>
                  {tm(full ? 'Rallye ist voll' : 'Beitreten')}
                </button>
              )}
            </footer>
          </article>
        );
      })}
    </>
  );
};
