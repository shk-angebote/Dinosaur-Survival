/**
 * Fenster des eigenen Dodonests: Übersicht, Startzeit, Belohnungen, Ausbau und Abbau.
 * Öffnet sich beim Antippen des Nests auf der Weltkarte oder aus dem Allianz-Fenster (Ereignis OPEN_DODO_NEST_EVENT).
 * Verbindlich prüft der Server; die Regeln stehen in src/shared/dodoPlan.ts.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { OPEN_DODO_NEST_EVENT, nestClock, nestCountdown } from '../game/dodoNestView';
import { gameNow } from '../game/gameClock';
import { formatSettlementShareMessage } from '../game/worldHuntAndCombat';
import { useMultiplayer } from '../hooks/useMultiplayer';
import { ALLIANCE_RESOURCE_LABELS, canBuildAllianceStructure, hasWarehouseResources } from '../shared/allianceConfig';
import { garrisonInside, soldierCount } from '../shared/allianceConstruction';
import type { AllianceRank } from '../shared/apiTypes';
import { dodoSupply } from '../shared/companionRules';
import { DODO_REWARD, dodoPersonalReward, dodoPhase, dodoRanking, dodoRewardRows, dodoTarget, ownDodoRally } from '../shared/dodoEvent';
import { DODO_NEST_MAX_LEVEL, dodoNestUpgradeCost } from '../shared/dodoNest';
import { DODO_PLAN, checkDodoPlan, earliestDodoStart, nestDismantleRefund } from '../shared/dodoPlan';
import { getLanguage } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import type { RallyDTO, RallyTargetDTO } from '../shared/rallyEngine';
import { structureHpMax, structureHpNow } from '../shared/structureSiege';
import { companionView } from '../game/companionStore';
import { DamageRankList } from './DamageRankList';
import { RewardTiles } from './RewardTiles';
import { readBookmarks, writeBookmarks } from './WorldPlayerTargetModal';

type View = 'home' | 'plan' | 'rewards' | 'upgrade' | 'dismantle';
type Result = { ok: boolean; error?: string };

const DAY = 86_400_000;
const STEP = DODO_PLAN.stepMinutes * 60_000;
const RES = ['meat', 'wood', 'stone', 'fur'] as const;
const num = (n: number) => Math.round(n).toLocaleString('de-DE');
const two = (n: number) => String(n).padStart(2, '0');
const resText = (r: Partial<Record<(typeof RES)[number], number>>) => RES.map((k) => `${num(r[k] ?? 0)} ${ALLIANCE_RESOURCE_LABELS[k]}`).join(' · ');
const day = (ms: number, utc: boolean) =>
  new Date(ms).toLocaleDateString(getLanguage(), { weekday: 'short', day: '2-digit', month: '2-digit', ...(utc ? { timeZone: 'UTC' } : {}) });
const clock = (ms: number, utc: boolean) => {
  const d = new Date(ms);
  return utc ? `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : `${two(d.getHours())}:${two(d.getMinutes())}`;
};
const TITLES: Record<View, string> = { home: 'Dodonest', plan: 'Dodo-Jagd aktivieren', rewards: 'Schadensbelohnungen', upgrade: 'Ausbauen', dismantle: 'Dodonest abbauen' };

const DodoPicture: React.FC<{ big?: boolean }> = ({ big }) => (
  <svg className={`dn-bird${big ? ' is-big' : ''}`} viewBox="0 0 130 120" aria-hidden="true">
    <ellipse cx="62" cy="106" rx="50" ry="11" fill="#5b3a1e" />
    <path d="M14 102q48 18 96 0M20 109q42 12 84 0M24 97q38 12 76 0" fill="none" stroke="#a87442" strokeWidth="3" strokeLinecap="round" />
    <ellipse cx="88" cy="97" rx="9" ry="11" fill="#f3e3c3" />
    <path d="M46 84v18M62 86v16" stroke="#e0b43a" strokeWidth="5" strokeLinecap="round" />
    <path d="M14 56q-8-14 4-20q-1 9 6 11q-3-11 7-14q-1 10 6 14z" fill="#d8cbb4" />
    <path d="M18 62c0-20 20-28 38-24c8 2 12-2 13-10c1-14 11-22 22-20c12 2 17 12 14 22c-3 9-11 12-14 20c-3 9 0 18-8 28c-9 11-26 13-41 9c-14-3-24-12-24-25z" fill="#8b7d6b" />
    <path d="M30 62c8-10 24-10 32-2c-4 14-20 20-30 14c-4-3-5-8-2-12z" fill="#6c5f50" />
    <path d="M38 68q8 3 16-3M40 74q6 1 11-3" fill="none" stroke="#a99a85" strokeWidth="2" strokeLinecap="round" />
    <path d="M98 14c12-1 25 6 26 17c1 7-5 10-9 7c-1-6-9-7-18-6c-6-5-5-14 1-18z" fill="#e0b43a" />
    <path d="M98 26q12-1 20 6" fill="none" stroke="#8f6a17" strokeWidth="2" strokeLinecap="round" />
    <circle cx="90" cy="21" r="4.5" fill="#fff4e0" />
    <circle cx="91" cy="21" r="2.3" fill="#1b130e" />
  </svg>
);

export const DodoNestModal: React.FC<{
  started: boolean;
  bonfireLevel: number;
  rallies: RallyDTO[];
  onStartRally: (target: RallyTargetDTO) => void;
  onOpenGarrison: () => void;
}> = ({ started, bonfireLevel, rallies, onStartRally, onOpenGarrison }) => {
  const { session, myAlliance: alliance, sendChat, sendAllianceChat, upgradeAllianceNest, startAllianceDodo, planAllianceDodo, dismantleAllianceNest } = useMultiplayer();
  const [view, setView] = useState<View | null>(null);
  const [nowMs, setNowMs] = useState(() => gameNow());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [panel, setPanel] = useState<'info' | 'share' | null>(null);
  const [marked, setMarked] = useState(false);
  const [startAt, setStartAt] = useState(0);
  const [repeat, setRepeat] = useState(false);
  const [tab, setTab] = useState<'rank' | 'mine'>('rank');

  const nest = alliance?.nest ?? null;
  const markId = `nest:${alliance?.allianceId ?? ''}`;
  const open = started && view !== null && Boolean(alliance && nest);

  const go = (next: View) => {
    setNote(null);
    setPanel(null);
    if (next === 'plan' && alliance) {
      const now = gameNow();
      const plan = alliance.dodoPlan;
      setStartAt(plan && plan.startAt > now ? plan.startAt : Math.ceil((earliestDodoStart(alliance, now) + 60_000) / STEP) * STEP);
      setRepeat(plan?.repeat ?? false);
    }
    if (next === 'rewards') setTab('rank');
    setView(next);
  };

  useEffect(() => {
    const onOpen = (e: Event) => {
      setNowMs(gameNow());
      setMarked(Boolean(readBookmarks()[markId]));
      go((e as CustomEvent<View | null>).detail ?? 'home');
    };
    window.addEventListener(OPEN_DODO_NEST_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_DODO_NEST_EVENT, onOpen);
  });
  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowMs(gameNow()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  const earliest = alliance ? earliestDodoStart(alliance, nowMs) : 0;
  const firstDay = Math.floor(Math.min(earliest, startAt || earliest) / DAY) * DAY;
  const days = useMemo(() => Array.from({ length: DODO_PLAN.maxAheadMs / DAY + 1 }, (_, i) => firstDay + i * DAY), [firstDay]);

  const host = document.querySelector('.phone-shell');
  if (!open || !view || !alliance || !nest || !host) return null;

  const close = () => setView(null);
  const myUid = session?.uid ?? '';
  const rank = (alliance.members.find((m) => m.uid === myUid)?.rank ?? 1) as AllianceRank;
  const leads = canBuildAllianceStructure(rank);
  const { phase } = dodoPhase(alliance, nowMs);
  const count = nestCountdown(alliance, nowMs);
  const plan = alliance.dodoPlan && alliance.dodoPlan.startAt > nowMs ? alliance.dodoPlan : null;
  const level = alliance.dodo?.level ?? 1;
  const own = ownDodoRally(rallies, myUid, nowMs);
  const hpMax = structureHpMax('nest');
  const soldiers = soldierCount(garrisonInside(nest, nowMs));
  const hp = structureHpNow(nest, 'nest', soldiers, nowMs);
  const upCost = dodoNestUpgradeCost(nest.level);

  const run = async (action: () => Promise<Result>, okText: string, next: View | null = view) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const res = await action();
    setBusy(false);
    if (res.ok) setView(next);
    setNote({ ok: res.ok, text: tm(res.ok ? okText : res.error || 'Der Server ist nicht erreichbar.') });
  };
  const toggleMark = () => {
    const map = readBookmarks();
    if (map[markId]) delete map[markId];
    else map[markId] = { uid: markId, playerName: 'Dodonest', allianceTag: alliance.tag, x: nest.tileX, y: nest.tileY, savedAt: gameNow() };
    writeBookmarks(map);
    setMarked(Boolean(map[markId]));
    setNote({ ok: true, text: tm(map[markId] ? `Lesezeichen für [X:${nest.tileX} Y:${nest.tileY}] gespeichert.` : 'Lesezeichen entfernt.') });
  };
  const share = (world: boolean) => {
    const text = formatSettlementShareMessage({ tileX: nest.tileX, tileY: nest.tileY, playerName: tm('Dodonest'), allianceTag: alliance.tag } as Parameters<typeof formatSettlementShareMessage>[0]);
    setPanel(null);
    void run(() => (world ? sendChat(text, bonfireLevel) : sendAllianceChat(text)), world ? 'Koordinaten im Welt-Chat geteilt.' : 'Koordinaten im Allianz-Chat geteilt.');
  };

  const home = () => (
    <>
      <div className="dn-top">
        <DodoPicture />
        <div className="dn-facts">
          <b data-no-i18n>{`[${alliance.tag}] ${alliance.name}`}</b>
          <span className="mono">{`X:${nest.tileX} Y:${nest.tileY}`}</span>
          <span>{`${tm('Stufe')} ${nest.level}/${DODO_NEST_MAX_LEVEL}`}</span>
          <span>{`${tm('Dodo-Stufe')} ${level}`}</span>
        </div>
      </div>
      {panel === 'info' && (
        <p className="ra-text">
          {tm('Das Dodonest ist die Heimat der Dodo-Jagd. Es steht im Allianzgebiet und kann wie andere Bauwerke angegriffen und verteidigt werden.')}{' '}
          {tm('Greift den Dodo am Dodonest gemeinsam per Rallye an. Je mehr Schaden du machst, desto höher deine Stufe und deine Belohnung.')}
        </p>
      )}
      {panel === 'share' && (
        <div className="dn-grid">
          <button type="button" className="ra-btn" disabled={busy} onClick={() => share(false)}>{tm('Im Allianz-Chat teilen')}</button>
          <button type="button" className="ra-btn" disabled={busy} onClick={() => share(true)}>{tm('Im Welt-Chat teilen')}</button>
        </div>
      )}
      <p className={`dn-clock${phase === 'active' || !count ? ' is-go' : ''}`}>
        {count ? <><span>{tm(count.label)}</span><span className="mono">{nestClock(count.ms)}</span></> : <span>{tm('Bereit')}</span>}
      </p>
      <div className="dn-hp">
        <span><span>{tm('Haltbarkeit')}</span><span className="mono">{`${num(hp)}/${num(hpMax)}`}</span></span>
        <i><i style={{ width: `${Math.min(100, (hp / hpMax) * 100)}%` }} /></i>
      </div>
      <div className="dn-grid">
        <button type="button" className="ra-btn" onClick={() => go('dismantle')}>{tm('Abbauen')}</button>
        {phase === 'active' ? (
          <button
            type="button"
            className="ra-btn is-main"
            disabled={Boolean(own)}
            onClick={() => {
              close();
              onStartRally(dodoTarget(alliance.allianceId, level, nest));
            }}
          >
            {own ? `${tm('Nächste Rallye in')} ${nestClock(Math.max(0, own.homeAt - nowMs))}` : tm('Rallye starten')}
          </button>
        ) : (
          <button type="button" className="ra-btn is-main" onClick={() => go('plan')}>{tm('Aktivieren')}</button>
        )}
        <button type="button" className="ra-btn" onClick={() => go('rewards')}>{tm('Belohnungen')}</button>
        <button type="button" className="ra-btn" onClick={() => go('upgrade')}>{tm('Ausbauen')}</button>
        <button type="button" className="ra-btn is-wide" onClick={() => { close(); onOpenGarrison(); }}>{tm('Truppen entsenden')}</button>
      </div>
    </>
  );

  const planView = () => {
    const check = checkDodoPlan(alliance, rank, startAt, nowMs);
    const d = new Date(startAt);
    const at = (dayMs: number, h: number, m: number) => dayMs + h * 3_600_000 + m * 60_000;
    const dayMs = Math.floor(startAt / DAY) * DAY;
    const minutes = Array.from({ length: 60 / DODO_PLAN.stepMinutes }, (_, i) => i * DODO_PLAN.stepMinutes);
    return (
      <>
        <DodoPicture big />
        {count && phase !== 'ready' && <p className="dn-clock"><span>{tm(count.label)}</span><span className="mono">{nestClock(count.ms)}</span></p>}
        {plan && <p className="dn-clock is-go"><span>{tm('Geplanter Start')}</span><span className="mono">{`${day(plan.startAt, true)} ${clock(plan.startAt, true)}`}</span></p>}
        <div className="dn-time">
          <button type="button" className="ra-btn" aria-label={tm('Einen Tag früher')} disabled={dayMs <= days[0]} onClick={() => setStartAt(startAt - DAY)}>‹</button>
          <div>
            <small>{tm('Startzeit (UTC)')}</small>
            <b className="mono">{`${day(startAt, true)} ${clock(startAt, true)}`}</b>
            <small>{`${tm('Deine Ortszeit')}: ${day(startAt, false)} ${clock(startAt, false)}`}</small>
          </div>
          <button type="button" className="ra-btn" aria-label={tm('Einen Tag später')} disabled={dayMs >= days[days.length - 1]} onClick={() => setStartAt(startAt + DAY)}>›</button>
        </div>
        <div className="dn-pick">
          <label>{tm('Datum')}
            <select value={dayMs} disabled={!leads} onChange={(e) => setStartAt(at(Number(e.target.value), d.getUTCHours(), d.getUTCMinutes()))}>
              {days.map((v) => <option key={v} value={v}>{day(v, true)}</option>)}
            </select>
          </label>
          <label>{tm('Stunde')}
            <select value={d.getUTCHours()} disabled={!leads} onChange={(e) => setStartAt(at(dayMs, Number(e.target.value), d.getUTCMinutes()))}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{two(h)}</option>)}
            </select>
          </label>
          <label>{tm('Minute')}
            <select value={d.getUTCMinutes()} disabled={!leads} onChange={(e) => setStartAt(at(dayMs, d.getUTCHours(), Number(e.target.value)))}>
              {minutes.map((m) => <option key={m} value={m}>{two(m)}</option>)}
            </select>
          </label>
        </div>
        <label className="ra-check">
          <input type="checkbox" checked={repeat} disabled={!leads} onChange={(e) => setRepeat(e.target.checked)} />
          <span><b>{tm('Automatisch wiederholen')}</b><small>{tm('Alle 48 Stunden zur gleichen Uhrzeit.')}</small></span>
        </label>
        {check.ok === false && <p className="dn-note">{tm(check.error)}</p>}
        <div className="dn-grid">
          <button type="button" className="ra-btn" disabled={busy || !leads || phase !== 'ready'} onClick={() => void run(startAllianceDodo, 'Die Dodo-Jagd läuft.', 'home')}>{tm('Jetzt starten')}</button>
          <button type="button" className="ra-btn is-main" disabled={busy || !check.ok} onClick={() => void run(() => planAllianceDodo(startAt, repeat), 'Die Startzeit ist gespeichert.', 'home')}>{tm('Zeit einstellen')}</button>
          {plan && <button type="button" className="ra-btn is-wide" disabled={busy || !leads} onClick={() => void run(() => planAllianceDodo(null), 'Die geplante Jagd ist abgesagt.')}>{tm('Geplante Jagd absagen')}</button>}
        </div>
      </>
    );
  };

  const rewardsView = () => {
    const rank = dodoRanking(alliance.dodo);
    const names = new Map(alliance.members.map((m) => [m.uid, m.tribeName] as const));
    const mine = alliance.dodo?.damage[myUid] ?? 0;
    const myReward = dodoPersonalReward(mine, level);
    const short = (n: number) => n < 10_000 ? num(n) : n.toLocaleString(getLanguage(), { notation: 'compact', maximumFractionDigits: 1 });
    const items = (r: { tier: number; items: Record<string, number> }) => ({ ...r.items, ...(companionView().stableLevel >= 1 ? dodoSupply(r.tier) : {}) });
    const row = (e: { rank: number | null; uid: string; damage: number }) => ({ ...e, name: names.get(e.uid) ?? '–', tag: alliance.tag });
    return (
      <>
        <div className="dn-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'rank'} onClick={() => setTab('rank')}>{tm('Schadensrang')}</button>
          <button type="button" role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')}>{tm('Persönliche Belohnungen')}</button>
        </div>
        {tab === 'rank' ? (
          <>
            {rank.length === 0 && <p className="ra-empty">{tm('Noch hat niemand Schaden gemacht.')}</p>}
            <DamageRankList rows={rank.map(row)} myUid={myUid} pinned={row(rank.find((e) => e.uid === myUid) ?? { rank: null, uid: myUid, damage: 0 })} />
            <p className="ra-text">{tm('Je mehr Schaden du machst, desto mehr Belohnung bekommst du.')}</p>
          </>
        ) : (
          <>
            <section className="dn-box">
              <h4>{tm('Deine Belohnung')}</h4>
              <p>{`${tm('Dein Schaden')}: ${num(mine)} · ${tm('Stufe')} ${myReward.tier}`}</p>
              {alliance.dodo?.settled && myReward.tier > 0
                ? <p>{tm('Die Belohnung der letzten Jagd ist schon ausgezahlt.')}</p>
                : myReward.tier > 0
                ? <RewardTiles resources={myReward.resources} items={items(myReward)} />
                : <p>{tm(`Ab ${num(DODO_REWARD.stepDamage)} Schaden bekommst du eine Belohnung.`)}</p>}
            </section>
            <section className="dn-box">
              <h4>{tm('Belohnung nach Schaden')}</h4>
              <p>{tm('Gezeigt ist die Belohnung am Anfang jeder Spanne. Innerhalb der Spanne steigt sie weiter.')}</p>
              <ul className="dn-rows">
                {dodoRewardRows(level).map(({ from, to, reward }) => (
                  <li key={from} className={mine >= from && (to === null || mine < to) ? 'is-mine' : ''}>
                    <span className="dn-span">{to === null ? `${short(from)}+` : <><span>{short(from)}</span><span>–</span><span>{short(to)}</span></>}</span>
                    <RewardTiles resources={reward.resources} items={items(reward)} />
                  </li>
                ))}
              </ul>
            </section>
            <section className="dn-box">
              <h4>{tm('Belohnung für die Allianz')}</h4>
              <p>{tm(`Für die Allianz ab ${num(DODO_REWARD.alliance.minTotalDamage)} Schaden zusammen`)}</p>
              <RewardTiles resources={Object.fromEntries(RES.map((k) => [k, DODO_REWARD.alliance.resourcesPerLevel[k] * level]))} />
            </section>
            <p className="ra-text">{tm('Die Belohnung wird nach dem Ende ausgezahlt, sobald alle Rallyes zurück sind.')}</p>
          </>
        )}
      </>
    );
  };

  const upgradeView = () => {
    const enough = Boolean(upCost && hasWarehouseResources(alliance.warehouse, upCost));
    return (
      <>
        <p className="ra-text">{tm('Mit jeder Stufe des Nests kann der Dodo zwei Stufen höher steigen. Ein höherer Dodo bringt mehr Belohnung.')}</p>
        {upCost ? (
          <>
            <p className="ra-status">{`${tm('Stufe')} ${nest.level} › ${nest.level + 1}`}</p>
            <p className="ra-text">{resText(upCost)}</p>
            {!leads ? <p className="dn-note">{tm('Nur Anführer (R5) und Vize-Anführer (R4)')}</p> : !enough && <p className="dn-note">{tm('Nicht genug Rohstoffe im Allianz-Lager.')}</p>}
            <button type="button" className="ra-btn is-main is-wide" disabled={busy || !leads || !enough} onClick={() => void run(upgradeAllianceNest, 'Dodonest ausgebaut.', 'home')}>{tm('Ausbauen')}</button>
          </>
        ) : (
          <p className="ra-status">{tm('Höchste Stufe erreicht')}</p>
        )}
      </>
    );
  };

  const dismantleView = () => (
    <>
      <p className="ra-status">{tm('Willst du das Dodonest wirklich abbauen?')}</p>
      <p className="ra-text">{tm('Ihr bekommt die halben Baukosten ins Allianz-Lager zurück. Die Ausbaustufe und der geplante Start gehen verloren. Wartezeit und Dodo-Stufe bleiben.')}</p>
      <p className="ra-text">{resText(nestDismantleRefund())}</p>
      {rank !== 5 && <p className="dn-note">{tm('Nur der Anführer (R5) kann das Dodonest abbauen.')}</p>}
      {rank === 5 && phase === 'active' && <p className="dn-note">{tm('Während der Dodo-Jagd kann das Nest nicht abgebaut werden.')}</p>}
      <div className="dn-grid">
        <button type="button" className="ra-btn" onClick={() => go('home')}>{tm('Abbrechen')}</button>
        <button type="button" className="ra-btn is-danger" disabled={busy || rank !== 5 || phase === 'active'} onClick={() => void run(dismantleAllianceNest, 'Dodonest abgebaut', null)}>{tm('Abbauen')}</button>
      </div>
    </>
  );

  return createPortal(
    <div className="ra-backdrop" role="dialog" aria-modal="true" aria-label={tm(TITLES[view])} onClick={(e) => e.target === e.currentTarget && close()}>
      <section className="ra ui-window">
        <div className="ra-head">
          <h3>{tm(TITLES[view])}</h3>
          <div className="dn-tools">
            {view === 'home' ? (
              <>
                <button type="button" aria-label={tm('Info')} aria-expanded={panel === 'info'} onClick={() => setPanel(panel === 'info' ? null : 'info')}><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.5" /></svg></button>
                <button type="button" aria-label={tm('Koordinaten teilen')} aria-expanded={panel === 'share'} onClick={() => setPanel(panel === 'share' ? null : 'share')}><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" /></svg></button>
                <button type="button" aria-label={tm('Lesezeichen setzen')} aria-pressed={marked} onClick={toggleMark}><svg viewBox="0 0 24 24"><path className="dn-star" d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l6.9-1z" /></svg></button>
              </>
            ) : (
              <button type="button" aria-label={tm('Zurück')} onClick={() => go('home')}><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>
            )}
          </div>
          <button type="button" className="ui-close" aria-label={tm('Schließen')} onClick={close}>✕</button>
        </div>
        <div className="ra-body">
          {view === 'home' ? home() : view === 'plan' ? planView() : view === 'rewards' ? rewardsView() : view === 'upgrade' ? upgradeView() : dismantleView()}
          {note && <p className={`dn-note${note.ok ? ' is-ok' : ''}`} role="status">{note.text}</p>}
        </div>
      </section>
    </div>,
    host
  );
};
