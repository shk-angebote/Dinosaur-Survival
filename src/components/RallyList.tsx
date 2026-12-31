/** Liste der sammelnden Rallyes hinter dem Rallye-Knopf (RallyAlert.tsx). Reine Anzeige. */
import React, { useState } from 'react';
import { rallyPowerNow } from '../game/rallyView';
import { getHeroDisplayName } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { formatRallyCountdown, type RallyDTO, type RallyParticipantDTO } from '../shared/rallyEngine';
import { isLateJoiner, joinerArrivesAt } from '../shared/rallyJoin';
import { renderTargetIcon } from './RallyCards';

const num = (n: number) => Math.round(n).toLocaleString('de-DE');

/** Rallyes, denen man noch beitreten kann, die am ehesten losziehende zuerst. */
export const gatheringRallies = (rallies: readonly RallyDTO[], nowMs: number): RallyDTO[] =>
  rallies.filter((r) => r.status === 'gathering' && nowMs < r.gatherEndsAt).sort((a, b) => a.gatherEndsAt - b.gatherEndsAt);

function arrival(rally: RallyDTO, p: RallyParticipantDTO, nowMs: number): { text: string; tone: string } {
  if (isLateJoiner(rally, p)) return { text: tm('Kommt zu spät'), tone: 'is-bad' };
  const left = joinerArrivesAt(p) - nowMs;
  return left > 0 ? { text: `${tm('Unterwegs')} ${formatRallyCountdown(left)}`, tone: 'is-away' } : { text: tm('Angekommen'), tone: 'is-good' };
}

const Member: React.FC<{ rally: RallyDTO; p: RallyParticipantDTO; nowMs: number }> = ({ rally, p, nowMs }) => {
  const state = arrival(rally, p, nowMs);
  return (
    <li className="ra-member">
      <div>
        <b data-no-i18n>{p.name}</b>
        <span className={`ra-state ${state.tone}`}>{state.text}</span>
      </div>
      <div>
        <span>{p.heroIds?.length ? p.heroIds.map((id, i) => getHeroDisplayName({ id, name: p.heroNames?.[i] ?? id })).join(', ') : tm('Ohne Helden')}</span>
        <span className="ra-num">{tm(`${num(p.totalTroops)} Soldaten`)}</span>
      </div>
    </li>
  );
};

export const RallyList: React.FC<{
  rallies: RallyDTO[];
  playerId: string;
  nowMs: number;
  /** Weg vom eigenen Dorf zum Starter. */
  travelMs: (rally: RallyDTO) => number | undefined;
  onJoin: (rally: RallyDTO) => void;
}> = ({ rallies, playerId, nowMs, travelMs, onJoin }) => {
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
              <div><dt>{tm('Teilnehmer')}</dt><dd>{rally.participants.length}</dd></div>
              {!mine && way !== undefined && <div><dt>{tm('Dein Weg zum Starter')}</dt><dd>{formatRallyCountdown(way)}</dd></div>}
            </dl>
            {details && <ul>{rally.participants.map((p) => <Member key={p.playerId} rally={rally} p={p} nowMs={nowMs} />)}</ul>}
            {late && <p className="ra-late">{tm('Du würdest erst nach der Sammelzeit ankommen.')}</p>}
            <footer>
              <button type="button" className="ra-btn" aria-expanded={details} onClick={() => setShown(details ? null : rally.rallyId)}>
                {tm(details ? 'Einklappen' : 'Ansehen')}
              </button>
              {mine ? (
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
