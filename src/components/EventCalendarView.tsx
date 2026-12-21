import React from 'react';
import { tm } from '../shared/mailI18n';
import { formatCountdown, type CalendarEntry } from '../shared/eventCalendar';

interface EventCalendarViewProps {
  entries: CalendarEntry[];
  nowMs: number;
}

const ICON: Record<CalendarEntry['kind'], string> = { volcano: '🌋', boss: '🦖', market: '🛒', dodo: '🥚' };

const whenLabel = (ts: number): string =>
  new Date(ts).toLocaleString(undefined, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Liste der nächsten Termine mit Restzeit. Die Rechnung steckt in src/shared/eventCalendar.ts. */
export const EventCalendarView: React.FC<EventCalendarViewProps> = ({ entries, nowMs }) => (
  <div className="volc-hud-body">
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
