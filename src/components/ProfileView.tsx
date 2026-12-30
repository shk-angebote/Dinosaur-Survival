/**
 * Gemeinsamer Aufbau des Spielerprofils (eigenes und fremdes): oben der Held in 3D mit seinem Begleiter dahinter,
 * darunter die Karte mit Bild, Name und Eckdaten.
 */
import React, { useEffect, useRef, useState } from 'react';
import { COMPANION_NAMES } from '../game/companionStore';
import type { ProfileCast } from '../services/profileScene';
import type { PlayerProfileDTO } from '../shared/apiTypes';
import { getHeroDisplayName, useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { HERO_PORTRAITS } from './PlayerAvatar';

export const MagnifierIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </svg>
);

/** 3D-Bühne. Die 3D-Bibliothek wird erst hier geladen; ohne 3D steht das gemalte Bild des Helden da. */
export const ProfileStage: React.FC<{ cast: ProfileCast; loading?: boolean; children?: React.ReactNode }> = ({ cast, loading, children }) => {
  useI18n();
  const host = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<'load' | 'ok' | 'off'>('load');
  const { heroId, companion } = cast;
  const petId = companion?.id;
  const skin = companion?.skin;
  const empty = !heroId && !petId;

  useEffect(() => {
    if (loading || empty || !host.current) return;
    const el = host.current;
    let stop: (() => void) | undefined;
    let gone = false;
    setView('load');
    import('../services/profileScene')
      .then(({ mountProfileScene }) => {
        if (!gone) stop = mountProfileScene(el, { heroId, companion: petId && skin ? { id: petId, skin } : null }, (ok) => !gone && setView(ok ? 'ok' : 'off'));
      })
      .catch(() => !gone && setView('off'));
    return () => {
      gone = true;
      stop?.();
    };
  }, [loading, empty, heroId, petId, skin]);

  const label = [heroId && getHeroDisplayName({ id: heroId }), petId && tm(COMPANION_NAMES[petId])].filter(Boolean).join(', ');
  return (
    <div className="prof-stage">
      <div ref={host} className="prof-scene" role="img" aria-label={label} />
      {view === 'off' && heroId && HERO_PORTRAITS[heroId] ? <img className="prof-painted" src={HERO_PORTRAITS[heroId]} alt="" /> : null}
      {loading || (!empty && view === 'load') ? <p className="prof-hint">{tm('Lädt …')}</p> : null}
      {!loading && empty ? <p className="prof-hint">{tm('Noch kein Held freigeschaltet')}</p> : null}
      {children}
    </div>
  );
};

/** Karte unter der Bühne. Knöpfe erscheinen nur, wenn es die passende Aktion gibt. */
export const ProfileCard: React.FC<{
  avatar: React.ReactNode;
  name: string;
  tag: string | null;
  data: Pick<PlayerProfileDTO, 'power' | 'bonfireLevel' | 'alliance' | 'companion' | 'world'> | null;
  playerId?: string;
  copied?: boolean;
  onCopy?: () => void;
  onAvatar?: () => void;
  onRename?: () => void;
  onPower?: () => void;
}> = ({ avatar, name, tag, data, playerId, copied, onCopy, onAvatar, onRename, onPower }) => {
  const { t } = useI18n();
  return (
    <section className="prof-card">
      <div className="prof-who">
        {onAvatar ? (
          <button type="button" className="prof-face" aria-label={tm('Profilbild ändern')} onClick={onAvatar}>
            {avatar}
            <i aria-hidden="true">✎</i>
          </button>
        ) : (
          <span className="prof-face">{avatar}</span>
        )}
        <div className="prof-names">
          <div className="prof-name">
            <b data-no-i18n>{tag ? `[${tag}] ` : ''}{name}</b>
            {onRename ? <button type="button" className="prof-mini" aria-label={tm('Name ändern')} onClick={onRename}>✎</button> : null}
          </div>
          {playerId ? (
            <div className="prof-id">
              <span data-no-i18n>ID: <em>{playerId}</em></span>
              <button type="button" className="prof-copy" onClick={onCopy}>{copied ? t('profile.copied') : t('profile.copyId')}</button>
            </div>
          ) : null}
          <div className="prof-power">
            <span>{tm('Kampfkraft')}</span>
            <strong data-no-i18n>{data ? data.power.toLocaleString('de-DE') : '–'}</strong>
            {onPower ? <button type="button" className="prof-mini" aria-label={tm('Kampfkraft ansehen')} onClick={onPower}><MagnifierIcon /></button> : null}
          </div>
        </div>
      </div>
      <dl className="prof-facts">
        <div><dt>{tm('Signalfeuer')}</dt><dd>{data ? tm(`Stufe ${data.bonfireLevel}`) : '–'}</dd></div>
        <div><dt>{tm('Allianz')}</dt><dd data-no-i18n>{data?.alliance ? data.alliance.name : data ? tm('Keine Allianz') : '–'}</dd></div>
        <div><dt>{tm('Welt')}</dt><dd>{data?.world || '–'}</dd></div>
        <div><dt>{tm('Begleiter')}</dt><dd>{data?.companion ? tm(COMPANION_NAMES[data.companion.id]) : '–'}</dd></div>
      </dl>
    </section>
  );
};
