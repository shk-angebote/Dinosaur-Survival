import React, { useEffect, useRef, useState } from 'react';
import { useMultiplayer } from '../hooks/useMultiplayer';
import { ALLIANCE_RANKS } from '../shared/allianceConfig';

interface WorldChatDrawerProps {
  bonfireLevel: number;
}

type ChatChannel = 'world' | 'alliance';

export const WorldChatDrawer: React.FC<WorldChatDrawerProps> = ({ bonfireLevel }) => {
  const {
    session,
    chat,
    myAlliance,
    allianceChat,
    onlinePlayers,
    sendChat,
    sendAllianceChat,
  } = useMultiplayer();
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<ChatChannel>('world');
  const [draft, setDraft] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const lastSeenWorldRef = useRef<string | null>(null);
  const lastSeenAliRef = useRef<string | null>(null);
  const initWorldRef = useRef(false);
  const initAliRef = useRef(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!myAlliance && channel === 'alliance') {
      setChannel('world');
    }
  }, [myAlliance, channel]);

  useEffect(() => {
    const newest = chat.length > 0 ? chat[chat.length - 1] : null;
    if (!newest) return;
    if (!initWorldRef.current) {
      initWorldRef.current = true;
      lastSeenWorldRef.current = newest.messageId;
      return;
    }
    if (open && channel === 'world') {
      lastSeenWorldRef.current = newest.messageId;
      setUnreadCount(0);
    } else if (newest.messageId !== lastSeenWorldRef.current) {
      setUnreadCount((prev) => prev + 1);
      lastSeenWorldRef.current = newest.messageId;
    }
  }, [chat, open, channel]);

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
      setUnreadCount(0);
    } else if (newest.messageId !== lastSeenAliRef.current) {
      setUnreadCount((prev) => prev + 1);
      lastSeenAliRef.current = newest.messageId;
    }
  }, [allianceChat, open, channel]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, channel, chat.length, allianceChat.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setUnreadCount(0);
        if (chat.length > 0) {
          lastSeenWorldRef.current = chat[chat.length - 1].messageId;
        }
        if (allianceChat.length > 0) {
          lastSeenAliRef.current = allianceChat[allianceChat.length - 1].messageId;
        }
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const onlineCount = Math.max(1, onlinePlayers || 1);
  const showingAlliance = channel === 'alliance' && Boolean(myAlliance);

  return (
    <>
      <button
        type="button"
        className="mp-chat-fab"
        aria-label="Chat öffnen"
        onClick={handleToggle}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        <span>{myAlliance ? 'Chat' : 'Welt-Chat'}</span>
        {!open && unreadCount > 0 && (
          <span className="mp-chat-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>

      <aside
        className={`mp-chat-drawer${open ? ' open' : ''}`}
        aria-label="Welt- und Allianz-Chat"
      >
        <div className="mp-chat-head">
          <div>
            <span className="mp-chat-title">
              {showingAlliance && myAlliance ? `[${myAlliance.tag}] Allianz-Chat` : 'Welt-Chat'}
            </span>
            <span className="mp-chat-online">
              {showingAlliance && myAlliance
                ? `${myAlliance.memberCount} Mitglieder · Privat`
                : `${onlineCount} ${onlineCount === 1 ? 'Stamm' : 'Stämme'} online`}
            </span>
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

        {myAlliance && (
          <div className="mp-chat-channels" role="tablist" aria-label="Chat-Kanal">
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'world'}
              className={`mp-chat-chan-btn${channel === 'world' ? ' active' : ''}`}
              onClick={() => {
                setChannel('world');
                setErrorText(null);
              }}
            >
              Welt-Chat
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'alliance'}
              className={`mp-chat-chan-btn${channel === 'alliance' ? ' active' : ''}`}
              onClick={() => {
                setChannel('alliance');
                setErrorText(null);
              }}
            >
              Allianz [{myAlliance.tag}]
            </button>
          </div>
        )}

        <div className="mp-chat-list" ref={listRef}>
          {showingAlliance ? (
            allianceChat.length === 0 ? (
              <div style={{ fontSize: 12, color: '#a8a29e', textAlign: 'center', marginTop: 24 }}>
                Noch keine Nachrichten im Allianz-Chat.
              </div>
            ) : (
              allianceChat.map((m) => {
                const isMine = session.uid === m.uid;
                const rMeta = ALLIANCE_RANKS[m.rank] || ALLIANCE_RANKS[1];
                const dt = new Date(m.createdAt || Date.now());
                const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
                  dt.getMinutes()
                ).padStart(2, '0')}`;
                return (
                  <div
                    key={m.messageId}
                    className={`mp-chat-msg${isMine ? ' is-mine' : ''}${
                      m.isSystem ? ' is-system' : ''
                    }`}
                  >
                    <div className="mp-chat-msg-meta">
                      <span className="mp-chat-sender">
                        {m.tribeName || 'Stamm'}
                        {!m.isSystem && (
                          <span className="mp-chat-lvl" style={{ color: rMeta.color }}>
                            {' '}
                            · {rMeta.code} {rMeta.name}
                          </span>
                        )}
                      </span>
                      <span className="mp-chat-lvl mono">{timeStr}</span>
                    </div>
                    <div>{m.text}</div>
                  </div>
                );
              })
            )
          ) : chat.length === 0 ? (
            <div style={{ fontSize: 12, color: '#a8a29e', textAlign: 'center', marginTop: 24 }}>
              Noch keine Nachrichten im Welt-Chat.
            </div>
          ) : (
            chat.map((m) => {
              const isMine = session.uid === m.uid;
              const dt = new Date(m.createdAt || Date.now());
              const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
                dt.getMinutes()
              ).padStart(2, '0')}`;
              return (
                <div key={m.messageId} className={`mp-chat-msg${isMine ? ' is-mine' : ''}`}>
                  <div className="mp-chat-msg-meta">
                    <span className="mp-chat-sender">
                      {m.tribeName || 'Stamm'}{' '}
                      <span className="mp-chat-lvl">· Feuer St.{m.bonfireLevel || 1}</span>
                    </span>
                    <span className="mp-chat-lvl mono">{timeStr}</span>
                  </div>
                  <div>{m.text}</div>
                </div>
              );
            })
          )}
        </div>

        {errorText && (
          <div style={{ padding: '4px 10px', fontSize: 11, color: '#fca5a5' }}>{errorText}</div>
        )}

        <form className="mp-chat-form" onSubmit={handleSubmit} autoComplete="off">
          <input
            className="mp-chat-input"
            type="text"
            maxLength={240}
            placeholder={
              showingAlliance && myAlliance
                ? `Nachricht an [${myAlliance.tag}]...`
                : 'Nachricht an alle Stämme...'
            }
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className="mp-chat-send" type="submit">
            Senden
          </button>
        </form>
      </aside>
    </>
  );
};
