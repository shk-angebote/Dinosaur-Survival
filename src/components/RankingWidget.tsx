/**
 * Ranglisten-Knopf und Fenster. Zeigt nur an, was der Spielserver berechnet hat.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RANKING_KEYS, type AvatarDTO, type RankingEntryDTO, type RankingKey, type RankingsResponse } from '../shared/apiTypes';
import { getHeroDisplayName, useI18n } from '../shared/i18n';
import { useTabSwipe } from '../hooks/useTabSwipe';
import { SwipeableTabStrip } from './SwipeableTabStrip';
import { AllianceEmblem } from './alliance/AllianceEmblem';
import rexarImg from '../assets/images/hero_rexar_portrait_1795947594048.jpg';
import aureliaImg from '../assets/images/hero_aurelia_portrait_1795947593952.jpg';
import torvImg from '../assets/images/hero_torv_portrait_1795947595739.jpg';
import seraImg from '../assets/images/hero_sera_portrait_1795947596183.jpg';
import miraImg from '../assets/images/hero_mira_portrait_1795947597992.jpg';
import valkorImg from '../assets/images/hero_valkor_portrait_1795947597791.jpg';
import zaraImg from '../assets/images/hero_zara_portrait_1795960813354.jpg';
import brakImg from '../assets/images/hero_brak_portrait_1795960813978.jpg';
import kragImg from '../assets/images/hero_krag_portrait_1795960814573.jpg';

const HERO_PORTRAITS: Record<string, string> = {
  rexar: rexarImg,
  aurelia: aureliaImg,
  torv: torvImg,
  sera: seraImg,
  mira: miraImg,
  valkor: valkorImg,
  zara: zaraImg,
  brak: brakImg,
  krag: kragImg,
};

/** Profilbild, ohne Bild der Anfangsbuchstabe des Namens. */
const Avatar: React.FC<{ avatar?: AvatarDTO; name: string }> = ({ avatar, name }) => {
  const src = avatar?.type === 'upload' ? avatar.src : avatar ? HERO_PORTRAITS[avatar.heroId] : undefined;
  return (
    <span className="rank-avatar" aria-hidden="true">
      {src ? <img src={src} alt="" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
};

export const RankingWidget: React.FC<{ visible: boolean }> = ({ visible }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<RankingKey>('power');
  const [data, setData] = useState<RankingsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHost(document.querySelector<HTMLElement>('.phone-shell'));
    // Damit andere das eigene Bild sehen, auch ohne dass man die Rangliste öffnet.
    if (visible) void window.DinoMultiplayer?.syncAvatar();
  }, [visible]);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await window.DinoMultiplayer?.getRankings();
    if (res?.ok) setData(res);
    else setFailed(true);
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const swipe = useTabSwipe<RankingKey>({ tabs: RANKING_KEYS, activeId: tab, onSelect: setTab });

  if (!visible || !host) return null;

  const formatValue = (key: RankingKey, entry: RankingEntryDTO) => {
    if (key === 'bonfire') return t('ranking.value.level', { n: entry.value });
    if (key === 'exploration') return t('ranking.value.stage', { n: entry.value });
    return entry.value.toLocaleString('de-DE');
  };

  const row = (entry: RankingEntryDTO, as: 'li' | 'div') => {
    const Tag = as;
    return (
      <Tag key={entry.id} className={`rank-row${entry.self ? ' is-self' : ''}`}>
        <span className="rank-pos mono">{entry.rank}.</span>
        {entry.emblem ? (
          <span className="rank-avatar" style={{ color: entry.emblem.color, borderColor: entry.emblem.color }}>
            <AllianceEmblem symbol={entry.emblem.symbol} size={18} />
          </span>
        ) : (
          <Avatar avatar={data?.avatars[entry.id]} name={entry.name} />
        )}
        <span className="rank-name">
          {entry.tag ? `[${entry.tag}] ` : ''}
          <span data-no-i18n>{entry.name}</span>
          {tab === 'hero' && entry.heroId ? <small>{getHeroDisplayName({ id: entry.heroId, name: entry.heroId })}</small> : null}
        </span>
        <span className="rank-value mono">{formatValue(tab, entry)}</span>
      </Tag>
    );
  };

  const list = data?.lists[tab];

  return createPortal(
    <>
      <button
        type="button"
        className={`events-hud-btn rank-hud-btn${open ? ' is-open' : ''}`}
        aria-expanded={open}
        aria-label={t('ranking.title')}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="events-hud-icon-wrap" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" />
          </svg>
        </span>
        <span className="events-hud-label">{t('ranking.hud')}</span>
      </button>

      {open && (
        <div
          className="events-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('ranking.title')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <aside className="events-modal">
            <div className="volc-hud-header">
              <div className="volc-hud-heading-block">
                <h2 className="volc-hud-title">{t('ranking.title')}</h2>
                <p className="volc-hud-meta">
                  <span>{t('ranking.subtitle')}</span>
                </p>
              </div>
              <div className="volc-hud-head-actions">
                <button type="button" className="volc-hud-icon-btn" aria-label={t('ranking.close')} onClick={() => setOpen(false)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <SwipeableTabStrip
              tabs={RANKING_KEYS.map((key) => ({ id: key, label: t(`ranking.tab.${key}`) }))}
              activeId={tab}
              onSelect={(id) => setTab(id as RankingKey)}
              ariaLabel={t('ranking.title')}
              variant="events"
            />

            <div className={`events-swipe-pane rank-pane${swipe.isSwiping ? ' is-swiping' : ''}`} {...swipe.bind()}>
            <ol className="rank-list">
              {failed ? (
                <li className="rank-state">
                  {t('ranking.error')}
                  <br />
                  <button type="button" className="btn-primary" onClick={() => void load()}>
                    {t('ranking.retry')}
                  </button>
                </li>
              ) : !list ? (
                <li className="rank-state">{t('ranking.loading')}</li>
              ) : list.top.length === 0 ? (
                <li className="rank-state">{t('ranking.empty')}</li>
              ) : (
                list.top.map((entry) => row(entry, 'li'))
              )}
            </ol>
            </div>

            {list && !failed && (
              <div className="rank-own">
                <span>{t(tab === 'alliance' ? 'ranking.ownAlliance' : 'ranking.own')}</span>
                {list.own ? row(list.own, 'div') : <div className="rank-row">{t('ranking.notRanked')}</div>}
              </div>
            )}
          </aside>
        </div>
      )}
    </>,
    host
  );
};
