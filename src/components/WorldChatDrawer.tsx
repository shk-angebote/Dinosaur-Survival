import { gameNow } from '../game/gameClock';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMultiplayer } from '../hooks/useMultiplayer';
import { ALLIANCE_RANKS, isValidAllianceTag } from '../shared/allianceConfig';
import type { ServerEventCategory, WorldChatMessageDTO } from '../shared/apiTypes';
import {
  extractSharedReportFromChatMessage,
  stripSharedReportToken,
} from '../shared/mailboxStore';
import { ChatSharedReportCard } from './ChatSharedReportCard';
import { PlayerAvatar, VipBadge, useChatAvatars } from './PlayerAvatar';
import { useI18n } from '../shared/i18n';

interface WorldChatDrawerProps {
  bonfireLevel: number;
  visible?: boolean;
  onJumpToCoordinates?: (tileX: number, tileY: number) => void;
}

type ChatChannel = 'world' | 'server_events' | 'alliance';

interface ChatPreviewLine {
  id: string;
  uid?: string;
  tag?: string;
  sender: string;
  text: string;
  channel: ChatChannel;
  createdAt: number;
  isSystem?: boolean;
}

function isServerEventMessage(msg: WorldChatMessageDTO): boolean {
  if (!msg) return false;
  if (msg.channel === 'server_events') return true;
  if (msg.isSystem) return true;
  if (typeof msg.uid === 'string' && (msg.uid === 'system_caldera' || msg.uid.startsWith('system_'))) {
    return true;
  }
  return false;
}

function getServerEventCategoryLabel(category?: ServerEventCategory): string {
  switch (category) {
    case 'volcano':
      return 'Vulkan';
    case 'alliance':
      return 'Allianz';
    case 'combat':
      return 'Gefecht';
    case 'announcement':
      return 'Spielleitung';
    default:
      return 'Welt';
  }
}

const COORD_TOKEN_REGEX = /(📍?\s*\[X:(\d{1,4})\s+Y:(\d{1,4})\])/g;

export const WorldChatDrawer: React.FC<WorldChatDrawerProps> = ({
  bonfireLevel,
  visible = true,
  onJumpToCoordinates,
}) => {
  const {
    session,
    chat,
    alliances,
    myAlliance,
    allianceChat,
    onlinePlayers,
    sendChat,
    sendAllianceChat,
  } = useMultiplayer();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<ChatChannel>('world');
  const [draft, setDraft] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [unreadWorld, setUnreadWorld] = useState(0);
  const [unreadServer, setUnreadServer] = useState(0);
  const [unreadAlliance, setUnreadAlliance] = useState(0);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);

  const lastSeenWorldRef = useRef<string | null>(null);
  const lastSeenServerRef = useRef<string | null>(null);
  const lastSeenAliRef = useRef<string | null>(null);
  const initWorldRef = useRef(false);
  const initServerRef = useRef(false);
  const initAliRef = useRef(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  const worldMessages = useMemo(
    () => chat.filter((m) => !isServerEventMessage(m)),
    [chat]
  );

  const serverEventMessages = useMemo(
    () => chat.filter((m) => isServerEventMessage(m)),
    [chat]
  );

  const totalUnread = unreadWorld + unreadServer + unreadAlliance;
  const { avatars, vip } = useChatAvatars(
    [...worldMessages, ...(myAlliance ? allianceChat : [])].filter((m) => !m.isSystem).map((m) => m.uid),
    open
  );

  useEffect(() => {
    let rafId = 0;
    const findHost = () => {
      const host = document.querySelector<HTMLElement>('.phone-shell');
      if (host) {
        setPortalHost(host);
      } else {
        rafId = window.requestAnimationFrame(findHost);
      }
    };
    findHost();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      setOpen(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!myAlliance && channel === 'alliance') {
      setChannel('world');
    }
  }, [myAlliance, channel]);

  useEffect(() => {
    const newest = worldMessages.length > 0 ? worldMessages[worldMessages.length - 1] : null;
    if (!newest) return;
    if (!initWorldRef.current) {
      initWorldRef.current = true;
      lastSeenWorldRef.current = newest.messageId;
      return;
    }
    if (open && channel === 'world') {
      lastSeenWorldRef.current = newest.messageId;
      setUnreadWorld(0);
    } else if (newest.messageId !== lastSeenWorldRef.current) {
      setUnreadWorld((prev) => prev + 1);
      lastSeenWorldRef.current = newest.messageId;
    }
  }, [worldMessages, open, channel]);

  useEffect(() => {
    const newest =
      serverEventMessages.length > 0
        ? serverEventMessages[serverEventMessages.length - 1]
        : null;
    if (!newest) return;
    if (!initServerRef.current) {
      initServerRef.current = true;
      lastSeenServerRef.current = newest.messageId;
      return;
    }
    if (open && channel === 'server_events') {
      lastSeenServerRef.current = newest.messageId;
      setUnreadServer(0);
    } else if (newest.messageId !== lastSeenServerRef.current) {
      setUnreadServer((prev) => prev + 1);
      lastSeenServerRef.current = newest.messageId;
    }
  }, [serverEventMessages, open, channel]);

  useEffect(() => {
    const newest = allianceChat.length > 0 ? allianceChat[allianceChat.length - 1] : null;
    if (!newest) return;
    if (!initAliRef.current) {
      initAliRef.current = true;
      lastSeenAliRef.current = newest.messageId;
      return;
    }
    if (open && channel === 'alliance') {
      lastSeenAliRef.current = newest.messageId;
      setUnreadAlliance(0);
    } else if (newest.messageId !== lastSeenAliRef.current) {
      setUnreadAlliance((prev) => prev + 1);
      lastSeenAliRef.current = newest.messageId;
    }
  }, [allianceChat, open, channel]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, channel, worldMessages.length, serverEventMessages.length, allianceChat.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const myAllianceTag = useMemo(() => {
    const raw = myAlliance?.tag?.trim().toUpperCase();
    return isValidAllianceTag(raw) ? raw : null;
  }, [myAlliance]);

  const allianceTagByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const ali of alliances) {
      const tag = ali.tag?.trim().toUpperCase();
      if (!isValidAllianceTag(tag)) continue;
      if (Array.isArray(ali.memberUids)) {
        for (const uid of ali.memberUids) {
          if (uid) map.set(uid, tag);
        }
      }
      if (ali.leaderUid && !map.has(ali.leaderUid)) {
        map.set(ali.leaderUid, tag);
      }
    }
    if (myAlliance && myAllianceTag) {
      for (const m of myAlliance.members || []) {
        if (m.uid) map.set(m.uid, myAllianceTag);
      }
    }
    return map;
  }, [alliances, myAlliance, myAllianceTag]);

  const previewLines = useMemo<ChatPreviewLine[]>(() => {
    const items: ChatPreviewLine[] = [];

    for (const m of worldMessages) {
      const tag = allianceTagByUid.get(m.uid);
      items.push({
        id: `w:${m.messageId}`,
        uid: m.uid,
        tag,
        sender: m.tribeName || 'Stamm',
        text: stripSharedReportToken(m.text),
        channel: 'world',
        createdAt: m.createdAt || 0,
      });
    }

    for (const m of serverEventMessages) {
      items.push({
        id: `s:${m.messageId}`,
        tag: 'Server',
        sender: 'Ereignis',
        text: stripSharedReportToken(m.text),
        channel: 'server_events',
        createdAt: m.createdAt || 0,
        isSystem: true,
      });
    }

    if (myAlliance) {
      for (const m of allianceChat) {
        items.push({
          id: `a:${m.messageId}`,
          uid: m.isSystem ? undefined : m.uid,
          sender: m.tribeName || myAlliance.name,
          text: stripSharedReportToken(m.text),
          channel: 'alliance',
          createdAt: m.createdAt || 0,
          isSystem: m.isSystem,
        });
      }
    }

    items.sort((a, b) => a.createdAt - b.createdAt);
    return items.slice(-2);
  }, [worldMessages, serverEventMessages, allianceChat, myAlliance, allianceTagByUid]);

  const handleSelectChannel = (nextChannel: ChatChannel) => {
    setChannel(nextChannel);
    setErrorText(null);
    if (nextChannel === 'world') {
      setUnreadWorld(0);
      if (worldMessages.length > 0) {
        lastSeenWorldRef.current = worldMessages[worldMessages.length - 1].messageId;
      }
    } else if (nextChannel === 'server_events') {
      setUnreadServer(0);
      if (serverEventMessages.length > 0) {
        lastSeenServerRef.current = serverEventMessages[serverEventMessages.length - 1].messageId;
      }
    } else if (nextChannel === 'alliance') {
      setUnreadAlliance(0);
      if (allianceChat.length > 0) {
        lastSeenAliRef.current = allianceChat[allianceChat.length - 1].messageId;
      }
    }
  };

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        if (channel === 'world') {
          setUnreadWorld(0);
          if (worldMessages.length > 0) {
            lastSeenWorldRef.current = worldMessages[worldMessages.length - 1].messageId;
          }
        } else if (channel === 'server_events') {
          setUnreadServer(0);
          if (serverEventMessages.length > 0) {
            lastSeenServerRef.current = serverEventMessages[serverEventMessages.length - 1].messageId;
          }
        } else if (channel === 'alliance') {
          setUnreadAlliance(0);
          if (allianceChat.length > 0) {
            lastSeenAliRef.current = allianceChat[allianceChat.length - 1].messageId;
          }
        }
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (channel === 'server_events') return;
    const clean = draft.trim();
    if (!clean) return;
    setDraft('');
    setErrorText(null);
    const res =
      channel === 'alliance' && myAlliance
        ? await sendAllianceChat(clean)
        : await sendChat(clean, bonfireLevel);
    if (!res.ok) {
      setErrorText(res.error || 'Nachricht konnte nicht gesendet werden.');
    }
  };

  const handleJumpCoordinate = (x: number, y: number) => {
    setOpen(false);
    onJumpToCoordinates?.(x, y);
  };

  const renderMessageTextWithCoords = (text: string): React.ReactNode => {
    if (!text || !COORD_TOKEN_REGEX.test(text)) {
      return text;
    }
    COORD_TOKEN_REGEX.lastIndex = 0;
    const nodes: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = COORD_TOKEN_REGEX.exec(text)) !== null) {
      const fullToken = match[1];
      const coordX = Math.max(0, Math.min(1199, parseInt(match[2], 10)));
      const coordY = Math.max(0, Math.min(1199, parseInt(match[3], 10)));
      if (match.index > lastIndex) {
        nodes.push(text.slice(lastIndex, match.index));
      }
      nodes.push(
        <button
          key={`${match.index}-${coordX}-${coordY}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleJumpCoordinate(coordX, coordY);
          }}
          title={`Weltkarte auf X:${coordX} Y:${coordY} zentrieren`}
          className="mono inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-300 underline decoration-amber-400/70 underline-offset-2 transition-colors hover:bg-amber-500/25 hover:text-amber-100"
        >
          {fullToken}
        </button>
      );
      lastIndex = match.index + fullToken.length;
    }
    if (lastIndex < text.length) {
      nodes.push(text.slice(lastIndex));
    }
    return nodes;
  };

  if (!visible) return null;

  const onlineCount = Math.max(1, onlinePlayers || 1);
  const showingAlliance = channel === 'alliance' && Boolean(myAlliance);
  const showingServerEvents = channel === 'server_events';

  const headerTitle = showingServerEvents
    ? t('chat.serverEvents')
    : showingAlliance && myAllianceTag
      ? `[${myAllianceTag}] ${t('chat.allianceChat')}`
      : showingAlliance
        ? t('chat.allianceChat')
        : t('chat.worldChat');

  const headerSub = showingServerEvents
    ? `${serverEventMessages.length} · ${t('chat.serverEvents')}`
    : showingAlliance && myAlliance
      ? `${myAlliance.memberCount} · ${t('chat.alliance')}`
      : t('chat.tribesActive', { count: onlineCount });

  const content = (
    <>
      {open && (
        <div
          className="mp-chat-backdrop"
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      )}

      <button
        type="button"
        className={`mp-chat-bar${open ? ' is-open' : ''}`}
        aria-label={t('chat.worldChat')}
        aria-expanded={open}
        onClick={handleToggle}
      >
        <span className="mp-chat-bar-icon" aria-hidden="true">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9.5" />
            <ellipse cx="12" cy="12" rx="4.4" ry="9.5" />
            <line x1="2.8" y1="9" x2="21.2" y2="9" />
            <line x1="2.8" y1="15" x2="21.2" y2="15" />
          </svg>
          {!open && totalUnread > 0 && (
            <span className="mp-chat-bar-badge">{totalUnread > 99 ? '99+' : totalUnread}</span>
          )}
        </span>

        <span className="mp-chat-preview-lines">
          {previewLines.length === 0 ? (
            <>
              <span className="mp-chat-preview-line is-placeholder">
                <span className="mp-chat-preview-name">{t('chat.worldChat')}:</span>{' '}
                <span className="mp-chat-preview-text">{t('chat.tapToWrite')}</span>
              </span>
              <span className="mp-chat-preview-line is-placeholder">
                <span className="mp-chat-preview-text">
                  {t('chat.tribesActive', { count: onlineCount })}
                </span>
              </span>
            </>
          ) : (
            previewLines.map((line) => (
              <span
                key={line.id}
                className={`mp-chat-preview-line${
                  line.channel === 'alliance'
                    ? ' is-alliance'
                    : line.channel === 'server_events'
                      ? ' is-server'
                      : ''
                }`}
              >
                {line.uid && <PlayerAvatar avatar={avatars[line.uid]} name={line.sender} size={24} />}
                {line.uid && <VipBadge level={vip[line.uid]} />}
                {line.tag && <span className="mp-chat-preview-tag">[{line.tag}]</span>}{' '}
                {line.channel !== 'server_events' && (
                  <span className="mp-chat-preview-name" data-no-i18n={line.isSystem ? undefined : true}>{line.sender}: </span>
                )}
                <span className="mp-chat-preview-text" data-no-i18n={line.isSystem || line.channel === 'server_events' ? undefined : true}>{line.text}</span>
              </span>
            ))
          )}
        </span>
      </button>

      <aside
        className={`mp-chat-drawer${open ? ' open' : ''}`}
        aria-label="Welt-Chat, Server Ereignisse und Allianz-Chat"
      >
        <div className="mp-chat-head">
          <div>
            <span className="mp-chat-title">{headerTitle}</span>
            <span className="mp-chat-online">{headerSub}</span>
          </div>
          <button
            type="button"
            className="close-btn"
            aria-label="Chat schließen"
            style={{ width: 28, height: 28 }}
            onClick={() => setOpen(false)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div
          className={`mp-chat-channels${myAlliance ? ' has-three' : ''}`}
          role="tablist"
          aria-label="Chat-Kanal"
        >
          <button
            type="button"
            role="tab"
            aria-selected={channel === 'world'}
            className={`mp-chat-chan-btn${channel === 'world' ? ' active' : ''}`}
            onClick={() => handleSelectChannel('world')}
          >
            <span>{t('chat.worldChat')}</span>
            {unreadWorld > 0 && channel !== 'world' && (
              <span className="mp-chat-chan-badge mono">
                {unreadWorld > 99 ? '99+' : unreadWorld}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={channel === 'server_events'}
            className={`mp-chat-chan-btn is-server${channel === 'server_events' ? ' active' : ''}`}
            onClick={() => handleSelectChannel('server_events')}
          >
            <span>{t('chat.serverEvents')}</span>
            {unreadServer > 0 && channel !== 'server_events' && (
              <span className="mp-chat-chan-badge is-server mono">
                {unreadServer > 99 ? '99+' : unreadServer}
              </span>
            )}
          </button>
          {myAlliance && (
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'alliance'}
              className={`mp-chat-chan-btn${channel === 'alliance' ? ' active' : ''}`}
              onClick={() => handleSelectChannel('alliance')}
            >
              <span>{myAllianceTag ? `${t('chat.alliance')} [${myAllianceTag}]` : t('chat.alliance')}</span>
              {unreadAlliance > 0 && channel !== 'alliance' && (
                <span className="mp-chat-chan-badge mono">
                  {unreadAlliance > 99 ? '99+' : unreadAlliance}
                </span>
              )}
            </button>
          )}
        </div>

        <div className="mp-chat-list" ref={listRef}>
          {showingServerEvents ? (
            serverEventMessages.length === 0 ? (
              <div className="mp-chat-empty">
                Noch keine Server Ereignisse verzeichnet. Vulkan-Eroberungen, Zykluswechsel und neue Allianzen erscheinen hier automatisch.
              </div>
            ) : (
              serverEventMessages.map((m) => {
                const dt = new Date(m.createdAt || gameNow());
                const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
                  dt.getMinutes()
                ).padStart(2, '0')}`;
                const catLabel = getServerEventCategoryLabel(m.eventCategory);
                return (
                  <div key={m.messageId} className="mp-chat-msg is-system is-server-event">
                    <div className="mp-chat-msg-meta">
                      <span className="mp-chat-sender">
                        <span className="mp-chat-event-tag">{catLabel}</span>
                        <span>Server Ereignis</span>
                      </span>
                      <span className="mp-chat-lvl mono">{timeStr}</span>
                    </div>
                    <div>{m.text}</div>
                  </div>
                );
              })
            )
          ) : showingAlliance ? (
            allianceChat.length === 0 ? (
              <div className="mp-chat-empty">Noch keine Nachrichten im Allianz-Chat.</div>
            ) : (
              allianceChat.map((m) => {
                const isMine = session.uid === m.uid;
                const rMeta = ALLIANCE_RANKS[m.rank] || ALLIANCE_RANKS[1];
                const dt = new Date(m.createdAt || gameNow());
                const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
                  dt.getMinutes()
                ).padStart(2, '0')}`;
                const sharedReport = extractSharedReportFromChatMessage(m);
                return (
                  <div
                    key={m.messageId}
                    className={`mp-chat-msg${isMine ? ' is-mine' : ''}${
                      m.isSystem ? ' is-system' : ''
                    }`}
                  >
                    <div className="mp-chat-msg-meta">
                      <span className="mp-chat-sender">
                        {!m.isSystem && <PlayerAvatar avatar={avatars[m.uid]} name={m.tribeName || '?'} size={40} />}
                        {!m.isSystem && <VipBadge level={vip[m.uid]} />}
                        <span data-no-i18n={m.isSystem ? undefined : true}>{m.tribeName}</span>{!m.tribeName && 'Stamm'}
                        {!m.isSystem && (
                          <span className="mp-chat-lvl" style={{ color: rMeta.color }}>
                            {' '}
                            · {rMeta.code} {rMeta.name}
                          </span>
                        )}
                      </span>
                      <span className="mp-chat-lvl mono">{timeStr}</span>
                    </div>
                    {sharedReport ? (
                      <ChatSharedReportCard
                        report={sharedReport}
                        onJumpToCoordinates={handleJumpCoordinate}
                      />
                    ) : (
                      <div>{renderMessageTextWithCoords(m.text)}</div>
                    )}
                  </div>
                );
              })
            )
          ) : worldMessages.length === 0 ? (
            <div className="mp-chat-empty">Noch keine Nachrichten im Welt-Chat.</div>
          ) : (
            worldMessages.map((m) => {
              const isMine = session.uid === m.uid;
              const tag = allianceTagByUid.get(m.uid);
              const dt = new Date(m.createdAt || gameNow());
              const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
                dt.getMinutes()
              ).padStart(2, '0')}`;
              const sharedReport = extractSharedReportFromChatMessage(m);
              return (
                <div key={m.messageId} className={`mp-chat-msg${isMine ? ' is-mine' : ''}`}>
                  <div className="mp-chat-msg-meta">
                    <span className="mp-chat-sender">
                      <PlayerAvatar avatar={avatars[m.uid]} name={m.tribeName || '?'} size={40} />
                      <VipBadge level={vip[m.uid]} />
                      {tag ? `[${tag}] ` : ''}
                      <span data-no-i18n={m.isSystem ? undefined : true}>{m.tribeName}</span>{!m.tribeName && 'Stamm'}{' '}
                      <span className="mp-chat-lvl">· Feuer St.{m.bonfireLevel || 1}</span>
                    </span>
                    <span className="mp-chat-lvl mono">{timeStr}</span>
                  </div>
                  {sharedReport ? (
                    <ChatSharedReportCard
                      report={sharedReport}
                      onJumpToCoordinates={handleJumpCoordinate}
                    />
                  ) : (
                    <div>{renderMessageTextWithCoords(m.text)}</div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {errorText && <div className="mp-chat-error">{errorText}</div>}

        {showingServerEvents ? (
          <div className="mp-chat-readonly-bar">
            {t('chat.readonlyFeed')}
          </div>
        ) : (
          <form className="mp-chat-form" onSubmit={handleSubmit} autoComplete="off">
            <input
              className="mp-chat-input"
              type="text"
              maxLength={240}
              placeholder={
                showingAlliance && myAllianceTag
                  ? `${t('chat.placeholderAlliance')} [${myAllianceTag}]...`
                  : showingAlliance
                    ? t('chat.placeholderAlliance')
                    : t('chat.placeholderWorld')
              }
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button className="mp-chat-send" type="submit">
              {t('chat.send')}
            </button>
          </form>
        )}
      </aside>
    </>
  );

  return portalHost ? createPortal(content, portalHost) : null;
};
