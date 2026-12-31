/** Autobeitritt zu Rallyes: Knopf mit Stand und Einstellfenster. Regeln: shared/rallyAuto.ts, beigetreten wird auf dem Server. */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { gameNow } from '../game/gameClock';
import { RALLY_AUTO_EVENT, rallyAutoView, sendRallyAuto } from '../game/rallyAutoStore';
import { formatCountdown } from '../shared/eventCalendar';
import { tm } from '../shared/mailI18n';
import { RALLY_AUTO_KEEP, rallyAutoOn, type RallyAutoDTO } from '../shared/rallyAuto';

/** Das Formular ohne Fensterrahmen, reine Anzeige. */
export const RallyAutoForm: React.FC<{ value: RallyAutoDTO; slots: number; onChange: (next: RallyAutoDTO) => void }> = ({ value, slots, onChange }) => {
  const set = (part: Partial<RallyAutoDTO>) => onChange({ ...value, ...part });
  const check = (key: 'boss' | 'dodo' | 'heroes', title: string, note: string) => (
    <label className="ra-check">
      <input type="checkbox" checked={value[key]} onChange={(e) => set({ [key]: e.target.checked })} />
      <span><b>{tm(title)}</b><small>{tm(note)}</small></span>
    </label>
  );
  return (
    <>
      <p className="ra-text">{tm('Deine Trupps gehen von allein zu Rallyes deiner Allianz, auch wenn das Spiel geschlossen ist. Wer selbst beitreten will, hat 20 Sekunden Vorsprung.')}</p>
      <fieldset>
        <legend>{tm('Welche Rallyes?')}</legend>
        {check('boss', 'Boss-Dinos', 'Nur wenn die Rallye stark genug ist. Auch bei einem Sieg gibt es Verwundete und Gefallene.')}
        {check('dodo', 'Dodo-Jagd', 'Hier wird höchstens jemand verwundet.')}
        <p className="ra-text">{tm('Nie automatisch: Vulkan, Dinonester und Dino-Höhlen.')}</p>
      </fieldset>
      <fieldset>
        <legend>{tm('Trupps gleichzeitig')}</legend>
        <div className="ra-choice">
          {Array.from({ length: slots }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" aria-pressed={value.maxSquads === n} onClick={() => set({ maxSquads: n })}>{n}</button>
          ))}
        </div>
        <p className="ra-text">{tm('Jeder Trupp belegt einen Marschplatz. Mehr Plätze gibt es mit dem Signalfeuer.')}</p>
      </fieldset>
      <fieldset>
        <legend>{tm('Soldaten, die zu Hause bleiben')}</legend>
        <div className="ra-choice">
          {RALLY_AUTO_KEEP.map((k) => (
            <button key={k} type="button" aria-pressed={value.keepPct === k} onClick={() => set({ keepPct: k })}>{k} %</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{tm('Helden')}</legend>
        {check('heroes', 'Helden mitschicken', 'Die stärksten freien Helden gehen mit. Ohne Helden ist der Trupp viel kleiner.')}
      </fieldset>
    </>
  );
};

export const RallyAutoButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(rallyAutoView);
  const [draft, setDraft] = useState<RallyAutoDTO>(view.settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => gameNow());

  useEffect(() => {
    const refresh = () => {
      setView(rallyAutoView());
      setNow(gameNow());
    };
    refresh();
    window.addEventListener(RALLY_AUTO_EVENT, refresh);
    const id = window.setInterval(refresh, 5000);
    return () => {
      window.removeEventListener(RALLY_AUTO_EVENT, refresh);
      window.clearInterval(id);
    };
  }, []);

  const on = rallyAutoOn(view.settings, now);
  const show = () => {
    const fresh = rallyAutoView();
    setView(fresh);
    setDraft(fresh.settings);
    setError(null);
    setOpen(true);
  };
  const send = async (turnOn: boolean) => {
    setBusy(true);
    setError(null);
    const res = await sendRallyAuto(turnOn, draft);
    setBusy(false);
    if (res.ok) setOpen(false);
    else setError(tm(res.error ?? 'Server nicht erreichbar.'));
  };
  const state = on ? `${tm('Läuft noch')} ${formatCountdown(view.settings.until - now)}` : tm('Ausgeschaltet');

  return (
    <>
      <button type="button" className={`ra-btn ra-auto${on ? ' is-on' : ''}`} onClick={show}>
        <b>{tm('Autobeitritt')}</b>
        <span>{state}</span>
      </button>
      {open &&
        createPortal(
          <div className="ra-backdrop is-top" role="dialog" aria-modal="true" aria-label={tm('Autobeitritt')} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
            <section className="ra ui-window">
              <div className="ra-head">
                <h3>{tm('Autobeitritt')}</h3>
                <button type="button" className="ui-close" aria-label={tm('Schließen')} onClick={() => setOpen(false)}>✕</button>
              </div>
              <div className="ra-body ra-form">
                <p className={`ra-status${on ? ' is-on' : ''}`}>{state}</p>
                <RallyAutoForm value={draft} slots={view.slots} onChange={setDraft} />
              </div>
              <div className="ra-foot">
                {error && <p className="ra-late" role="alert">{error}</p>}
                <div className={on ? 'ra-two' : ''}>
                  {on && <button type="button" className="ra-btn" disabled={busy} onClick={() => void send(false)}>{tm('Ausschalten')}</button>}
                  <button type="button" className="ra-btn is-main is-wide" disabled={busy || (!draft.boss && !draft.dodo)} onClick={() => void send(true)}>
                    {tm(on ? 'Neu für 8 Stunden' : 'Für 8 Stunden einschalten')}
                  </button>
                </div>
              </div>
            </section>
          </div>,
          document.body
        )}
    </>
  );
};
