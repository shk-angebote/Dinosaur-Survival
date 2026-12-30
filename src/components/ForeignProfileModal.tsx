/** Profil eines anderen Spielers: derselbe Aufbau wie das eigene, nur zum Ansehen. */
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PlayerProfileDTO } from '../shared/apiTypes';
import { useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { PlayerAvatar } from './PlayerAvatar';
import { ProfileCard, ProfileStage } from './ProfileView';

export const ForeignProfileModal: React.FC<{ uid: string; name: string; onClose: () => void }> = ({ uid, name, onClose }) => {
  useI18n();
  const [data, setData] = useState<PlayerProfileDTO | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await window.DinoMultiplayer?.getPlayerProfile(uid);
    if (res) setData(res);
    else setFailed(true);
  }, [uid]);
  useEffect(() => void load(), [load]);

  const shown = data?.name ?? name;
  return createPortal(
    <div className="prof-backdrop" role="dialog" aria-modal="true" aria-label={tm('Profil ansehen')} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ui-window prof">
        <header className="prof-head">
          <h3 data-no-i18n>{shown}</h3>
          <button type="button" className="ui-close" aria-label={tm('Schließen')} onClick={onClose}>✕</button>
        </header>
        {failed ? (
          <div className="prof-failed">
            <p>{tm('Das Profil ist gerade nicht erreichbar.')}</p>
            <button type="button" className="prof-btn" onClick={() => void load()}>{tm('Erneut versuchen')}</button>
          </div>
        ) : (
          <>
            <ProfileStage loading={!data} cast={{ heroId: data?.heroId ?? null, companion: data?.companion ?? null }} />
            <ProfileCard avatar={<PlayerAvatar avatar={data?.avatar ?? undefined} name={shown} />} name={shown} tag={data?.alliance?.tag ?? null} data={data} />
          </>
        )}
      </div>
    </div>,
    document.body
  );
};
