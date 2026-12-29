import React from 'react';
import { MonthSheet } from './MonthSheet';
import { WeeklyGoalsList } from './WeeklyGoalsList';
import { getLanguage } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { formatCountdown, type CalendarEntry, type CalendarInput } from '../shared/eventCalendar';
import type { WeeklyView } from '../shared/weeklyRules';

interface EventCalendarViewProps {
  entries: CalendarEntry[];
  /** Eingaben für das Monatsblatt. */
  input: CalendarInput;
  nowMs: number;
  /** Wochenziele vom Server, null = noch nicht geladen oder nicht erreichbar. */
  weekly?: WeeklyView | null;
  /** Holt eine Belohnungsstufe ab. */
  onClaim?: (tier: number) => Promise<{ ok: boolean; error?: string }>;
}

export const ICON: Record<CalendarEntry['kind'], string> = { volcano: '🌋', boss: '🦖', market: '🛒', dodo: '🥚', week: '📅', fire_rain: '☄️', caves: '🦴', worldboss: '🦖' };

/** Wochentag in der Sprache des Spiels, Datum und Uhrzeit wie in allen anderen Fenstern. */
const whenLabel = (ts: number): string => {
  const at = new Date(ts);
  return `${at.toLocaleDateString(getLanguage(), { weekday: 'short' })}, ${at.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
};

/** Monatsblatt, Liste der nächsten Termine mit Restzeit und Wochenziele. Die Rechnung steckt in src/shared/eventCalendar.ts. */
export const EventCalendarView: React.FC<EventCalendarViewProps> = ({ entries, input, nowMs, weekly, onClaim }) => {
  return (
  <div className="volc-hud-body">
    <MonthSheet input={input} />
    <section style={{ marginTop: 16 }}>
      <h3 className="events-terr-title">{tm('Demnächst')}</h3>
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
    {weekly && (
      <div style={{ marginTop: 16 }}>
        <WeeklyGoalsList weekly={weekly} onClaim={onClaim} />
      </div>
    )}
  </div>
  );
};
