/** Rangliste nach Schaden: im Fenster der Dodo-Jagd und, mit den mitgeschickten Helden, in den Berichten der Dodo-Rallyes. */
import React from 'react';
import { HERO_NAMES, HERO_ROSTER } from '../shared/heroRules';
import { getHeroDisplayMeta, useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import type { DamageRank } from '../shared/rallyRanking';
import { HERO_PORTRAITS, PlayerAvatar, usePlayerAvatars } from './PlayerAvatar';

type Row = Omit<DamageRank, 'heroes' | 'rank'> & { rank: number | null; heroes?: DamageRank['heroes'] };

/** So viele Profilbilder lädt die Liste; danach steht der Anfangsbuchstabe. */
const FACES = 13;

export const DamageRankList: React.FC<{ rows: readonly Row[]; myUid: string; /** Eigene Zeile unten festhalten. */ pinned?: Row }> = ({ rows, myUid, pinned }) => {
  const { lang } = useI18n();
  const avatars = usePlayerAvatars([...new Set([myUid, ...rows.slice(0, FACES).map((r) => r.uid)])].filter(Boolean).sort().join());
  const row = (r: Row, fixed = false) => (
    <li key={fixed ? 'me' : r.uid} className={`dr-row${r.rank && r.rank <= 3 ? ` is-top${r.rank}` : ''}${r.uid === myUid ? ' is-me' : ''}${fixed ? ' is-pinned' : ''}`}>
      <span className="dr-rank">{r.rank ?? <small>{tm('Kein Rang')}</small>}</span>
      <PlayerAvatar avatar={avatars[r.uid]} name={r.name} size={44} />
      <span className="dr-text">
        <b data-no-i18n>{r.tag ? `[${r.tag}] ` : ''}{r.name}</b>
        <span><span>{tm('Schaden')}</span>: <strong>{r.damage.toLocaleString(lang)}</strong></span>
        {r.wounded ? <small>{tm('Verletzt')}: {r.wounded.toLocaleString(lang)}</small> : null}
      </span>
      {r.heroes && (
        <span className="dr-heroes">
          {r.heroes.filter((h) => HERO_ROSTER[h.id]).map((h) => (
            <span key={h.id} className={`dr-hero is-${HERO_ROSTER[h.id]}`}>
              <img src={HERO_PORTRAITS[h.id]} alt="" loading="lazy" />
              <b data-no-i18n>{getHeroDisplayMeta(h.id, { name: HERO_NAMES[h.id] }).shortName}</b>
              <small>{tm('St.')} {h.level} · {h.stars}★</small>
            </span>
          ))}
          {r.heroes.length === 0 && <small>{tm('Ohne Helden')}</small>}
        </span>
      )}
    </li>
  );
  return <ol className="dr-list">{rows.map((r) => row(r))}{pinned && row(pinned, true)}</ol>;
};
