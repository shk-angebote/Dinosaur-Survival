/**
 * Ranglisten-Knopf und Fenster. Zeigt nur an, was der Spielserver berechnet hat.
 */
import { COMPANION_NAMES } from '../game/companionStore';
import { HUD_ICONS } from '../game/hudIcons';
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RANKING_KEYS, type RankingEntryDTO, type RankingKey, type RankingsResponse } from '../shared/apiTypes';
import { getHeroDisplayName, useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { useTabSwipe } from '../hooks/useTabSwipe';
import { SwipeableTabStrip } from './SwipeableTabStrip';
import { AllianceEmblem } from './alliance/AllianceEmblem';
import { PlayerAvatar } from './PlayerAvatar';
/** Öffnet die Rangliste, z. B. aus dem Profil. */
export const OPEN_RANKING_EVENT = 'ashvale:ranking';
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
    const show = () => setOpen(true);
    window.addEventListener(OPEN_RANKING_EVENT, show);
    return () => window.removeEventListener(OPEN_RANKING_EVENT, show);
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const swipe = useTabSwipe<RankingKey>({ tabs: RANKING_KEYS, activeId: tab, onSelect: setTab });

  if (!visible || !host) return null;

  const formatValue = (key: RankingKey, entry: RankingEntryDTO) => {
    if (key === 'bonfire') return t('ranking.value.level', { n: entry.value });
    if (key === 'exploration') return t('ranking.value.stage', { n: entry.value });
    if (key === 'pvp') return t('ranking.value.points', { n: entry.value });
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
          <PlayerAvatar avatar={data?.avatars[entry.id]} name={entry.name} />
        )}
        <span className="rank-name">
          {entry.tag ? `[${entry.tag}] ` : ''}
          <span data-no-i18n>{entry.name}</span>
          {tab === 'hero' && entry.heroId ? <small>{getHeroDisplayName({ id: entry.heroId, name: entry.heroId })}</small> : null}
          {tab === 'companion' && entry.companionId ? <small>{tm(COMPANION_NAMES[entry.companionId])}</small> : null}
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
          <svg className="gi" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: HUD_ICONS.ranking }} />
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

            <div key={tab} className={`events-swipe-pane rank-pane${swipe.isSwiping ? ' is-swiping' : ''}`} {...swipe.bind()}>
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
                <li className="rank-state">{t(tab === 'pvp' ? 'ranking.pvpHint' : 'ranking.empty')}</li>
              ) : (
                list.top.map((entry) => row(entry, 'li'))
              )}
            </ol>
            </div>

            {tab === 'pvp' && !failed && data?.pvpPrevious && (
              <p className="rank-previous">
                {t('ranking.pvpPrevious')}{' '}
                <span data-no-i18n>
                  {data.pvpPrevious.top.map((e, i) => `${i + 1}. ${e.name} (${e.points})`).join(' · ')}
                </span>
              </p>
            )}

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
