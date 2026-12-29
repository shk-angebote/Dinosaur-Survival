import React, { useState } from 'react';
import { getLanguage } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { eventsBetween, type CalendarInput, type DayEvent } from '../shared/eventCalendar';
import { ICON } from './EventCalendarView';

/** So viele Monate kann man vorausblättern. */
const MONTHS_AHEAD = 2;

const dayKey = (ts: number) => new Date(ts).toDateString();
const time = (ts: number) => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Monatsblatt: Montag bis Sonntag, Symbole an den Tagen mit Terminen, Antippen zeigt die Uhrzeiten. */
export const MonthSheet: React.FC<{ input: CalendarInput }> = ({ input }) => {
  const today = new Date(input.nowMs);
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const first = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const next = new Date(first.getFullYear(), first.getMonth() + 1, 1);
  const byDay = new Map<string, DayEvent[]>();
  for (const e of eventsBetween(input, first.getTime(), next.getTime())) {
    byDay.set(dayKey(e.at), [...(byDay.get(dayKey(e.at)) ?? []), e]);
  }
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const blanks = (first.getDay() + 6) % 7;
  const selected = picked ?? (offset === 0 ? dayKey(input.nowMs) : first.toDateString());
  const events = byDay.get(selected) ?? [];
  const turn = (step: number) => {
    setOffset(offset + step);
    setPicked(null);
  };
  return (
    <section className="cal-sheet">
      <div className="cal-head">
        <button type="button" aria-label={tm('Voriger Monat')} disabled={offset === 0} onClick={() => turn(-1)}>‹</button>
        <span>{first.toLocaleDateString(getLanguage(), { month: 'long', year: 'numeric' })}</span>
        <button type="button" aria-label={tm('Nächster Monat')} disabled={offset >= MONTHS_AHEAD} onClick={() => turn(1)}>›</button>
      </div>
      <div className="cal-grid">
        {/* 05.01.2026 war ein Montag */}
        {[5, 6, 7, 8, 9, 10, 11].map((d) => (
          <span key={d} className="cal-weekday">{new Date(2026, 0, d).toLocaleDateString(getLanguage(), { weekday: 'short' })}</span>
        ))}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} className="cal-day is-empty" />)}
        {Array.from({ length: days }, (_, i) => {
          const date = new Date(first.getFullYear(), first.getMonth(), i + 1);
          const key = date.toDateString();
          const past = offset === 0 && i + 1 < today.getDate();
          const icons = [...new Set((byDay.get(key) ?? []).map((e) => ICON[e.kind]))];
          return (
            <button
              key={key}
              type="button"
              className={`cal-day${past ? ' is-past' : ''}${key === dayKey(input.nowMs) ? ' is-today' : ''}${key === selected ? ' is-selected' : ''}`}
              aria-pressed={key === selected}
              onClick={() => setPicked(key)}
            >
              <span>{i + 1}</span>
              <span className="cal-icons" aria-hidden="true">{icons.map((icon) => <span key={icon}>{icon}</span>)}</span>
            </button>
          );
        })}
      </div>
      <div className="cal-detail">
        <strong>{new Date(selected).toLocaleDateString(getLanguage(), { weekday: 'long', day: 'numeric', month: 'long' })}</strong>
        {events.length === 0 ? (
          <p className="events-terr-sub">{tm('An diesem Tag ist nichts geplant.')}</p>
        ) : (
          <ul>
            {events.map((e) => (
              <li key={`${e.title}${e.at}`}>
                <span className="mono">{e.at <= input.nowMs ? tm('Jetzt') : time(e.at)}</span>
                <span aria-hidden="true">{ICON[e.kind]}</span>
                <span>{tm(e.title)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="events-terr-sub">{tm('Jeden Tag: Glutregen und Marktplatz-Reset')}</p>
      </div>
    </section>
  );
};
