/** Rallye-Tempo an der laufenden Rallye: nur für den Starter, je Weg einmal. Geprüft und gebucht wird auf dem Server. */
import React, { useState } from 'react';
import { stableCommand } from '../game/companionStore';
import type { RallyTroopSnapshot } from '../game/gameRuntime';
import { tm } from '../shared/mailI18n';
import type { RallyDTO } from '../shared/rallyEngine';
import { rallyLeg } from '../shared/rallyJoin';

interface Props {
  rally: RallyDTO;
  playerId: string;
  nowMs: number;
  boosts: RallyTroopSnapshot['rallyBoosts'];
}

export const RallyBoostButtons: React.FC<Props> = ({ rally, playerId, nowMs, boosts }) => {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ leg: string; text: string } | null>(null);
  const now = rallyLeg(rally, nowMs);
  const usable = rally.leaderId === playerId && now && !rally.boosted?.[now.leg] ? boosts.filter((b) => b.have > 0) : [];
  const shown = note && note.leg === now?.leg ? note.text : null; // der Hinweis gilt nur für diesen Weg
  if (!now || (!usable.length && !shown)) return null;
  const use = async (itemId: string) => {
    setBusy(true);
    try {
      const resp = await stableCommand({ type: 'rally_boost', itemId, expeditionId: rally.rallyId });
      setNote({ leg: now.leg, text: resp.ok ? 'Rallye beschleunigt!' : resp.error ?? 'Der Server hat die Aktion abgelehnt.' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {shown && <span role="status" className="text-xs font-semibold text-amber-200">{tm(shown)}</span>}
      {usable.map((b) => (
        <button
          key={b.id}
          type="button"
          disabled={busy}
          aria-label={tm(`Rallye-Tempo ${b.pct} %`)}
          data-rally-boost={b.id}
          onClick={() => void use(b.id)}
          className="whitespace-nowrap rounded-lg border border-fuchsia-500/45 bg-fuchsia-950/50 px-3 py-1.5 text-xs font-bold text-fuchsia-200 transition hover:border-fuchsia-400 disabled:opacity-45"
        >
          ⚡ {b.pct} % ({b.have})
        </button>
      ))}
    </>
  );
};
