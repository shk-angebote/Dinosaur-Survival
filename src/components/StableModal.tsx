/**
 * Der Stall: Begleiter ansehen, trainieren, ausrüsten und rekrutieren.
 * Zeigt nur den Stand vom Server; jeder Knopf schickt einen Befehl (src/server/economyCompanions.ts).
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  bonusParts,
  COMPANION_NAMES,
  COMPANIONS_EVENT,
  companionImage,
  companionView,
  OPEN_STABLE_EVENT,
  pct,
  RARITY_COLORS,
  SKILL_NAMES,
  TRAIT_NAMES,
  skillLeft,
  skillRest,
  SLOT_ICONS,
  SLOT_NAMES,
  stableCommand,
  STAT_NAMES,
  TIER_NAMES,
  type CompanionView,
} from '../game/companionStore';
import { gameNow } from '../game/gameClock';
import { renderHeroStarSVG } from '../game/heroStar';
import type { EconomyCommandRequest, RecruitResultDTO } from '../shared/apiTypes';
import {
  COMPANION_IDS,
  COMPANION_ITEM_NAMES,
  COMPANION_MAX_LEVEL,
  COMPANION_MAX_STARS,
  COMPANION_SKINS,
  COMPANION_SLOTS,
  COMPANION_STATS,
  COMPANIONS,
  companionBonus,
  companionLevelCap,
  companionLevelCost,
  companionPower,
  companionStarCap,
  companionStars,
  COMPANION_STAR_PARTS,
  nextStarPartCost,
  withStarPart,
  dailyRation,
  EXTRA_FROM_TIER,
  GEAR_BONUS_LEVELS,
  GEAR_IMPROVE_STABLE,
  GEAR_LEVEL_CAP,
  FRAGMENT_EXCHANGE,
  GEAR_REROLL_COST,
  RALLY_SUPPLY_DAILY,
  RALLY_SUPPLY_MIN_TROOPS,
  GEAR_TIER_COST,
  gearBonus,
  gearLevelCost,
  gearStats,
  gearTierCap,
  PASSIVE_IMPROVE,
  PASSIVE_UNLOCK,
  passiveRank,
  PLACEHOLDER_COMPANIONS,
  RECRUIT_ODDS,
  RECRUIT_PITY,
  skillActiveUntil,
  traitBonus,
  STAR_PART_FRAGMENTS,
  UNLOCK_FRAGMENTS,
  utcDay,
  type CompanionBonus,
  type CompanionId,
  type CompanionItem,
  type CompanionRarity,
  type CompanionSkin,
  type CompanionSlot,
  type CompanionStateDTO,
  type GearTier,
  type Supply,
} from '../shared/companionRules';
import { t } from '../shared/i18n';
import { tm } from '../shared/mailI18n';

const RARITY_NAMES = ['', 'Gewöhnlich', 'Selten', 'Episch', 'Legendär'];
const SKIN_NAMES: Record<CompanionSkin, string> = { natural: 'Naturfell', ash: 'Aschefell', ember: 'Glutfell' };
const num = (n: number) => Math.round(n).toLocaleString('de-DE');

const Cost: React.FC<{ need: Partial<Record<CompanionItem, number>>; have: Record<string, number> }> = ({ need, have }) => (
  <span className="stall-cost">
    {(Object.entries(need) as [CompanionItem, number][]).filter(([, n]) => n > 0).map(([id, n]) => (
      <span key={id} className={(have[id] || 0) < n ? 'is-short' : ''}>
        {tm(COMPANION_ITEM_NAMES[id])} <span className="mono">{num(have[id] || 0)} / {num(n)}</span>
      </span>
    ))}
  </span>
);
const supplyText = (s: Supply | Record<string, number>) =>
  Object.entries(s).filter(([, n]) => Number(n) > 0).map(([id, n]) => `${num(Number(n))} × ${tm(COMPANION_ITEM_NAMES[id as CompanionItem])}`).join(', ');

const starNum = (pet: CompanionStateDTO) => companionStars(pet).toLocaleString('de-DE');
/** Fünf Sterne aus je fünf Teilen, wie bei den Helden. */
const Stars: React.FC<{ pet: CompanionStateDTO }> = ({ pet }) => (
  <span className="stall-stars" role="img" aria-label={tm(`${starNum(pet)} Sterne`)}
    dangerouslySetInnerHTML={{ __html: Array.from({ length: COMPANION_MAX_STARS }, (_, i) => renderHeroStarSVG(i < pet.stars ? COMPANION_STAR_PARTS : i === pet.stars ? pet.starTier : 0, 17)).join('') }} />
);

/** Was sich durch den nächsten Schritt ändert. */
const gain = (from: CompanionBonus, to: CompanionBonus) =>
  COMPANION_STATS.map((s) => [s, Math.round(((to[s] ?? 0) - (from[s] ?? 0)) * 10) / 10] as const)
    .filter(([, d]) => d > 0)
    .map(([s, d]) => `${tm(STAT_NAMES[s])} ${pct(d)}`)
    .join(', ');

export const StableModal: React.FC<{ started: boolean }> = ({ started }) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'pets' | 'recruit'>('pets');
  const [id, setId] = useState<CompanionId | null>(null);
  const [slot, setSlot] = useState<CompanionSlot | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [found, setFound] = useState<RecruitResultDTO[] | null>(null);
  const [, redraw] = useState(0);

  useEffect(() => {
    const show = () => {
      const v = companionView();
      setId((prev) => prev ?? v.companions.active ?? COMPANION_IDS.find((x) => v.companions.pets[x].unlocked) ?? null);
      if (!COMPANION_IDS.some((x) => v.companions.pets[x].unlocked)) setTab('recruit');
      setNote(null);
      setFound(null);
      setOpen(true);
    };
    const change = () => redraw((n) => n + 1);
    window.addEventListener(OPEN_STABLE_EVENT, show);
    window.addEventListener(COMPANIONS_EVENT, change);
    return () => {
      window.removeEventListener(OPEN_STABLE_EVENT, show);
      window.removeEventListener(COMPANIONS_EVENT, change);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    const tick = window.setInterval(() => redraw((n) => n + 1), 30_000);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const host = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.phone-shell');
  if (!started || !open || !host) return null;

  const v = companionView();
  const petId = id ?? 'boar';
  const run = async (command: Partial<EconomyCommandRequest>, done?: string) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const res = await stableCommand(command);
    if (!res.ok) setNote({ text: tm(res.error || 'Der Server ist nicht erreichbar.'), bad: true });
    else {
      if (res.recruits) {
        setFound(res.recruits);
        setId(res.recruits[0].id);
      }
      const text = res.ration ? `${tm('Erhalten:')} ${supplyText(res.ration)}` : done ? tm(done) : '';
      setNote(text ? { text, bad: false } : null);
    }
    setBusy(false);
  };

  return createPortal(
    <div className="events-modal-backdrop" role="dialog" aria-modal="true" aria-label={tm('Der Stall')} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <aside className="events-modal stall">
        <div className="volc-hud-header">
          <div className="volc-hud-heading-block">
            <h2 className="volc-hud-title">{tm('Der Stall')}</h2>
            <p className="volc-hud-meta"><span>{tm(`Stufe ${v.stableLevel} von 5`)}</span></p>
          </div>
          <div className="volc-hud-head-actions">
            <button type="button" className="volc-hud-icon-btn" aria-label={tm('Schließen')} onClick={() => setOpen(false)}>✕</button>
          </div>
        </div>
        <div className="stall-tabs" role="tablist">
          {([['pets', 'Begleiter'], ['recruit', 'Rekrutieren']] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setNote(null); setFound(null); }}>{tm(label)}</button>
          ))}
        </div>
        <div className="stall-body">
          {tab === 'pets'
            ? <Pets v={v} id={petId} slot={slot} busy={busy} onPet={(x) => { setId(x); setSlot(null); setNote(null); }} onSlot={(s) => { setSlot(s); setNote(null); }} run={run} />
            : <Recruit v={v} found={found} busy={busy} run={run} />}
        </div>
        <p className={`stall-note${note?.bad ? ' is-bad' : ''}`} role="status">{note?.text}</p>
      </aside>
    </div>,
    host
  );
};

type Run = (command: Partial<EconomyCommandRequest>, done?: string) => Promise<void>;

const Pets: React.FC<{ v: CompanionView; id: CompanionId; slot: CompanionSlot | null; busy: boolean; onPet: (id: CompanionId) => void; onSlot: (s: CompanionSlot | null) => void; run: Run }> = ({ v, id, slot, busy, onPet, onSlot, run }) => {
  const pet = v.companions.pets[id];
  const rule = COMPANIONS[id];
  const color = RARITY_COLORS[rule.rarity];
  const fragments = pet.fragments + (v.inventory.companionFragment || 0);
  const slotButton = (s: CompanionSlot) => {
    const g = pet.gear[s];
    return (
      <button key={s} type="button" className={`stall-slot${slot === s ? ' is-on' : ''}`} style={g ? { borderColor: RARITY_COLORS[g.tier] } : undefined}
        aria-label={tm(SLOT_NAMES[s])} aria-pressed={slot === s} disabled={!pet.unlocked} onClick={() => onSlot(slot === s ? null : s)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={SLOT_ICONS[s]} /></svg>
        <span className="mono">{g ? `+${g.level}` : ''}</span>
      </button>
    );
  };
  return (
    <>
      <div className="stall-strip">
        {COMPANION_IDS.map((x) => {
          const p = v.companions.pets[x];
          return (
            <button key={x} type="button" className={`stall-face${x === id ? ' is-on' : ''}${p.unlocked ? '' : ' is-locked'}`} style={{ borderColor: RARITY_COLORS[COMPANIONS[x].rarity] }}
              aria-label={tm(COMPANION_NAMES[x])} aria-pressed={x === id} onClick={() => onPet(x)}>
              <img src={companionImage(x, p.skin)} alt="" width={52} height={52} />
              {v.companions.active === x && <i title={tm('Gewählt')}>✓</i>}
            </button>
          );
        })}
      </div>

      <div className="stall-stage" style={{ ['--rare' as string]: color }}>
        <div className="stall-slots">{COMPANION_SLOTS.slice(0, 3).map(slotButton)}</div>
        <button type="button" className={`stall-portrait${pet.unlocked ? '' : ' is-locked'}`} aria-label={tm(COMPANION_NAMES[id])} onClick={() => onSlot(null)}>
          <img src={companionImage(id, pet.skin)} alt="" />
        </button>
        <div className="stall-slots">{COMPANION_SLOTS.slice(3).map(slotButton)}</div>
      </div>
      <div className="stall-title">
        <h3>{tm(COMPANION_NAMES[id])}</h3>
        <p>
          <b style={{ color }}>{tm(RARITY_NAMES[rule.rarity])}</b>
          {pet.unlocked && <span className="mono">{`${tm('St.')} ${pet.level}/${COMPANION_MAX_LEVEL}`}</span>}
          {pet.unlocked && <Stars pet={pet} />}
          {pet.unlocked && <span className="mono">{tm(`KK ${num(companionPower(id, pet))}`)}</span>}
        </p>
        {PLACEHOLDER_COMPANIONS.includes(id) && <small>{tm('Vorläufiges Aussehen')}</small>}
      </div>

      {!pet.unlocked ? (
        <div className="stall-card">
          <p>{tm('Diesen Begleiter hast du noch nicht. Rekrutiere ihn, oder schalte ihn mit Fragmenten frei.')}</p>
          <p className="stall-stats">{bonusParts(rule.base).join(', ')}</p>
          <span className="stall-cost"><span className={fragments < UNLOCK_FRAGMENTS[rule.rarity] ? 'is-short' : ''}>{tm('Fragmente')} <span className="mono">{num(fragments)} / {UNLOCK_FRAGMENTS[rule.rarity]}</span></span></span>
          <button type="button" className="btn-primary" disabled={busy || fragments < UNLOCK_FRAGMENTS[rule.rarity]} onClick={() => void run({ type: 'companion_unlock', companionId: id }, 'Neuer Begleiter!')}>{tm('Freischalten')}</button>
        </div>
      ) : slot ? (
        <Gear v={v} id={id} slot={slot} busy={busy} run={run} />
      ) : (
        <Training v={v} id={id} busy={busy} fragments={fragments} run={run} />
      )}
    </>
  );
};

const Training: React.FC<{ v: CompanionView; id: CompanionId; busy: boolean; fragments: number; run: Run }> = ({ v, id, busy, fragments, run }) => {
  const pet = v.companions.pets[id];
  const cap = companionLevelCap(v.stableLevel);
  const now = companionBonus(id, pet);
  const cost = companionLevelCost(pet.level);
  const canTrain = pet.level < cap && (v.inventory.companionFood || 0) >= cost.food && (v.inventory.companionKit || 0) >= cost.kit;
  const starCost = nextStarPartCost(pet);
  const active = v.companions.active === id;
  const resting = pet.skillReadyAt > gameNow();
  const live = skillActiveUntil(pet) > gameNow();
  return (
    <>
      <div className={`stall-card${active ? ' is-active' : ''}`}>
        <p>{tm(active ? 'Dieser Begleiter wirkt auf alle deine Märsche und auf die Verteidigung deines Dorfs.' : 'Nur der gewählte Begleiter wirkt: auf alle deine Märsche und auf die Verteidigung deines Dorfs.')}</p>
        {active ? (
          <button type="button" className="stall-btn" disabled={busy || resting} onClick={() => void run({ type: 'companion_skill', companionId: id })}>
            {live ? `${tm(SKILL_NAMES[id])}: ${tm('wirkt noch')} ${skillLeft(pet.skillReadyAt)}` : resting ? `${tm(SKILL_NAMES[id])}: ${tm('ruht noch')} ${skillRest(pet.skillReadyAt)}` : tm('Spezialfähigkeit einsetzen')}
          </button>
        ) : (
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void run({ type: 'companion_active', companionId: id })}>{tm('Als Begleiter wählen')}</button>
        )}
      </div>
      <div className="stall-card">
        <h4>{tm('Wirkung')}</h4>
        <p className="stall-stats">{bonusParts(companionBonus(id, pet, active && live)).join(', ')}</p>
        <h4>{tm(TRAIT_NAMES[id])}</h4>
        <p>{bonusParts(traitBonus(id, companionStars(pet))).join(', ')}. {tm('Wirkt dauerhaft und ist oben schon mitgezählt.')}</p>
        <ul className="stall-passives">
          {COMPANIONS[id].passives.map(([stat, value], i) => {
            const rank = passiveRank(i, pet.level);
            const next = rank === 0 ? PASSIVE_UNLOCK[i] : rank === 1 ? PASSIVE_IMPROVE[i] : 0;
            return (
              <li key={i} className={rank ? '' : 'is-locked'}>
                <span>{`${tm(STAT_NAMES[stat])} ${pct(value * Math.max(1, rank))}`}</span>
                <small>{next ? tm(`${rank ? 'doppelt ab' : 'ab'} Stufe ${next}`) : tm('voll ausgebaut')}</small>
              </li>
            );
          })}
        </ul>
        <h4>{tm(SKILL_NAMES[id])}</h4>
        <p>{bonusParts(COMPANIONS[id].skill).join(', ')}. {tm('Spezialfähigkeit: wirkt 1 Stunde für die Verteidigung und alle Trupps, die du in dieser Zeit losschickst. 8 Stunden nach dem Einsetzen ist sie wieder bereit.')}</p>
      </div>
      <div className="stall-card">
        <h4>{tm('Training')}</h4>
        {pet.level >= COMPANION_MAX_LEVEL ? <p>{tm('Maximale Stufe erreicht.')}</p> : pet.level >= cap ? <p>{tm(`Mit dieser Stall-Stufe geht es bis Stufe ${cap}. Baue den Stall aus.`)}</p> : (
          <>
            <p>{tm('Nächste Stufe:')} {gain(now, companionBonus(id, { ...pet, level: pet.level + 1 })) || tm('kleine Verbesserung')}</p>
            <Cost need={{ companionFood: cost.food, companionKit: cost.kit }} have={v.inventory} />
          </>
        )}
        <div className="stall-buttons">
          <button type="button" className="btn-primary" disabled={busy || !canTrain} onClick={() => void run({ type: 'companion_train', companionId: id, count: 1 })}>{tm('Trainieren')}</button>
          <button type="button" className="stall-btn" disabled={busy || !canTrain} onClick={() => void run({ type: 'companion_train', companionId: id, count: 5 })}>{tm('Bis zu 5 Stufen')}</button>
        </div>
      </div>
      <div className="stall-card">
        <h4>{tm('Höhere Entwicklung')}</h4>
        {starCost === undefined ? <p>{tm('Dieser Begleiter hat schon alle Sterne.')}</p> : pet.stars >= companionStarCap(v.stableLevel) ? <p>{tm('Stern 4 und 5 gibt es ab Stall-Stufe 5.')}</p> : (
          <>
            <div>
              <div className="hd-star-parts-head">
                <span>{t('hd.starProgress', { star: pet.stars + 1, part: pet.starTier })}</span>
                <span className="mono">★ {starNum(pet)}</span>
              </div>
              <div className="hd-star-parts-track">
                {STAR_PART_FRAGMENTS[pet.stars].map((c, i) => (
                  <div key={i} className={`hd-star-part-pill${i < pet.starTier ? ' is-done' : i === pet.starTier ? ' is-next' : ''}${i === COMPANION_STAR_PARTS - 1 ? ' is-final' : ''}`}>
                    <span className="hd-star-part-idx">{i + 1}/{COMPANION_STAR_PARTS}</span>
                    <span className="hd-star-part-cost mono">{i < pet.starTier ? '✓' : c}</span>
                  </div>
                ))}
              </div>
            </div>
            <p>{tm('Nächstes Teil:')} {gain(now, companionBonus(id, { ...pet, ...withStarPart(pet) })) || tm('kleine Verbesserung')}</p>
            <span className="stall-cost"><span className={fragments < starCost ? 'is-short' : ''}>{tm('Fragmente')} <span className="mono">{num(fragments)} / {starCost}</span></span></span>
            <button type="button" className="btn-primary" disabled={busy || fragments < starCost} onClick={() => void run({ type: 'companion_star', companionId: id })}>{tm(pet.starTier === COMPANION_STAR_PARTS - 1 ? 'Stern vergeben' : 'Stern-Teil vergeben')}</button>
          </>
        )}
      </div>
      <div className="stall-card">
        <h4>{tm('Fell')}</h4>
        <div className="stall-skins">
          {(Object.keys(COMPANION_SKINS) as CompanionSkin[]).map((s) => {
            const stars = COMPANION_SKINS[s].stars;
            return (
              <button key={s} type="button" className={pet.skin === s ? 'is-on' : ''} aria-pressed={pet.skin === s} disabled={busy || pet.stars < stars || pet.skin === s} onClick={() => void run({ type: 'companion_skin', companionId: id, itemId: s })}>
                <img src={companionImage(id, s)} alt="" width={56} height={56} />
                <span>{tm(SKIN_NAMES[s])}</span>
                {pet.stars < stars && <small>{tm(`ab ${stars} Sternen`)}</small>}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};

const Gear: React.FC<{ v: CompanionView; id: CompanionId; slot: CompanionSlot; busy: boolean; run: Run }> = ({ v, id, slot, busy, run }) => {
  const pet = v.companions.pets[id];
  const g = pet.gear[slot];
  const [main, second] = gearStats(id, slot);
  const nextTier = ((g?.tier ?? 0) + 1) as GearTier;
  const tierCap = gearTierCap(v.stableLevel);
  const need = (m: { leather: number; stone: number; essence: number }) => ({ companionLeather: m.leather, companionStone: m.stone, companionEssence: m.essence });
  const enough = (n: Partial<Record<CompanionItem, number>>) => Object.entries(n).every(([k, x]) => (v.inventory[k] || 0) >= (x ?? 0));
  const craft = nextTier <= 5 ? need(GEAR_TIER_COST[nextTier]) : null;
  const improve = g && g.level < GEAR_LEVEL_CAP[g.tier] ? need(gearLevelCost(g.level)) : null;
  const send = (type: 'companion_gear_craft' | 'companion_gear_improve' | 'companion_gear_reroll') => void run({ type, companionId: id, slot });
  return (
    <div className="stall-card">
      <h4>{tm(SLOT_NAMES[slot])} {g && <b style={{ color: RARITY_COLORS[g.tier] }}>{tm(TIER_NAMES[g.tier])} +{g.level}</b>}</h4>
      <p className="stall-stats">{g ? bonusParts(gearBonus(id, slot, g)).join(', ') : `${tm('Stärkt:')} ${tm(STAT_NAMES[main])}`}</p>
      <p>{tm(`Bei Verbesserung ${GEAR_BONUS_LEVELS[0]} und ${GEAR_BONUS_LEVELS[1]} kommt ein Bonuswert dazu:`)} {tm(STAT_NAMES[second])}. {tm('Ab Violett gibt es einen zufälligen Zusatzwert.')}</p>

      {!craft ? <p>{tm('Besser geht es nicht: Dieses Teil ist schon rot.')}</p> : nextTier > tierCap ? (
        <p>{tm(tierCap === 0 ? 'Ausrüstung gibt es ab Stall-Stufe 3.' : 'Die nächste Farbe braucht eine höhere Stall-Stufe.')}</p>
      ) : (
        <>
          <Cost need={craft} have={v.inventory} />
          <button type="button" className="btn-primary" disabled={busy || !enough(craft)} onClick={() => send('companion_gear_craft')}>{g ? `${tm('Aufwerten')}: ${tm(TIER_NAMES[nextTier])}` : tm('Herstellen')}</button>
        </>
      )}

      {g && (v.stableLevel < GEAR_IMPROVE_STABLE ? <p>{tm('Verbessern geht ab Stall-Stufe 4.')}</p> : improve ? (
        <>
          <Cost need={improve} have={v.inventory} />
          <button type="button" className="stall-btn" disabled={busy || !enough(improve)} onClick={() => send('companion_gear_improve')}>{`${tm('Verbessern')} +${g.level + 1}`}</button>
        </>
      ) : g.tier < 5 ? <p>{tm('Werte dieses Teil zuerst zur nächsten Farbe auf.')}</p> : <p>{tm('Maximale Stufe erreicht.')}</p>)}

      {g && g.tier >= EXTRA_FROM_TIER && (
        <>
          <p>{tm('Zusatzwert:')} {g.extra ? tm(STAT_NAMES[g.extra]) : '–'}</p>
          <Cost need={{ companionEssence: GEAR_REROLL_COST.essence }} have={v.inventory} />
          <button type="button" className="stall-btn" disabled={busy || (v.inventory.companionEssence || 0) < GEAR_REROLL_COST.essence} onClick={() => send('companion_gear_reroll')}>{tm('Zusatzwert neu würfeln')}</button>
        </>
      )}
    </div>
  );
};

/** Chance einer Seltenheit; teilen sich zwei Begleiter diese, steht auch die einzelne dabei: "33 % (2 × 16,5 %)". */
const odds = (r: CompanionRarity): string => {
  const n = COMPANION_IDS.filter((x) => COMPANIONS[x].rarity === r).length;
  return n > 1 ? `${RECRUIT_ODDS[r]} % (${n} × ${(RECRUIT_ODDS[r] / n).toLocaleString(undefined, { maximumFractionDigits: 1 })} %)` : `${RECRUIT_ODDS[r]} %`;
};

const Recruit: React.FC<{ v: CompanionView; found: RecruitResultDTO[] | null; busy: boolean; run: Run }> = ({ v, found, busy, run }) => {
  const tickets = v.inventory.companionTicket || 0;
  const claimed = v.companions.rationDay >= utcDay(gameNow());
  const parcel = v.companions.parcel;
  return (
    <>
      <p className="stall-keeper">{tm('„Zeig mir einen Schein, und ich sehe, wer dir folgen will.“')}</p>
      {found && (
        <div className="stall-found" aria-live="polite">
          {found.map((r, i) => (
            <div key={i} style={{ borderColor: RARITY_COLORS[COMPANIONS[r.id].rarity] }}>
              <img src={companionImage(r.id)} alt="" width={64} height={64} />
              <b>{tm(COMPANION_NAMES[r.id])}</b>
              <small className={r.fragments ? '' : 'is-new'}>{r.fragments ? tm(r.common ? `+${r.fragments} allgemeine Fragmente` : `+${r.fragments} Fragmente`) : tm('Neu!')}</small>
            </div>
          ))}
        </div>
      )}
      <div className="stall-card">
        <Cost need={{ companionTicket: 1 }} have={v.inventory} />
        <div className="stall-buttons">
          <button type="button" className="btn-primary" disabled={busy || tickets < 1} onClick={() => void run({ type: 'companion_recruit', count: 1 })}>{tm('1 × rekrutieren')}</button>
          <button type="button" className="btn-primary" disabled={busy || tickets < 10} onClick={() => void run({ type: 'companion_recruit', count: 10 })}>{tm('10 × rekrutieren')}</button>
        </div>
        <p>{tm(`Spätestens in ${RECRUIT_PITY - v.companions.pity} Versuchen kommt ein legendärer Begleiter.`)}</p>
        <table className="stall-odds">
          <caption>{tm('Chancen je Versuch')}</caption>
          <tbody>
            {([1, 2, 3, 4] as const).map((r) => (
              <tr key={r}>
                <th scope="row" style={{ color: RARITY_COLORS[r] }}>{tm(RARITY_NAMES[r])}</th>
                <td>{COMPANION_IDS.filter((x) => COMPANIONS[x].rarity === r).map((x) => tm(COMPANION_NAMES[x])).join(', ')}</td>
                <td className="mono">{odds(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>{tm('Hast du einen Begleiter schon, bekommst du Fragmente für ihn. Hat er alle Sterne, sind es allgemeine Fragmente.')}</p>
      </div>
      <div className="stall-card">
        <h4>{tm('Tagesration')}</h4>
        <p>{supplyText(dailyRation(v.stableLevel))}</p>
        <button type="button" className="stall-btn" disabled={busy || claimed} onClick={() => void run({ type: 'companion_ration' })}>{tm(claimed ? 'Heute schon geholt' : 'Abholen')}</button>
      </div>
      {v.stableLevel >= 2 && (
        <div className="stall-card">
          <h4>{tm('Fragmente tauschen')}</h4>
          <p>{tm(`${FRAGMENT_EXCHANGE.fragments} allgemeine Fragmente gegen ${FRAGMENT_EXCHANGE.kits} Trainingsmaterial.`)}</p>
          <Cost need={{ companionFragment: FRAGMENT_EXCHANGE.fragments }} have={v.inventory} />
          <button type="button" className="stall-btn" disabled={busy || (v.inventory.companionFragment || 0) < FRAGMENT_EXCHANGE.fragments} onClick={() => void run({ type: 'companion_exchange' })}>{tm('Tauschen')}</button>
        </div>
      )}
      {parcel && (
        <div className="stall-card">
          <h4>{tm('Beute aus Boss-Rallyes')}</h4>
          <p>{supplyText(parcel)}</p>
          <button type="button" className="stall-btn" disabled={busy} onClick={() => void run({ type: 'companion_parcel' })}>{tm('Abholen')}</button>
        </div>
      )}
      <div className="stall-card">
        <h4>{tm('Woher kommt der Nachschub?')}</h4>
        <p>{tm('Scheine: Tagesration, Wochenziele, Dodo-Jagd, Weltboss. Futter und Leder: gewonnene Jagden. Steine: Sammelstellen. Essenz: Glutregen, Weltboss, Boss-Rallyes. Fragmente: Wochenziele, Dodo-Jagd, Weltboss.')}</p>
        <p>{tm(`Boss-Rallyes zählen ${RALLY_SUPPLY_DAILY}-mal am Tag, wenn du mindestens ${RALLY_SUPPLY_MIN_TROOPS} Soldaten mitschickst.`)}</p>
      </div>
    </>
  );
};
