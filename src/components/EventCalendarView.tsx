import React, { useState } from 'react';
import { getLanguage } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { formatCountdown, type CalendarEntry } from '../shared/eventCalendar';
import type { WeeklyView } from '../shared/weeklyRules';

interface EventCalendarViewProps {
  entries: CalendarEntry[];
  nowMs: number;
  /** Wochenziele vom Server, null = noch nicht geladen oder nicht erreichbar. */
  weekly?: WeeklyView | null;
  /** Holt eine Belohnungsstufe ab. */
  onClaim?: (tier: number) => Promise<{ ok: boolean; error?: string }>;
}

const ICON: Record<CalendarEntry['kind'], string> = { volcano: '🌋', boss: '🦖', market: '🛒', dodo: '🥚', week: '📅', fire_rain: '☄️', caves: '🦴', worldboss: '🦖' };

/** Wochentag in der Sprache des Spiels, Datum und Uhrzeit wie in allen anderen Fenstern. */
const whenLabel = (ts: number): string => {
  const at = new Date(ts);
  return `${at.toLocaleDateString(getLanguage(), { weekday: 'short' })}, ${at.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
};

/** Liste der nächsten Termine mit Restzeit. Die Rechnung steckt in src/shared/eventCalendar.ts. */
export const EventCalendarView: React.FC<EventCalendarViewProps> = ({ entries, nowMs, weekly, onClaim }) => {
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
  <div className="volc-hud-body">
    {weekly && (
      <section style={{ marginBottom: 16 }}>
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
              ...(r.items.goldenBones ? [`${r.items.goldenBones} ${tm('Goldene Knochen')}`] : []),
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
    )}
    <section>
      <h3 className="events-terr-title">{tm('Eventkalender')}</h3>
      <p className="events-terr-sub">{tm('Die nächsten Termine auf einen Blick. Zeiten in deiner Ortszeit.')}</p>
      {entries.length === 0 ? (
        <p className="events-terr-sub">{tm('Keine Termine bekannt.')}</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 8 }}>
          {entries.map((e) => (
            <li
              key={e.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '9px 11px',
                borderRadius: 10,
                border: `1px solid ${e.status === 'live' ? 'rgba(74,222,128,0.6)' : e.status === 'ready' ? 'rgba(251,191,36,0.6)' : 'rgba(255,255,255,0.12)'}`,
                background: e.status === 'live' ? 'rgba(74,222,128,0.08)' : 'rgba(255,255,255,0.03)',
              }}
            >
              <span aria-hidden="true" style={{ fontSize: 22 }}>{ICON[e.kind]}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 700 }}>{tm(e.title)}</span>
                {e.kind === 'worldboss' && (
                  <button type="button" className="wboss-open" onClick={() => window.dispatchEvent(new CustomEvent('ashvale:worldboss'))}>
                    {tm('Öffnen')}
                  </button>
                )}
                {e.at != null && e.status !== 'live' && (
                  <span style={{ display: 'block', fontSize: 11, opacity: 0.7 }}>{whenLabel(e.at)}</span>
                )}
              </span>
              <span className="mono" style={{ fontWeight: 800, textAlign: 'right' }}>
                {e.status === 'ready'
                  ? tm('Jetzt')
                  : e.at != null
                  ? `${e.status === 'live' ? tm('noch') : tm('in')} ${formatCountdown(e.at - nowMs)}`
                  : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  </div>
  );
};
