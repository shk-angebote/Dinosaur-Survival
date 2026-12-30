import React, { useState } from 'react';
import { tm } from '../shared/mailI18n';
import type { WeeklyView } from '../shared/weeklyRules';
import { WEEKLY_SUPPLY } from '../shared/companionRules';
import { getInventoryItemDisplay } from '../shared/i18n';
import { lootList } from '../game/lootList';
import { stableSupplyList } from '../game/companionStore';

interface WeeklyGoalsListProps {
  weekly: WeeklyView;
  /** Holt eine Belohnungsstufe ab. */
  onClaim?: (tier: number) => Promise<{ ok: boolean; error?: string }>;
}

/** Wochenziele mit Belohnungen, im Kalender und in der Pfeil-Leiste am linken Rand. */
export const WeeklyGoalsList: React.FC<WeeklyGoalsListProps> = ({ weekly, onClaim }) => {
  const [busyTier, setBusyTier] = useState<number | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const claim = async (tier: number) => {
    if (!onClaim) return;
    setBusyTier(tier);
    setClaimError(null);
    try {
      const r = await onClaim(tier);
      if (!r.ok) setClaimError(r.error ?? tm('Abholen nicht möglich.'));
    } finally {
      setBusyTier(null);
    }
  };
  return (
      <section>
        <h3 className="events-terr-title">
          {tm('Wochenziele')} · {weekly.points}/{weekly.goals.length} {tm('Ziele erledigt')}
        </h3>
        <p className="events-terr-sub">{tm('Der Server zählt mit. Neue Woche jeden Montag um 00:00 Uhr Weltzeit.')}</p>
        <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 8 }}>
          {weekly.goals.map((g) => (
            <li
              key={g.id}
              style={{
                padding: '8px 11px',
                borderRadius: 10,
                border: `1px solid ${g.done ? 'rgba(74,222,128,0.6)' : 'rgba(255,255,255,0.12)'}`,
                background: g.done ? 'rgba(74,222,128,0.08)' : 'rgba(255,255,255,0.03)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontWeight: 700 }}>
                <span>{g.done ? '✓ ' : ''}{tm(g.text)}</span>
                <span className="mono">{g.progress}/{g.target}</span>
              </div>
              <div style={{ height: 6, marginTop: 6, borderRadius: 3, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.round((g.progress / g.target) * 100)}%`, background: g.done ? '#4ade80' : '#fbbf24' }} />
              </div>
            </li>
          ))}
        </ul>
        <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
          {weekly.tiers.map((t) => {
            const r = t.reward;
            const parts = [
              `${r.resources.meat.toLocaleString('de-DE')} ${tm('Fleisch')}`,
              `${r.resources.wood.toLocaleString('de-DE')} ${tm('Holz')}`,
              `${r.resources.stone.toLocaleString('de-DE')} ${tm('Stein')}`,
              `${r.resources.fur.toLocaleString('de-DE')} ${tm('Fell')}`,
              ...(r.sapphires ? [`${r.sapphires.toLocaleString('de-DE')} ${tm('Saphire')}`] : []),
              ...lootList(r.items, (id) => getInventoryItemDisplay({ id }).name),
              ...stableSupplyList(WEEKLY_SUPPLY[t.index] ?? {}),
            ];
            return (
              <div
                key={t.index}
                style={{
                  padding: '8px 11px',
                  borderRadius: 10,
                  border: `1px solid ${t.unlocked && !t.claimed ? 'rgba(251,191,36,0.7)' : 'rgba(255,255,255,0.12)'}`,
                  background: 'rgba(255,255,255,0.03)',
                  opacity: t.claimed ? 0.6 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                  <strong>{tm('Belohnung')} {t.index + 1} · {t.points} {tm('Ziele')}</strong>
                  <button
                    type="button"
                    disabled={!t.unlocked || t.claimed || busyTier !== null}
                    onClick={() => void claim(t.index)}
                    style={{ padding: '5px 12px', borderRadius: 8, border: 0, fontWeight: 800, cursor: t.unlocked && !t.claimed ? 'pointer' : 'default', background: t.unlocked && !t.claimed ? '#f59e0b' : 'rgba(255,255,255,0.15)', color: t.unlocked && !t.claimed ? '#1b130e' : 'inherit' }}
                  >
                    {t.claimed ? tm('Abgeholt') : t.unlocked ? tm('Abholen') : tm('Gesperrt')}
                  </button>
                </div>
                <div style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }}>{parts.join(' · ')}</div>
              </div>
            );
          })}
        </div>
        {claimError && <p className="events-terr-sub" style={{ color: '#f87171' }}>{claimError}</p>}
      </section>
  );
};
