import React, { useEffect, useMemo, useState } from 'react';
import { HUD_ICONS } from '../game/hudIcons';
import { createPortal } from 'react-dom';
import type { ResourceStock } from '../game/gameRuntime';
import { useMailbox } from '../hooks/useMailbox';
import type { ResourceKey } from '../shared/apiTypes';
import {
  addMailEntry,
  subscribeMailbox,
  buildSharedReportPayload,
  filterMailsByTab,
  formatFullMailDateTime,
  formatMailShareText,
  hasUnclaimedMailReward,
  MAIL_CATEGORY_META,
  RESOURCE_MAIL_LABELS,
  sharedReportToMailEntry,
  stripSharedReportToken,
  subscribeOpenSharedReport,
  type MailEntry,
  type MailFilterTab,
  type MailRewardItem,
  type SharedReportPayload,
} from '../shared/mailboxStore';
import { BattleReportView } from './BattleReportView';
import { cleanBattleReport } from '../shared/battleReport';
import { DamageRankList } from './DamageRankList';
import { MailboxCombatReportView } from './MailboxCombatReportView';
import { FightCompanions } from './FightCompanions';
import { MailboxScoutReportView } from './MailboxScoutReportView';
import { useI18n } from '../shared/i18n';
import { localizeMail, tm } from '../shared/mailI18n';

export interface MailboxRewardGrantPayload {
  resources: Partial<ResourceStock>;
  sapphires: number;
  items: MailRewardItem[];
}

export interface MailboxDrawerProps {
  visible?: boolean;
  onJumpToCoordinates?: (tileX: number, tileY: number) => void;
  onGrantResources?: (resources: Partial<ResourceStock>) => void;
  onGrantRewards?: (payload: MailboxRewardGrantPayload) => void;
  onShareToWorldChat?: (
    text: string,
    sharedReport?: SharedReportPayload
  ) => Promise<unknown> | void;
  onShareToAllianceChat?: (
    text: string,
    sharedReport?: SharedReportPayload
  ) => Promise<unknown> | void;
}

const MailListBadgeIcon: React.FC<{ mail: MailEntry }> = ({ mail }) => {
  if (mail.category === 'combat') {
    if (mail.combatRole === 'defender') {
      return (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-sky-400/55 bg-gradient-to-b from-[#1a2c3e] to-[#0f1822] text-sky-200 shadow-inner">
          <svg
            className="h-6 w-6"
            viewBox="0 0 24 24"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        </div>
      );
    }
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-amber-400/60 bg-gradient-to-b from-[#3d2116] to-[#1d100b] text-amber-300 shadow-inner">
        <svg
          className="h-6 w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" />
          <line x1="13" y1="19" x2="19" y2="13" />
          <line x1="16" y1="16" x2="20" y2="20" />
          <line x1="19" y1="21" x2="21" y2="19" />
          <polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5" />
          <line x1="5" y1="14" x2="9" y2="18" />
          <line x1="7" y1="17" x2="4" y2="20" />
          <line x1="3" y1="19" x2="5" y2="21" />
        </svg>
      </div>
    );
  }

  if (mail.category === 'scout') {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-sky-400/60 bg-gradient-to-b from-[#173042] to-[#0d1b26] text-sky-300 shadow-inner">
        <svg
          className="h-6 w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 10h4" />
          <path d="M19 7V4a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3" />
          <path d="M20 21a2 2 0 0 0 2-2v-3.851c0-1.39-2-2.962-2-4.829V8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v11a2 2 0 0 0 2 2z" />
          <path d="M 22 16 L 2 16" />
          <path d="M4 21a2 2 0 0 1-2-2v-3.851c0-1.39 2-2.962 2-4.829V8a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2z" />
          <path d="M9 7V4a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v3" />
        </svg>
      </div>
    );
  }

  if (mail.category === 'gather') {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-amber-500/50 bg-gradient-to-b from-[#332414] to-[#1a120a] text-amber-300 shadow-inner">
        <svg
          className="h-6 w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m14 4 6 6-2 2-6-6 2-2Z" />
          <path d="M12 10 4 18l2 2 8-8" />
          <path d="M4 20h16" />
        </svg>
      </div>
    );
  }

  if (mail.category === 'alliance') {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-purple-400/55 bg-gradient-to-b from-[#2e1a3d] to-[#170d20] text-purple-300 shadow-inner">
        <svg
          className="h-6 w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
          <line x1="4" y1="22" x2="4" y2="15" />
        </svg>
      </div>
    );
  }

  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-emerald-400/55 bg-gradient-to-b from-[#163326] to-[#0b1b14] text-emerald-300 shadow-inner">
      <svg
        className="h-6 w-6"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="8" width="18" height="4" rx="1" />
        <path d="M12 8v13" />
        <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
        <path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" />
      </svg>
    </div>
  );
};

function formatDeNum(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('de-DE');
}

function summarizeRewardText(
  resources: Partial<Record<ResourceKey, number>>,
  sapphires: number,
  itemCount: number
): string {
  const parts: string[] = [];
  for (const rk of ['meat', 'wood', 'stone', 'fur'] as ResourceKey[]) {
    const amt = Math.floor(Number(resources[rk] || 0));
    if (amt > 0) parts.push(tm(`+${formatDeNum(amt)} ${RESOURCE_MAIL_LABELS[rk]}`));
  }
  if (sapphires > 0) parts.push(tm(`+${formatDeNum(sapphires)} Saphire`));
  if (itemCount > 0) {
    parts.push(tm(`+${formatDeNum(itemCount)} ${itemCount === 1 ? 'Gegenstand' : 'Gegenstände'}`));
  }
  return parts.join(', ');
}

export const MailboxDrawer: React.FC<MailboxDrawerProps> = ({
  visible = true,
  onJumpToCoordinates,
  onGrantResources,
  onGrantRewards,
  onShareToWorldChat,
  onShareToAllianceChat,
}) => {
  // Postfach mit dem Server abgleichen: beim Start, kurz nach jeder Änderung und jede Minute.
  useEffect(() => {
    const sync = () => void window.DinoMultiplayer?.syncMailbox();
    let soon: number | undefined;
    const unsubscribe = subscribeMailbox(() => {
      window.clearTimeout(soon);
      soon = window.setTimeout(sync, 2000);
    });
    const start = window.setTimeout(sync, 3000);
    const every = window.setInterval(sync, 60_000);
    return () => {
      unsubscribe();
      window.clearTimeout(soon);
      window.clearTimeout(start);
      window.clearInterval(every);
    };
  }, []);
  const {
    entries,
    unreadCount,
    unreadWarsCount,
    unreadAllianceCount,
    unreadSystemCount,
    unreadReportsCount,
    unreadStarredCount,
    unclaimedCount,
    markRead,
    toggleStar,
    markAllRead,
    claimReward,
    claimAllRewards,
    deleteMail,
    deleteRead,
  } = useMailbox();

  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<MailFilterTab>('wars');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [externalSharedMail, setExternalSharedMail] = useState<MailEntry | null>(null);
  const [openedFromChat, setOpenedFromChat] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(
    null
  );
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);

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
    if (!visible && !openedFromChat) setOpen(false);
  }, [visible, openedFromChat]);

  useEffect(() => {
    return subscribeOpenSharedReport((payload) => {
      const converted = sharedReportToMailEntry(payload);
      setExternalSharedMail(converted);
      setSelectedId(converted.id);
      setOpenedFromChat(true);
      setShareMenuOpen(false);
      setStatusNotice(null);
      setOpen(true);
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openedFromChat) {
          setExternalSharedMail(null);
          setSelectedId(null);
          setOpenedFromChat(false);
          setOpen(false);
        } else if (selectedId || externalSharedMail) {
          setExternalSharedMail(null);
          setSelectedId(null);
        } else {
          setOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, selectedId, externalSharedMail, openedFromChat]);

  const filteredEntries = useMemo(
    () => filterMailsByTab(entries, activeTab),
    [entries, activeTab]
  );

  const selectedMail: MailEntry | null = useMemo(() => {
    if (selectedId) {
      const found = entries.find((m) => m.id === selectedId);
      if (found) return found;
    }
    return externalSharedMail;
  }, [entries, selectedId, externalSharedMail]);

  const isSelectedInOwnMailbox = useMemo(() => {
    if (!selectedMail) return false;
    return entries.some((m) => m.id === selectedMail.id);
  }, [entries, selectedMail]);

  const selectedIndexInTab = useMemo(() => {
    if (!selectedMail || !isSelectedInOwnMailbox) return -1;
    return filteredEntries.findIndex((m) => m.id === selectedMail.id);
  }, [filteredEntries, selectedMail, isSelectedInOwnMailbox]);

  const handleSelectMail = (mail: MailEntry) => {
    setStatusNotice(null);
    setShareMenuOpen(false);
    setOpenedFromChat(false);
    setExternalSharedMail(null);
    setSelectedId(mail.id);
    if (!mail.read) {
      markRead(mail.id);
    }
  };

  const handleStepMail = (delta: -1 | 1) => {
    if (selectedIndexInTab < 0) return;
    const nextIdx = selectedIndexInTab + delta;
    if (nextIdx >= 0 && nextIdx < filteredEntries.length) {
      handleSelectMail(filteredEntries[nextIdx]);
    }
  };

  const handleClaimSingle = (mailId: string) => {
    const res = claimReward(mailId);
    if (!res.ok) {
      setStatusNotice({
        kind: 'warn',
        text: tm(res.reason || 'Belohnung konnte nicht eingesammelt werden.'),
      });
      return;
    }
    if (onGrantRewards) {
      onGrantRewards({
        resources: res.claimedResources,
        sapphires: res.claimedSapphires,
        items: res.claimedItems,
      });
    } else if (onGrantResources && Object.keys(res.claimedResources).length > 0) {
      onGrantResources(res.claimedResources);
    }
    const summary = summarizeRewardText(
      res.claimedResources,
      res.claimedSapphires,
      res.claimedItems.reduce((s, it) => s + it.quantity, 0)
    );
    setStatusNotice({
      kind: 'ok',
      text: tm(summary ? `Belohnung eingesammelt: ${summary}.` : 'Belohnung eingesammelt.'),
    });
  };

  const handleReadAndClaimAll = () => {
    markAllRead(activeTab);
    const res = claimAllRewards(true);
    const hasRes = Object.values(res.totalResources).some((v) => v > 0);
    const hasAnyReward = hasRes || res.totalSapphires > 0 || res.totalItems.length > 0;
    if (onGrantRewards && hasAnyReward) {
      onGrantRewards({
        resources: res.totalResources,
        sapphires: res.totalSapphires,
        items: res.totalItems,
      });
    } else if (onGrantResources && hasRes) {
      onGrantResources(res.totalResources);
    }
    if (res.claimedCount > 0) {
      const summary = summarizeRewardText(
        res.totalResources,
        res.totalSapphires,
        res.totalItems.reduce((s, it) => s + it.quantity, 0)
      );
      setStatusNotice({
        kind: 'ok',
        text: tm(`Alle Nachrichten gelesen & ${res.claimedCount} ${
          res.claimedCount === 1 ? 'Belohnung' : 'Belohnungen'
        } abgeholt${summary ? ` (${summary})` : ''}.`),
      });
    } else {
      setStatusNotice({
        kind: 'ok',
        text: tm('Alle Nachrichten als gelesen markiert.'),
      });
    }
  };

  const handleDeleteSingle = (mailId: string) => {
    if (!isSelectedInOwnMailbox) {
      setExternalSharedMail(null);
      setSelectedId(null);
      if (openedFromChat) {
        setOpenedFromChat(false);
        setOpen(false);
      }
      return;
    }
    const res = deleteMail(mailId);
    if (!res.ok) {
      setStatusNotice({
        kind: 'warn',
        text: tm(res.reason || 'Nachricht konnte nicht gelöscht werden.'),
      });
      return;
    }
    if (selectedId === mailId) {
      setSelectedId(null);
      setExternalSharedMail(null);
    }
    if (openedFromChat) {
      setOpenedFromChat(false);
      setOpen(false);
    } else {
      setStatusNotice({ kind: 'ok', text: tm('Nachricht gelöscht.') });
    }
  };

  const handleDeleteAllRead = () => {
    const res = deleteRead({ keepUnclaimedRewards: true, keepStarred: true, tab: activeTab });
    if (res.removedCount <= 0) {
      setStatusNotice({
        kind: 'warn',
        text: tm('Keine gelesenen Nachrichten (ohne Stern oder offene Belohnung) zum Löschen.'),
      });
      return;
    }
    if (selectedMail && selectedMail.read && !hasUnclaimedMailReward(selectedMail) && !selectedMail.starred) {
      setSelectedId(null);
      setExternalSharedMail(null);
    }
    setStatusNotice({
      kind: 'ok',
      text: tm(`${res.removedCount} gelesene ${
        res.removedCount === 1 ? 'Nachricht' : 'Nachrichten'
      } gelöscht.`),
    });
  };

  const handleToggleStar = (mail: MailEntry) => {
    if (!isSelectedInOwnMailbox) {
      const saved = addMailEntry({
        id: mail.id,
        category: mail.category,
        title: mail.title,
        sender: mail.sender,
        summary: mail.summary,
        body: mail.body,
        createdAt: mail.createdAt,
        read: true,
        starred: true,
        combatRole: mail.combatRole,
        coordinates: mail.coordinates,
        outcome: mail.outcome,
        scoutDetail: mail.scoutDetail,
        combatDetail: mail.combatDetail,
        battle: mail.battle,
      });
      setExternalSharedMail(saved);
      setSelectedId(saved.id);
      setStatusNotice({
        kind: 'ok',
        text: tm('Geteilter Bericht im Postfach unter „Stern“ gespeichert.'),
      });
      return;
    }
    const willBeStarred = !mail.starred;
    toggleStar(mail.id);
    setStatusNotice({
      kind: 'ok',
      text: willBeStarred
        ? tm('Nachricht im Tab „Stern“ gespeichert.')
        : tm('Stern-Markierung entfernt.'),
    });
  };

  const selectedBattle = useMemo(() => cleanBattleReport(selectedMail?.battle), [selectedMail?.battle]);

  const handleShareMail = async (channel: 'world' | 'alliance' | 'copy', mail: MailEntry) => {
    const text = formatMailShareText(mail);
    const sharedPayload = buildSharedReportPayload(mail) || undefined;
    setShareMenuOpen(false);
    try {
      if (channel === 'world' && onShareToWorldChat) {
        const res = (await onShareToWorldChat(text, sharedPayload)) as
          | { ok?: boolean; error?: string }
          | undefined;
        if (res && res.ok === false) {
          setStatusNotice({
            kind: 'warn',
            text: res.error || tm('Bericht konnte nicht im Welt-Chat geteilt werden.'),
          });
          return;
        }
        setStatusNotice({
          kind: 'ok',
          text: tm('Bericht als klickbare Karte im Welt-Chat geteilt!'),
        });
        return;
      }
      if (channel === 'alliance' && onShareToAllianceChat) {
        const res = (await onShareToAllianceChat(text, sharedPayload)) as
          | { ok?: boolean; error?: string }
          | undefined;
        if (res && res.ok === false) {
          setStatusNotice({
            kind: 'warn',
            text: res.error || tm('Bericht konnte nicht im Allianz-Chat geteilt werden.'),
          });
          return;
        }
        setStatusNotice({
          kind: 'ok',
          text: tm('Bericht als klickbare Karte im Allianz-Chat geteilt!'),
        });
        return;
      }
      const cleanCopy = stripSharedReportToken(text);
      await navigator.clipboard?.writeText(cleanCopy);
      setStatusNotice({ kind: 'ok', text: tm('Bericht in die Zwischenablage kopiert!') });
    } catch {
      setStatusNotice({ kind: 'ok', text: tm(`Geteilt: ${stripSharedReportToken(text)}`) });
    }
  };

  const handleJumpCoords = (x: number, y: number) => {
    setOpen(false);
    setSelectedId(null);
    setExternalSharedMail(null);
    setOpenedFromChat(false);
    onJumpToCoordinates?.(x, y);
  };

  if (!visible && !open) return null;

  const badgeCount = unreadCount + (unreadCount === 0 ? unclaimedCount : 0);

  const systemBadgeCount = entries.filter(
    (m) => (m.category === 'system' || m.category === 'reward') && (!m.read || hasUnclaimedMailReward(m))
  ).length;

  const tabs: Array<{ id: MailFilterTab; label: string; badge: number }> = [
    { id: 'wars', label: t('mail.tab.wars'), badge: unreadWarsCount },
    { id: 'alliance', label: t('mail.tab.alliance'), badge: unreadAllianceCount },
    { id: 'system', label: t('mail.tab.system'), badge: Math.max(unreadSystemCount, systemBadgeCount) },
    { id: 'reports', label: t('mail.tab.reports'), badge: unreadReportsCount },
    { id: 'starred', label: t('mail.tab.starred'), badge: unreadStarredCount },
  ];

  const fabButton = (
    <button
      type="button"
      onClick={() => {
        setStatusNotice(null);
        setOpenedFromChat(false);
        setExternalSharedMail(null);
        setOpen(true);
      }}
      aria-label={t('hud.mailbox')}
      style={{
        position: 'absolute',
        right: 12,
        bottom: 'calc(var(--nav-h, 58px) + 56px + env(safe-area-inset-bottom, 0px))',
        zIndex: 42,
      }}
      className="mail-fab inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-amber-400/35 bg-gradient-to-b from-[#241b16]/95 to-[#140f0c]/95 px-2.5 text-xs font-bold text-amber-50 shadow-[0_8px_20px_rgba(0,0,0,0.48)] transition-transform hover:border-amber-400/60 hover:brightness-110 active:translate-y-px"
    >
      <span className="relative inline-flex items-center justify-center text-amber-300">
        <svg className="gi" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: HUD_ICONS.mail }} />
        {badgeCount > 0 && (
          <span className="mono absolute -right-2 -top-2 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-[#18120e] bg-red-600 px-1 text-[10px] font-extrabold leading-none text-white tabular-nums">
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </span>
      <span className="whitespace-nowrap">{t('hud.mailbox')}</span>
    </button>
  );

  const modalOverlay = open
    ? createPortal(
        <div
          className="fixed inset-0 z-[1350] flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={tm('Nachrichten und Berichte')}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedId(null);
              setExternalSharedMail(null);
              setOpenedFromChat(false);
              setOpen(false);
            }
          }}
        >
          <div className="ui-window flex h-[min(740px,92vh)] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border-2 border-amber-500/40 bg-[#140f0c] text-stone-100 shadow-[0_28px_70px_rgba(0,0,0,0.9)]">
            {/* Obere Titelleiste: Zurück-Pfeil links, "Nachrichten", Schließen rechts */}
            <div className="flex items-center justify-between gap-3 border-b border-amber-500/25 bg-gradient-to-r from-[#2b1a11] via-[#1f140e] to-[#2b1a11] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (openedFromChat) {
                      setExternalSharedMail(null);
                      setSelectedId(null);
                      setOpenedFromChat(false);
                      setShareMenuOpen(false);
                      setStatusNotice(null);
                      setOpen(false);
                    } else if (selectedMail) {
                      setSelectedId(null);
                      setExternalSharedMail(null);
                      setShareMenuOpen(false);
                      setStatusNotice(null);
                    } else {
                      setOpen(false);
                    }
                  }}
                  aria-label={
                    openedFromChat
                      ? tm('Zurück zum Chat')
                      : selectedMail
                        ? tm('Zurück zur Nachrichtenliste')
                        : tm('Postfach schließen')
                  }
                  className="flex h-8 w-9 items-center justify-center rounded-lg border border-amber-400/45 bg-gradient-to-b from-[#3b2518] to-[#21150e] text-amber-200 shadow-sm transition-transform hover:brightness-110 active:scale-95"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold tracking-wide text-amber-50 sm:text-lg">
                    {t('mail.title')}
                  </h2>
                  {openedFromChat && (
                    <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                      {t('mail.sharedChatReport')}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setExternalSharedMail(null);
                  setOpenedFromChat(false);
                  setOpen(false);
                }}
                aria-label={tm('Schließen')}
                className="ui-close flex h-8 w-8 items-center justify-center rounded-lg border border-stone-700 bg-[#221813] text-stone-300 transition-colors hover:border-amber-400/50 hover:text-white"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* 5 Reiter-Tabs in der Listenansicht: Kriege, Allianz, System, Berichte, Stern */}
            {!selectedMail && (
              <div
                className="grid grid-cols-5 gap-1 border-b border-amber-500/30 bg-[#1a130e] px-2 pt-2"
                role="tablist"
                aria-label={tm('Nachrichten-Kategorien')}
              >
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setSelectedId(null);
                        setStatusNotice(null);
                      }}
                      className={`relative flex items-center justify-center rounded-t-xl border-x border-t px-1.5 py-2 text-xs font-extrabold transition-all ${
                        active
                          ? 'border-amber-400/60 bg-gradient-to-b from-amber-500/30 to-[#241912] text-amber-100 shadow-sm'
                          : 'border-stone-800 bg-[#130e0b] text-stone-400 hover:bg-[#1d1510] hover:text-stone-200'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.badge > 0 && (
                        <span className="mono absolute -right-1 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-[#140f0c] bg-red-600 px-1 text-[10px] font-black leading-none text-white shadow tabular-nums">
                          {tab.badge > 99 ? '99+' : tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Status-Meldung */}
            {statusNotice && (
              <div
                role="status"
                className={`border-b px-4 py-2 text-xs font-semibold ${
                  statusNotice.kind === 'ok'
                    ? 'border-emerald-500/35 bg-emerald-950/60 text-emerald-200'
                    : 'border-amber-500/40 bg-amber-950/60 text-amber-200'
                }`}
              >
                {statusNotice.text}
              </div>
            )}

            {/* Hauptbereich: Entweder Nachrichten-Liste ODER Detailansicht */}
            {!selectedMail ? (
              <>
                <div className="flex-1 space-y-2 overflow-y-auto bg-[#120d0a] p-3">
                  {filteredEntries.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-6 py-14 text-center">
                      <div className="text-sm font-bold text-stone-300">
                        {t('mail.emptyTitle', {
                          tab: tabs.find((tabItem) => tabItem.id === activeTab)?.label || t('mail.title'),
                        })}
                      </div>
                      <p className="mt-1 max-w-xs text-xs text-stone-500">
                        {t('mail.emptySub')}
                      </p>
                    </div>
                  ) : (
                    filteredEntries.map((mail) => {
                      const hasReward = hasUnclaimedMailReward(mail);
                      return (
                        <button
                          key={mail.id}
                          type="button"
                          onClick={() => handleSelectMail(mail)}
                          className={`group relative flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
                            mail.read
                              ? 'border-stone-800/90 bg-[#1a130f]/90 hover:border-stone-700 hover:bg-[#221914]'
                              : 'border-amber-500/50 bg-gradient-to-r from-[#2c1e15] via-[#241811] to-[#1e150f] shadow-[0_4px_14px_rgba(0,0,0,0.45)] hover:border-amber-400/80'
                          }`}
                        >
                          <MailListBadgeIcon mail={mail} />

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`truncate text-sm ${
                                  mail.read
                                    ? 'font-bold text-stone-200'
                                    : 'font-extrabold text-amber-50'
                                }`}
                              >
                                {tm(mail.title)}
                              </span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {mail.starred && (
                                  <span
                                    className="text-xs text-amber-400"
                                    title={tm('Mit Stern markiert')}
                                  >
                                    ★
                                  </span>
                                )}
                                {hasReward && (
                                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                                    🎁
                                  </span>
                                )}
                                {!mail.read && (
                                  <span
                                    className="h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]"
                                    title={tm('Ungelesen')}
                                  />
                                )}
                              </div>
                            </div>

                            <p className="mt-0.5 truncate text-xs font-medium text-stone-300/90">
                              {tm(mail.summary)}
                            </p>

                            <div className="mono mt-1 text-[11px] font-semibold text-amber-200/60 tabular-nums">
                              {formatFullMailDateTime(mail.createdAt)}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Untere Aktionsleiste in der Listenansicht: "Alle gelesenen Nachrichten löschen" & "Lesen & Alles Nehmen" */}
                <div className="grid grid-cols-2 gap-2.5 border-t border-amber-500/30 bg-gradient-to-r from-[#231710] via-[#1b120d] to-[#231710] px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={handleDeleteAllRead}
                    className="flex items-center justify-center gap-2 rounded-xl border border-stone-700/90 bg-[#17110d] px-3 py-2 text-left text-xs font-extrabold text-stone-200 transition-colors hover:border-red-500/50 hover:bg-red-950/35 hover:text-red-200"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-stone-600/80 bg-[#261b14] text-amber-300">
                      🗑️
                    </span>
                    <span className="leading-tight">
                      {t('mail.deleteRead')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleReadAndClaimAll}
                    className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/55 bg-gradient-to-b from-[#3a2618] to-[#22160e] px-3 py-2 text-left text-xs font-extrabold text-amber-100 transition-transform hover:border-amber-300 hover:brightness-110 active:scale-[0.99]"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-400/50 bg-amber-600/25 text-amber-200">
                      ✉️
                    </span>
                    <span className="leading-tight">{t('mail.readAndClaimAll')}</span>
                  </button>
                </div>
              </>
            ) : (
              /* Detailansicht (Spähbericht, Kampfbericht oder System-/Belohnungsbrief) */
              <>
                <div className="relative flex-1 overflow-y-auto bg-[#120d0a] px-3.5 py-3">
                  {/* Vorherige / Nächste Nachricht Pfeile links/rechts */}
                  {selectedIndexInTab > 0 && (
                    <button
                      type="button"
                      onClick={() => handleStepMail(-1)}
                      aria-label={tm('Vorherige Nachricht')}
                      className="fixed left-[max(12px,calc(50%-252px))] top-1/2 z-20 flex h-9 w-7 -translate-y-1/2 items-center justify-center rounded-lg border border-amber-400/50 bg-[#271a12]/90 text-sm font-black text-amber-200 shadow-lg hover:bg-[#382519]"
                    >
                      ‹
                    </button>
                  )}
                  {selectedIndexInTab >= 0 &&
                    selectedIndexInTab < filteredEntries.length - 1 && (
                      <button
                        type="button"
                        onClick={() => handleStepMail(1)}
                        aria-label={tm('Nächste Nachricht')}
                        className="fixed right-[max(12px,calc(50%-252px))] top-1/2 z-20 flex h-9 w-7 -translate-y-1/2 items-center justify-center rounded-lg border border-amber-400/50 bg-[#271a12]/90 text-sm font-black text-amber-200 shadow-lg hover:bg-[#382519]"
                      >
                        ›
                      </button>
                    )}

                  {selectedBattle ? (
                    <BattleReportView mail={selectedMail} report={selectedBattle} onJumpToCoordinates={handleJumpCoords} />
                  ) : selectedMail.scoutDetail ? (
                    <MailboxScoutReportView
                      mail={localizeMail(selectedMail)}
                      detail={localizeMail(selectedMail.scoutDetail)}
                      onJumpToCoordinates={handleJumpCoords}
                    />
                  ) : selectedMail.combatDetail ? (
                    <MailboxCombatReportView
                      mail={localizeMail(selectedMail)}
                      detail={localizeMail(selectedMail.combatDetail)}
                      onJumpToCoordinates={handleJumpCoords}
                    />
                  ) : (
                    /* Standard-Detailansicht für System-, Sammel-, Allianz- und Belohnungsbriefe */
                    (() => {
                      const meta =
                        MAIL_CATEGORY_META[selectedMail.category] || MAIL_CATEGORY_META.system;
                      const rewardUnclaimed = hasUnclaimedMailReward(selectedMail);
                      const rewardResources = selectedMail.rewards?.resources || {};
                      const resourceEntries = (
                        ['meat', 'wood', 'stone', 'fur'] as ResourceKey[]
                      )
                        .map((rk) => ({
                          key: rk,
                          label: RESOURCE_MAIL_LABELS[rk],
                          amount: Math.max(0, Math.floor(Number(rewardResources[rk] || 0))),
                        }))
                        .filter((r) => r.amount > 0);

                      return (
                        <div className="flex flex-col gap-3.5 pb-4">
                          <div className="rounded-xl border border-stone-700/80 bg-[#1a130e] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-400">
                              <span style={{ color: meta.accent }} className="font-bold">
                                {tm(meta.label)} · {tm(selectedMail.sender)}
                              </span>
                              <span className="mono tabular-nums">
                                {formatFullMailDateTime(selectedMail.createdAt)}
                              </span>
                            </div>

                            <h3 className="mt-1.5 text-base font-extrabold text-amber-50">
                              {tm(selectedMail.title)}
                            </h3>

                            <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-stone-300">
                              {tm(selectedMail.body)}
                            </p>

                            {selectedMail.stats && selectedMail.stats.length > 0 && (
                              <div className="mt-4 divide-y divide-stone-800/80 border-y border-stone-800 text-xs">
                                {selectedMail.stats.map((st, idx) => (
                                  <div
                                    key={`${st.label}-${idx}`}
                                    className="flex items-center justify-between gap-3 py-2"
                                  >
                                    <span className="text-stone-400">{tm(st.label)}</span>
                                    <span
                                      className={`mono font-bold tabular-nums ${
                                        st.tone === 'good'
                                          ? 'text-emerald-300'
                                          : st.tone === 'warn'
                                            ? 'text-amber-300'
                                            : st.tone === 'bad'
                                              ? 'text-red-300'
                                              : 'text-stone-100'
                                      }`}
                                    >
                                      {st.value}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {selectedMail.ranking && (
                              <div className="mt-4">
                                <h4 className="mb-2 text-sm font-extrabold text-amber-200">{tm('Schaden in dieser Rallye')}</h4>
                                <DamageRankList rows={selectedMail.ranking} myUid={window.DinoMultiplayer?.getSession?.()?.uid ?? ''} />
                              </div>
                            )}

                            {selectedMail.companions && (
                              <div className="mt-4">
                                <FightCompanions list={selectedMail.companions} />
                              </div>
                            )}

                            {selectedMail.coordinates && (
                              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-[#140f0c] px-3.5 py-2.5">
                                <div>
                                  <div className="text-[11px] font-medium text-stone-400">
                                    {tm(selectedMail.coordinates.label || 'Ort auf der Weltkarte')}
                                  </div>
                                  <div className="mono text-xs font-extrabold text-amber-200 tabular-nums">
                                    X:{selectedMail.coordinates.x} Y:{selectedMail.coordinates.y}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleJumpCoords(
                                      selectedMail.coordinates!.x,
                                      selectedMail.coordinates!.y
                                    )
                                  }
                                  className="rounded-lg border border-amber-400/55 bg-amber-600/20 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-600/35 hover:text-white"
                                >
                                  {tm('Auf Weltkarte zeigen')}
                                </button>
                              </div>
                            )}
                          </div>

                          {selectedMail.rewards && (
                            <div className="rounded-xl border border-amber-500/35 bg-[#1b140f] p-4">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold text-amber-200">
                                  {tm('Belohnungs-Anhang')}
                                </span>
                                <span
                                  className={`text-xs font-bold ${
                                    rewardUnclaimed ? 'text-emerald-300' : 'text-stone-500'
                                  }`}
                                >
                                  {rewardUnclaimed
                                    ? tm('Bereit zum Einsammeln')
                                    : tm('Bereits eingesammelt')}
                                </span>
                              </div>

                              <div className="mt-3 grid grid-cols-2 gap-2">
                                {resourceEntries.map((r) => (
                                  <div
                                    key={r.key}
                                    className="flex items-center justify-between rounded-lg bg-[#120d0a] px-3 py-2 text-xs"
                                  >
                                    <span className="text-stone-400">{tm(r.label)}</span>
                                    <span className="mono font-bold text-amber-200 tabular-nums">
                                      +{formatDeNum(r.amount)}
                                    </span>
                                  </div>
                                ))}
                                {selectedMail.rewards.sapphires &&
                                  selectedMail.rewards.sapphires > 0 && (
                                    <div className="flex items-center justify-between rounded-lg bg-[#120d0a] px-3 py-2 text-xs">
                                      <span className="text-stone-400">{tm('Saphire')}</span>
                                      <span className="mono font-bold text-sky-300 tabular-nums">
                                        +{formatDeNum(selectedMail.rewards.sapphires)}
                                      </span>
                                    </div>
                                  )}
                                {(selectedMail.rewards.items || []).map((item) => (
                                  <div
                                    key={item.id}
                                    className="flex items-center justify-between gap-2 rounded-lg bg-[#120d0a] px-3 py-2 text-xs"
                                  >
                                    <span className="text-stone-300">{tm(item.label)}</span>
                                    <span className="mono shrink-0 font-bold text-emerald-300 tabular-nums">
                                      ×{formatDeNum(item.quantity)}
                                    </span>
                                  </div>
                                ))}
                              </div>

                              <div className="mt-3.5">
                                {rewardUnclaimed ? (
                                  <button
                                    type="button"
                                    onClick={() => handleClaimSingle(selectedMail.id)}
                                    className="w-full rounded-xl border border-amber-300/70 bg-gradient-to-b from-amber-500 to-amber-700 px-4 py-2.5 text-xs font-extrabold text-stone-950 shadow transition-transform hover:brightness-110 active:scale-[0.99]"
                                  >
                                    {tm('Belohnung einsammeln')}
                                  </button>
                                ) : (
                                  <div className="rounded-lg border border-stone-800 bg-[#120d0a] px-3 py-2 text-center text-xs font-semibold text-stone-500">
                                    {tm('Belohnung wurde deinem Dorflager gutgeschrieben')}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )}
                </div>

                {/* Untere Aktionsleiste in der Detailansicht: Löschen | Stern | Teilen */}
                <div className="relative border-t border-amber-500/30 bg-gradient-to-r from-[#231710] via-[#1b120d] to-[#231710] px-4 py-2.5">
                  {shareMenuOpen && (
                    <div className="absolute bottom-14 right-4 z-30 flex flex-col gap-1.5 rounded-xl border border-amber-400/50 bg-[#1d140e] p-2 shadow-2xl">
                      <button
                        type="button"
                        onClick={() => void handleShareMail('world', selectedMail)}
                        className="rounded-lg border border-stone-700 bg-[#2a1d14] px-3 py-1.5 text-left text-xs font-bold text-amber-100 hover:border-amber-400/60"
                      >
                        🌍 {tm('Im Welt-Chat teilen')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareMail('alliance', selectedMail)}
                        className="rounded-lg border border-stone-700 bg-[#2a1d14] px-3 py-1.5 text-left text-xs font-bold text-amber-100 hover:border-amber-400/60"
                      >
                        🛡️ {tm('Im Allianz-Chat teilen')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareMail('copy', selectedMail)}
                        className="rounded-lg border border-stone-700 bg-[#2a1d14] px-3 py-1.5 text-left text-xs font-bold text-stone-300 hover:border-amber-400/60"
                      >
                        📋 {tm('Bericht kopieren')}
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteSingle(selectedMail.id)}
                      className="flex items-center justify-center gap-2 rounded-xl border border-stone-700/90 bg-[#16100c] px-3 py-2 text-xs font-extrabold text-stone-200 transition-colors hover:border-red-500/55 hover:bg-red-950/35 hover:text-red-200"
                    >
                      <span className="text-sm">{isSelectedInOwnMailbox ? '🗑️' : '↩️'}</span>
                      <span>{isSelectedInOwnMailbox ? t('mail.delete') : t('common.close')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleStar(selectedMail)}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                        selectedMail.starred
                          ? 'border-amber-400/80 bg-amber-500/25 text-amber-200'
                          : 'border-stone-700/90 bg-[#16100c] text-stone-200 hover:border-amber-400/50 hover:text-amber-100'
                      }`}
                    >
                      <span className="text-sm">{selectedMail.starred ? '★' : '☆'}</span>
                      <span>{t('mail.star')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShareMenuOpen((prev) => !prev)}
                      className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-[#251912] px-3 py-2 text-xs font-extrabold text-amber-100 transition-colors hover:border-amber-300 hover:text-white"
                    >
                      <span className="text-sm">🔗</span>
                      <span>{t('mail.share')}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <>
      {visible && portalHost ? createPortal(fabButton, portalHost) : null}
      {modalOverlay}
    </>
  );
};
