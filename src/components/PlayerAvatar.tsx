/**
 * Profilbild eines Spielers (Rangliste und Chat).
 */
import React, { useEffect, useState } from 'react';
import type { AvatarDTO } from '../shared/apiTypes';
import rexarImg from '../assets/images/hero_rexar_portrait_1795947594048.jpg';
import kayaImg from '../assets/images/hero_kaya_portrait.png';
import aureliaImg from '../assets/images/hero_aurelia_portrait_1795947593952.jpg';
import torvImg from '../assets/images/hero_torv_portrait_1795947595739.jpg';
import seraImg from '../assets/images/hero_sera_portrait_1795947596183.jpg';
import miraImg from '../assets/images/hero_mira_portrait_1795947597992.jpg';
import valkorImg from '../assets/images/hero_valkor_portrait_1795947597791.jpg';
import zaraImg from '../assets/images/hero_zara_portrait_1795960813354.jpg';
import brakImg from '../assets/images/hero_brak_portrait_1795960813978.jpg';
import kragImg from '../assets/images/hero_krag_portrait_1795960814573.jpg';

export const HERO_PORTRAITS: Record<string, string> = {
  rexar: rexarImg,
  aurelia: aureliaImg,
  kaya: kayaImg,
  torv: torvImg,
  sera: seraImg,
  mira: miraImg,
  valkor: valkorImg,
  zara: zaraImg,
  brak: brakImg,
  krag: kragImg,
};

/** Profilbild, ohne Bild der Anfangsbuchstabe des Namens. */
export const PlayerAvatar: React.FC<{ avatar?: AvatarDTO; name: string; size?: number }> = ({ avatar, name, size }) => {
  const src = avatar?.type === 'upload' ? avatar.src : avatar ? HERO_PORTRAITS[avatar.heroId] : undefined;
  return (
    <span
      className="rank-avatar"
      aria-hidden="true"
      data-no-i18n
      style={size ? { width: size, height: size, fontSize: Math.round(size * 0.5), display: 'inline-grid', verticalAlign: 'middle', marginRight: 6 } : undefined}
    >
      {src ? <img src={src} alt="" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
};

/** Profilbilder zu Kennungen (mit Komma verbunden, höchstens 14), einmal geladen. */
export function usePlayerAvatars(key: string): Record<string, AvatarDTO> {
  const [avatars, setAvatars] = useState<Record<string, AvatarDTO>>({});
  useEffect(() => {
    let stale = false;
    void window.DinoMultiplayer?.fetchPlayerAvatars?.(key ? key.split(',') : []).then((r) => { if (!stale) setAvatars(r); });
    return () => { stale = true; };
  }, [key]);
  return avatars;
}

/** Schalter „VIP-Stufen im Chat“ (nur diese Ansicht, auf diesem Gerät). Gesetzt in den Einstellungen. */
const HIDE_CHAT_VIP_KEY = 'ashvale.hideChatVip';
const hidesChatVip = () => localStorage.getItem(HIDE_CHAT_VIP_KEY) === '1';

export const VipBadge: React.FC<{ level?: number }> = ({ level }) =>
  level ? (
    <span className="chat-vip" data-no-i18n>
      VIP {level}
    </span>
  ) : null;

/** Bilder und VIP-Stufen der Chat-Verfasser; neu geladen, wenn jemand Neues schreibt oder der Chat geöffnet wird. */
export function useChatAvatars(uids: string[], open: boolean): { avatars: Record<string, AvatarDTO>; vip: Record<string, number> } {
  const [data, setData] = useState<{ avatars: Record<string, AvatarDTO>; vip: Record<string, number> }>({ avatars: {}, vip: {} });
  const [hideVip, setHideVip] = useState(hidesChatVip);

  useEffect(() => {
    const onChange = () => setHideVip(hidesChatVip());
    window.addEventListener('ashvale:chat-vip', onChange);
    return () => window.removeEventListener('ashvale:chat-vip', onChange);
  }, []);

  const authors = Array.from(new Set(uids)).sort().join();

  useEffect(() => {
    if (!authors) return;
    let stale = false;
    void window.DinoMultiplayer?.fetchChatAvatars().then((result) => {
      if (!stale && result) setData(result);
    });
    return () => {
      stale = true;
    };
  }, [authors, open]);

  return hideVip ? { avatars: data.avatars, vip: {} } : data;
}
