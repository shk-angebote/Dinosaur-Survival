import React, { useEffect, useState } from 'react';
import type { AllianceDTO } from '../../shared/apiTypes';
import type { RallyTroopSnapshot } from '../../game/gameRuntime';
import { advanceConstruction, buildersInside, progressPct, remainingMs, soldierCount, type BuilderTroops } from '../../shared/allianceConstruction';
import { gameNow } from '../../game/gameClock';
import { tm } from '../../shared/mailI18n';

interface Props {
  myAlliance: AllianceDTO;
  canCancel: boolean;
  getTroopSnapshot: () => RallyTroopSnapshot;
  onSend: (troops: BuilderTroops) => Promise<{ ok: boolean; error?: string }>;
  onCancel: () => Promise<{ ok: boolean; error?: string }>;
  onJumpToTile: (x: number, y: number) => void;
}

const KINDS: Record<string, string> = {
  hq: 'Hauptstützpunkt',
  hq2: 'Zweites Hauptquartier',
  totem: 'Totempfahl',
  nest: 'Dodonest',
};
const UNITS: Array<{ key: keyof BuilderTroops; label: string }> = [
  { key: 'slinger', label: 'Steinschleuderer' },
  { key: 'clubman', label: 'Keulenschwinger' },
  { key: 'dinorider', label: 'Dinoreiter' },
];

const fmtTime = (ms: number) => {
  if (!Number.isFinite(ms)) return '–';
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : m > 0 ? `${m} min ${s % 60} s` : `${s} s`;
};

/** Laufende Baustelle der Allianz: Fortschritt, Soldaten, Truppen schicken, Abbrechen. */
export const ConstructionCard: React.FC<Props> = ({ myAlliance, canCancel, getTroopSnapshot, onSend, onCancel, onJumpToTile }) => {
  const c = myAlliance.construction;
  const [, setTick] = useState(0);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (!c) return null;

  const now = gameNow();
  const view = { ...c, builders: c.builders.map((b) => ({ ...b })) };
  advanceConstruction(view, now, c.speed || 1);
  const inside = buildersInside(view, now);
  const all = buildersInside(view, Infinity);
  const snap = getTroopSnapshot().available;
  const available: BuilderTroops = { slinger: snap.slinger, clubman: snap.clubber, dinorider: snap.rider };
  const free = c.capacity == null ? null : Math.max(0, c.capacity - soldierCount(all));

  const send = async () => {
    const troops: BuilderTroops = { slinger: 0, clubman: 0, dinorider: 0 };
    for (const u of UNITS) troops[u.key] = Math.max(0, Math.floor(Number(amounts[u.key]) || 0));
    setBusy(true);
    const res = await onSend(troops);
    setBusy(false);
    setMessage(res.ok ? { ok: true, text: tm('Soldaten sind unterwegs zur Baustelle.') } : { ok: false, text: tm(res.error || 'Soldaten konnten nicht geschickt werden.') });
    if (res.ok) setAmounts({});
  };

  return (
    <div className="ali-section alidash-struct-card">
      <div className="ali-section-head">
        <h3 className="ali-section-title">
          {tm('Baustelle')}: {tm(KINDS[c.kind] || c.kind)}
        </h3>
        <span className="ali-inline-meta mono">
          [{c.tileX}, {c.tileY}]
        </span>
      </div>
      <div className="alidash-struct-body">
        <div className="alidash-wh-bar" style={{ height: 10, background: 'rgba(255,255,255,0.12)', borderRadius: 6, overflow: 'hidden' }}>
          <div style={{ width: `${progressPct(view)}%`, height: '100%', background: '#4ade80' }} />
        </div>
        <p className="alidash-struct-desc">
          {progressPct(view)} % · {tm('noch')} {fmtTime(remainingMs(view, now, c.speed || 1))} · {tm('Soldaten vor Ort')}: {soldierCount(inside).toLocaleString('de-DE')} / {soldierCount(all).toLocaleString('de-DE')}
          {c.capacity != null ? ` (${tm('Höchstzahl')} ${c.capacity.toLocaleString('de-DE')})` : ''}
        </p>
        {c.builders.length > 0 && (
          <div className="alidash-totem-list">
            {c.builders.map((b, i) => (
              <div key={`${b.uid}-${i}`} className="alidash-totem-row">
                <div className="alidash-totem-info">
                  <strong>{b.name}</strong>
                  <span className="mono">
                    {soldierCount(b.troops).toLocaleString('de-DE')} · {b.arriveAt <= now ? tm('arbeitet') : `${tm('unterwegs')} ${fmtTime(b.arriveAt - now)}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
        {free !== 0 && (
          <div className="alidash-donate-row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
            {UNITS.map((u) => (
              <label key={u.key} style={{ display: 'flex', flexDirection: 'column', fontSize: 12 }}>
                {tm(u.label)} ({(available[u.key] || 0).toLocaleString('de-DE')})
                <input
                  type="number"
                  min={0}
                  max={available[u.key] || 0}
                  value={amounts[u.key] ?? ''}
                  onChange={(e) => setAmounts({ ...amounts, [u.key]: e.target.value })}
                  style={{ width: 96 }}
                />
              </label>
            ))}
            <button type="button" className="ali-btn-primary" disabled={busy} onClick={() => void send()}>
              {tm('Soldaten schicken')}
            </button>
          </div>
        )}
        {free === 0 && <p className="alidash-struct-desc">{tm('Die Baustelle ist voll.')}</p>}
        {message && <p className="alidash-struct-desc" style={{ color: message.ok ? '#4ade80' : '#f87171' }}>{message.text}</p>}
        <div className="ali-btn-group">
          <button type="button" className="ali-btn-subtle ali-btn-compact" onClick={() => onJumpToTile(c.tileX, c.tileY)}>
            {tm('Auf Karte zeigen')}
          </button>
          {canCancel && (
            <button
              type="button"
              className="ali-btn-danger-sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const res = await onCancel();
                setBusy(false);
                if (!res.ok) setMessage({ ok: false, text: tm(res.error || 'Baustelle konnte nicht abgebrochen werden.') });
              }}
            >
              {tm('Baustelle abbrechen')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
