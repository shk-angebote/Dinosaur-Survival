/** Ausführlicher Kampfbericht: links immer der Empfänger, rechts der Gegner. Die Daten prüft cleanBattleReport vorher. */
import React, { useEffect, useState } from 'react';
import type { AvatarDTO, ResourceKey } from '../shared/apiTypes';
import { BATTLE_BONUS_KEYS, battleTroopSum, type BattleBonusKey, type BattleFighter, type BattleHero, type BattleReport, type BattleSide } from '../shared/battleReport';
import { gearArtSvg } from '../game/gearArt';
import { HERO_NAMES, HERO_ROSTER } from '../shared/heroRules';
import { getHeroDisplayMeta, getTroopDisplayMeta, useI18n } from '../shared/i18n';
import { RESOURCE_MAIL_LABELS, formatFullMailDateTime, type MailEntry } from '../shared/mailboxStore';
import { tm } from '../shared/mailI18n';
import { CompanionCard } from './FightCompanions';
import { HERO_PORTRAITS, PlayerAvatar } from './PlayerAvatar';

const BONUS_LABELS: Record<BattleBonusKey, string> = {
  clubman: 'Stärke der Keulenschwinger', dinorider: 'Stärke der Dinoreiter', slinger: 'Stärke der Steinschleuderer',
  hero: 'Heldenstärke', skills: 'Helden-Fähigkeiten', vip: 'VIP, Skin und Allianz', companion: 'Kraft des Begleiters',
  barricade: 'Barrikade', structure: 'Schutz des Bauwerks', lethality: 'Zusätzliche Gegnerverluste', lossCut: 'Weniger eigene Verluste',
};
const TROOPS = [['clubman', '🛡️', 'Keulenschwinger'], ['dinorider', '🦖', 'Dinoreiter'], ['slinger', '🏹', 'Steinschleuderer']] as const;
const lead = (s: BattleSide) => s.name + (s.tag ? ` [${s.tag}]` : '');

/** Profilbilder der Beteiligten, einmal geladen. */
function useAvatars(key: string): Record<string, AvatarDTO> {
  const [avatars, setAvatars] = useState<Record<string, AvatarDTO>>({});
  useEffect(() => {
    let stale = false;
    void window.DinoMultiplayer?.fetchPlayerAvatars?.(key ? key.split(',') : []).then((r) => { if (!stale) setAvatars(r); });
    return () => { stale = true; };
  }, [key]);
  return avatars;
}

const HeroCard: React.FC<{ hero?: BattleHero }> = ({ hero }) => {
  if (!hero) return <div className="br-hero is-empty" aria-hidden="true" />;
  const name = getHeroDisplayMeta(hero.id, { name: HERO_NAMES[hero.id] }).shortName;
  return (
    <div className={`br-hero is-${HERO_ROSTER[hero.id]}`}>
      <div className="br-hero-face">
        <img src={HERO_PORTRAITS[hero.id]} alt="" loading="lazy" />
        <span className="br-hero-level">{tm('St.')} {hero.level}</span>
      </div>
      <b data-no-i18n>{name}</b>
      <span className="companion-stars" role="img" aria-label={`${hero.stars}/5`}>{'★'.repeat(hero.stars)}<i>{'★'.repeat(5 - hero.stars)}</i></span>
      <div className="br-gears">
        {(['waffe', 'ruestung', 'helm', 'amulett'] as const).map((slot) => {
          const g = hero.gear.find((x) => x.slot === slot);
          return g ? (
            <span key={slot} className={`br-gear gear-rarity-${g.rarity}`}>
              <span dangerouslySetInnerHTML={{ __html: gearArtSvg(slot, g.rarity) }} />
              {g.plus > 0 && <i>+{g.plus}</i>}
              {g.mastery > 0 && <em>Lv.{g.mastery}</em>}
            </span>
          ) : <span key={slot} className="br-gear is-empty" />;
        })}
      </div>
    </div>
  );
};

/** Wer die Boni einer Seite gestellt hat. Ein Tipp zeigt seine Helden, seinen Begleiter und seine Boni. */
const Sources: React.FC<{ side: BattleSide; avatars: Record<string, AvatarDTO>; picked: number; onPick: (i: number) => void }> = ({ side, avatars, picked, onPick }) => (
  <div className="br-sources">
    {side.fighters.map((f, i) => (
      <button key={i} type="button" aria-pressed={i === picked} disabled={side.fighters.length < 2} onClick={() => onPick(i)}>
        <PlayerAvatar avatar={avatars[f.uid]} name={f.name} size={26} />
        <span data-no-i18n>{f.name}</span>
      </button>
    ))}
    {side.more ? <small>{tm(`und ${side.more} weitere`)}</small> : null}
    {side.fighters.length === 0 && <small>{tm('Keine')}</small>}
  </div>
);

export const BattleReportView: React.FC<{ mail: MailEntry; report: BattleReport; onJumpToCoordinates?: (x: number, y: number) => void }> = ({ mail, report, onJumpToCoordinates }) => {
  const { lang } = useI18n();
  const [picks, setPicks] = useState<[number, number]>([0, 0]);
  useEffect(() => setPicks([0, 0]), [mail.id]);
  const own = report[report.role];
  const foe = report[report.role === 'attacker' ? 'defender' : 'attacker'];
  const sides = [own, foe] as const;
  const uids = [...new Set(sides.flatMap((s) => [s.uid, ...s.fighters.map((f) => f.uid)]))].filter((u): u is string => Boolean(u));
  const avatars = useAvatars(uids.join());
  const won = report.attackerWon === (report.role === 'attacker');
  const fmt = (n: number) => n.toLocaleString(lang);
  const pct = (n: number | undefined) => (n ? `${n.toLocaleString(lang, { maximumFractionDigits: 1 })} %` : '–');
  const jump = (x: number | undefined, y: number | undefined) => x !== undefined && y !== undefined && (
    <button type="button" className="br-coords" onClick={() => onJumpToCoordinates?.(x, y)}>X:{x} Y:{y}</button>
  );
  const fighters: [BattleFighter | undefined, BattleFighter | undefined] = [own.fighters[picks[0]], foe.fighters[picks[1]]];
  const heroRows = Math.max(fighters[0]?.heroes.length ?? 0, fighters[1]?.heroes.length ?? 0);
  const totals = sides.map((s) => battleTroopSum(s.troops));
  const soldiers = totals[0] + totals[1] > 0;
  const figures: [string, (s: BattleSide, total: number) => string, string?][] = [
    ['Schwadron', (_s, total) => fmt(total)],
    ['Verluste', (s) => fmt(s.fallen), 'is-dead'],
    ['Verletzt', (s) => fmt(s.injured), 'is-hurt'],
    ['Überlebende', (s, total) => fmt(Math.max(0, total - s.fallen - s.injured)), 'is-alive'],
  ];
  const bonuses = BATTLE_BONUS_KEYS.filter((k) => fighters.some((f) => f?.bonuses[k]));
  const loot = (['meat', 'wood', 'stone', 'fur'] as ResourceKey[]).map((k) => [k, Math.floor(Number(mail.combatDetail?.lootResources?.[k]) || 0)] as const).filter(([, n]) => n > 0);

  return (
    <div className="battle-report">
      <header className={won ? 'is-won' : 'is-lost'}>
        <strong>{won ? tm('Sieg') : tm('Niederlage')}</strong>
        <h3>{tm(mail.title)}</h3>
        <small>{formatFullMailDateTime(mail.createdAt)} {jump(report.x, report.y)}</small>
      </header>

      <section>
        <h4>{tm('Schlachtübersicht')}</h4>
        <div className="br-pair br-heads">
          {sides.map((s, i) => (
            <div key={i} className={i ? 'is-foe' : 'is-own'}>
              {s.uid ? <PlayerAvatar avatar={avatars[s.uid]} name={s.name} size={46} /> : <span className="rank-avatar br-emblem" aria-hidden="true">{s.fighters.length || battleTroopSum(s.troops) ? '🏰' : '🦖'}</span>}
              {s.uid ? <b data-no-i18n>{lead(s)}</b> : <b>{tm(s.name)}</b>}
              <small>{s === report.attacker ? tm('Angreifer') : tm('Verteidiger')}</small>
              {jump(s.x, s.y)}
              <span className="br-power">{tm('Kampfkraft')} {fmt(s.power)}</span>
              {s.powerLost ? <span className="br-power-lost">✊ −{fmt(s.powerLost)}</span> : null}
            </div>
          ))}
        </div>
        {soldiers && figures.map(([label, value, tone]) => (
          <div key={label} className={`br-row ${tone ?? ''}`}>
            {sides.map((s, i) => <b key={i}>{totals[i] > 0 ? value(s, totals[i]) : '–'}</b>)}
            <span>{tm(label)}</span>
          </div>
        ))}
        {loot.length > 0 && <p className="br-loot">{tm('Beute')}: {loot.map(([k, n]) => `${fmt(n)} ${tm(RESOURCE_MAIL_LABELS[k])}`).join(', ')}</p>}
        {mail.body && <p className="br-note">{tm(mail.body)}</p>}
      </section>

      <section>
        <h4>{tm('Bonusquelle')}</h4>
        <div className="br-pair">
          <Sources side={own} avatars={avatars} picked={picks[0]} onPick={(i) => setPicks([i, picks[1]])} />
          <Sources side={foe} avatars={avatars} picked={picks[1]} onPick={(i) => setPicks([picks[0], i])} />
        </div>
      </section>

      {fighters.some((f) => f?.companion) && (
        <section>
          <h4>{tm('Begleitervergleich')}</h4>
          <div className="br-pair br-companions">
            {fighters.map((f, i) => f?.companion ? <CompanionCard key={i} companion={f.companion} /> : <p key={i} className="br-none">{tm('Kein Begleiter')}</p>)}
          </div>
        </section>
      )}

      {heroRows > 0 && (
        <section>
          <h4>{tm('Heldenvergleich')}</h4>
          {Array.from({ length: heroRows }, (_, i) => (
            <div key={i} className="br-pair"><HeroCard hero={fighters[0]?.heroes[i]} /><HeroCard hero={fighters[1]?.heroes[i]} /></div>
          ))}
        </section>
      )}

      {soldiers && (
        <section>
          <h4>{tm('Truppenkraft-Vergleich')}</h4>
          {TROOPS.filter(([k]) => own.troops[k] + foe.troops[k] > 0).map(([k, icon, name]) => (
            <div key={k} className="br-troop">
              <span>{icon} {getTroopDisplayMeta(k, { name }).name}</span>
              <div className="br-bar" aria-hidden="true"><i style={{ width: `${Math.round((own.troops[k] / (own.troops[k] + foe.troops[k])) * 100)}%` }} /></div>
              {sides.map((s, i) => <b key={i}>{fmt(s.troops[k])}{s.tiers[k] ? <small>{tm('St.')} {s.tiers[k]}</small> : null}</b>)}
            </div>
          ))}
        </section>
      )}

      {bonuses.length > 0 && (
        <section>
          <h4>{tm('Stat-Boni')}</h4>
          {bonuses.map((k) => (
            <div key={k} className="br-row">
              {fighters.map((f, i) => <b key={i} className={(f?.bonuses[k] ?? 0) > (fighters[1 - i]?.bonuses[k] ?? 0) ? 'is-better' : ''}>{pct(f?.bonuses[k])}</b>)}
              <span>{tm(BONUS_LABELS[k])}</span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
