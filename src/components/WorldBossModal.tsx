/**
 * Weltboss-Fenster. Zeigt nur an, was der Spielserver berechnet hat.
 * Geöffnet wird es über den T-Rex auf der Weltkarte oder über den Eventkalender (Ereignis "ashvale:worldboss").
 */
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { gameNow } from '../game/gameClock';
import type { WorldBossViewDTO } from '../shared/apiTypes';
import { formatCountdown } from '../shared/eventCalendar';
import { getHeroDisplayName } from '../shared/i18n';
import { getTroopDisplayMeta } from '../shared/i18nBuildingsAndUnits';
import { tm } from '../shared/mailI18n';
import { CompanionRow } from './CompanionRow';

const TROOPS = ['slinger', 'clubman', 'dinorider'] as const;
const num = (n: number) => Math.round(n).toLocaleString('de-DE');

export const WorldBossModal: React.FC<{ started: boolean }> = ({ started }) => {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<WorldBossViewDTO | null>(null);
  const [now, setNow] = useState(() => gameNow());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await window.DinoMultiplayer?.getWorldBoss();
    if (!res?.ok) return;
    setView(res);
    // Die Weltkarte zeigt den T-Rex nur, solange der Server ihn meldet
    window.AshvaleWorldBoss = { open: res.enabled && res.open, enabled: res.enabled, startsAt: res.startsAt, endsAt: res.endsAt };
  }, []);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener('ashvale:worldboss', show);
    return () => window.removeEventListener('ashvale:worldboss', show);
  }, []);

  useEffect(() => {
    if (!started) return;
    void load();
    const id = window.setInterval(() => void load(), open ? 5000 : 60_000);
    const changed = () => void load();
    window.addEventListener('ashvale:worldboss-times', changed);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('ashvale:worldboss-times', changed);
    };
  }, [started, open, load]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const id = window.setInterval(() => setNow(gameNow()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  const host = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.phone-shell');
  if (!started || !open || !host) return null;

  const attack = async () => {
    setBusy(true);
    setError(null);
    const res = await window.DinoMultiplayer?.attackWorldBoss();
    if (!res?.ok) setError(tm(res?.error ?? 'Angriff nicht möglich.'));
    await load();
    setBusy(false);
  };

  const boss = view?.boss ?? null;
  const squad = view?.squad ?? null;
  const squadSize = squad ? TROOPS.reduce((a, k) => a + squad.troops[k], 0) : 0;
  const live = Boolean(view?.enabled && view.open);
  const hpLeft = boss ? Math.max(0, boss.hp - boss.total) : 0;
  const away = view?.marches.find((m) => m.status === 'outbound');

  return createPortal(
    <div className="events-modal-backdrop" role="dialog" aria-modal="true" aria-label={tm('Weltboss')} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <aside className="events-modal">
        <div className="volc-hud-header">
          <div className="volc-hud-heading-block">
            <h2 className="volc-hud-title">🦖 {tm('Weltboss')}</h2>
            <p className="volc-hud-meta">
              <span>{view ? (live ? `${tm('noch')} ${formatCountdown(view.endsAt - now)}` : view.enabled ? `${tm('in')} ${formatCountdown(view.startsAt - now)}` : tm('Der Weltboss ist gerade abgeschaltet.')) : ''}</span>
            </p>
          </div>
          <div className="volc-hud-head-actions">
            <button type="button" className="volc-hud-icon-btn" aria-label={tm('Schließen')} onClick={() => setOpen(false)}>✕</button>
          </div>
        </div>

        <div className="wboss-body">
          <p className="wboss-hint">{tm('Jedes Wochenende kämpfen alle gemeinsam gegen denselben T-Rex. Niemand fällt, ein Teil des Trupps kommt verwundet heim. Belohnungen kommen nach dem Ende per Post.')}</p>

          {boss && (
            <>
              <div className="wboss-hp" role="progressbar" aria-valuemin={0} aria-valuemax={boss.hp} aria-valuenow={hpLeft} aria-label={tm('Lebenspunkte')}>
                <div style={{ width: `${Math.round((hpLeft / boss.hp) * 100)}%` }} />
              </div>
              <p className="wboss-line mono">{boss.defeated ? tm('Besiegt!') : `${num(hpLeft)} / ${num(boss.hp)}`}</p>
            </>
          )}

          {live && view && (
            <div className="wboss-attack">
              <p className="wboss-line">{tm(`Noch ${view.attacksLeft} Angriffe`)} · {tm(`Dein Schaden: ${num(boss?.own ?? 0)}`)}</p>
              {!view.unlocked ? (
                <p className="wboss-line">{tm(`Dein Signalfeuer muss mindestens Stufe ${view.minBonfire} sein.`)}</p>
              ) : (
                squad && (
                  <p className="wboss-squad">
                    {tm('Dein Trupp:')}{' '}
                    {[
                      ...squad.heroIds.map((id) => getHeroDisplayName({ id, name: id })),
                      ...TROOPS.filter((k) => squad.troops[k] > 0).map((k) => `${num(squad.troops[k])} ${getTroopDisplayMeta(k).name}`),
                    ].join(', ') || tm('niemand frei')}
                  </p>
                )
              )}
              {view.unlocked && <CompanionRow use="boss" />}
              {away && <p className="wboss-line">{tm('Dein Trupp ist unterwegs:')} <span className="mono">{formatCountdown(away.arrivesAt - now)}</span></p>}
              <button type="button" className="btn-primary wboss-btn" disabled={busy || !view.unlocked || view.attacksLeft < 1 || squadSize < 1} onClick={() => void attack()}>
                {tm('Angreifen')}
              </button>
              {error && <p className="wboss-error">{error}</p>}
            </div>
          )}

          {boss && (
            <>
              <h3 className="events-terr-title">{tm('Schadensliste')}</h3>
              <ol className="rank-list wboss-list">
                {boss.ranking.length === 0 ? (
                  <li className="rank-state">{tm('Noch hat niemand angegriffen.')}</li>
                ) : (
                  boss.ranking.map((r) => (
                    <li key={r.place} className={`rank-row${r.own ? ' is-self' : ''}`}>
                      <span className="rank-pos mono">{r.place}.</span>
                      <span className="rank-name" data-no-i18n>{r.name}</span>
                      <span className="rank-value mono">{num(r.damage)}</span>
                    </li>
                  ))
                )}
              </ol>
            </>
          )}
        </div>
      </aside>
    </div>,
    host
  );
};
