import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ResourceStock } from '../game/gameRuntime';
import { useMailbox } from '../hooks/useMailbox';
import type { ResourceKey } from '../shared/apiTypes';
import {
  filterMailsByTab,
  formatMailTimestamp,
  hasUnclaimedMailReward,
  MAIL_CATEGORY_META,
  RESOURCE_MAIL_LABELS,
  type MailCategory,
  type MailEntry,
  type MailFilterTab,
} from '../shared/mailboxStore';

export interface MailboxDrawerProps {
  visible?: boolean;
  onJumpToCoordinates?: (tileX: number, tileY: number) => void;
  onGrantResources?: (resources: Partial<ResourceStock>) => void;
}

const CategoryIcon: React.FC<{ category: MailCategory; className?: string }> = ({
  category,
  className = 'h-4 w-4',
}) => {
  switch (category) {
    case 'combat':
      return (
        <svg
          className={className}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" />
          <line x1="13" y1="19" x2="19" y2="13" />
          <line x1="16" y1="16" x2="20" y2="20" />
          <line x1="19" y1="21" x2="21" y2="19" />
        </svg>
      );
    case 'scout':
      return (
        <svg
          className={className}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'gather':
      return (
        <svg
          className={className}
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
      );
    case 'reward':
      return (
        <svg
          className={className}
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
      );
    default:
      return (
        <svg
          className={className}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      );
  }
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
    if (amt > 0) parts.push(`+${formatDeNum(amt)} ${RESOURCE_MAIL_LABELS[rk]}`);
  }
  if (sapphires > 0) parts.push(`+${formatDeNum(sapphires)} Saphire`);
  if (itemCount > 0) parts.push(`+${itemCount} Gegenstand`);
  return parts.join(', ');
}

export const MailboxDrawer: React.FC<MailboxDrawerProps> = ({
  visible = true,
  onJumpToCoordinates,
  onGrantResources,
}) => {
  const {
    entries,
    unreadCount,
    unreadReportsCount,
    unreadRewardsSystemCount,
    unclaimedCount,
    markRead,
    markAllRead,
    claimReward,
    claimAllRewards,
    deleteMail,
    deleteRead,
  } = useMailbox();

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<MailFilterTab>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
    if (!visible) setOpen(false);
  }, [visible]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const filteredEntries = useMemo(
    () => filterMailsByTab(entries, activeTab),
    [entries, activeTab]
  );

  const selectedMail: MailEntry | null = useMemo(() => {
    if (!selectedId) return null;
    return entries.find((m) => m.id === selectedId) || null;
  }, [entries, selectedId]);

  const hasDeletableRead = useMemo(
    () => filteredEntries.some((m) => m.read && !hasUnclaimedMailReward(m)),
    [filteredEntries]
  );

  const handleSelectMail = (mail: MailEntry) => {
    setStatusNotice(null);
    setSelectedId(mail.id);
    if (!mail.read) {
      markRead(mail.id);
    }
  };

  const handleClaimSingle = (mailId: string) => {
    const res = claimReward(mailId);
    if (!res.ok) {
      setStatusNotice({ kind: 'warn', text: res.reason || 'Belohnung konnte nicht eingesammelt werden.' });
      return;
    }
    if (onGrantResources && Object.keys(res.claimedResources).length > 0) {
      onGrantResources(res.claimedResources);
    }
    const summary = summarizeRewardText(
      res.claimedResources,
      res.claimedSapphires,
      res.claimedItems.reduce((s, it) => s + it.quantity, 0)
    );
    setStatusNotice({
      kind: 'ok',
      text: summary ? `Belohnung eingesammelt: ${summary}.` : 'Belohnung eingesammelt.',
    });
  };

  const handleClaimAll = () => {
    const res = claimAllRewards();
    if (res.claimedCount <= 0) {
      setStatusNotice({ kind: 'warn', text: 'Keine offenen Belohnungen vorhanden.' });
      return;
    }
    const hasRes = Object.values(res.totalResources).some((v) => v > 0);
    if (onGrantResources && hasRes) {
      onGrantResources(res.totalResources);
    }
    const summary = summarizeRewardText(
      res.totalResources,
      res.totalSapphires,
      res.totalItems.reduce((s, it) => s + it.quantity, 0)
    );
    setStatusNotice({
      kind: 'ok',
      text: `${res.claimedCount} ${res.claimedCount === 1 ? 'Anhang' : 'Anhänge'} eingesammelt${
        summary ? `: ${summary}` : ''
      }.`,
    });
  };

  const handleDeleteSingle = (mailId: string) => {
    const res = deleteMail(mailId);
    if (!res.ok) {
      setStatusNotice({ kind: 'warn', text: res.reason || 'Brief konnte nicht gelöscht werden.' });
      return;
    }
    if (selectedId === mailId) {
      setSelectedId(null);
    }
    setStatusNotice({ kind: 'ok', text: 'Brief gelöscht.' });
  };

  const handleDeleteAllRead = () => {
    const res = deleteRead({ keepUnclaimedRewards: true, tab: activeTab });
    if (res.removedCount <= 0) {
      setStatusNotice({
        kind: 'warn',
        text: 'Keine gelesenen Briefe ohne offene Belohnung zum Löschen.',
      });
      return;
    }
    if (selectedMail && selectedMail.read && !hasUnclaimedMailReward(selectedMail)) {
      setSelectedId(null);
    }
    setStatusNotice({
      kind: 'ok',
      text: `${res.removedCount} gelesene ${res.removedCount === 1 ? 'Nachricht' : 'Nachrichten'} gelöscht.`,
    });
  };

  const handleJumpCoords = (x: number, y: number) => {
    setOpen(false);
    onJumpToCoordinates?.(x, y);
  };

  if (!visible) return null;

  const badgeCount = unreadCount + (unreadCount === 0 ? unclaimedCount : 0);

  const fabButton = (
    <button
      type="button"
      onClick={() => {
        setStatusNotice(null);
        setOpen(true);
      }}
      aria-label={`Postfach öffnen${unreadCount > 0 ? `, ${unreadCount} ungelesen` : ''}`}
      style={{
        position: 'absolute',
        right: 12,
        bottom: 'calc(var(--nav-h, 58px) + 56px + env(safe-area-inset-bottom, 0px))',
        zIndex: 42,
      }}
      className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-amber-400/35 bg-gradient-to-b from-[#241b16]/95 to-[#140f0c]/95 px-2.5 text-xs font-bold text-amber-50 shadow-[0_8px_20px_rgba(0,0,0,0.48)] transition-transform hover:border-amber-400/60 hover:brightness-110 active:translate-y-px"
    >
      <span className="relative inline-flex items-center justify-center text-amber-300">
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
        {badgeCount > 0 && (
          <span className="mono absolute -right-2 -top-2 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-[#18120e] bg-red-600 px-1 text-[10px] font-extrabold leading-none text-white tabular-nums">
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </span>
      <span className="whitespace-nowrap">Postfach</span>
    </button>
  );

  const modalOverlay = open
    ? createPortal(
        <div
          className="fixed inset-0 z-[1280] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Briefe und Berichte"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="flex h-[min(640px,88vh)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-500/35 bg-[#17120e] text-stone-100 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            {/* Kopfzeile */}
            <div className="flex items-center justify-between gap-3 border-b border-stone-800 bg-gradient-to-r from-[#281911] via-[#1c1410] to-[#17120e] px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="text-base font-bold tracking-tight text-amber-50 sm:text-lg">
                  Briefe &amp; Berichte
                </h2>
                <p className="mt-0.5 text-xs text-stone-400 tabular-nums">
                  <span>{unreadCount} ungelesen</span>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {unclaimedCount} {unclaimedCount === 1 ? 'Belohnung' : 'Belohnungen'} offen
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {unclaimedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClaimAll}
                    className="whitespace-nowrap rounded-lg border border-amber-400/60 bg-gradient-to-b from-amber-500 to-amber-700 px-3 py-1.5 text-xs font-bold text-stone-950 shadow-sm transition-transform hover:brightness-110 active:scale-95"
                  >
                    Alle einsammeln
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Postfach schließen"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-700/80 bg-[#221914] text-stone-300 transition-colors hover:bg-stone-800 hover:text-white"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Filter-Tabs & Schnellaktionen */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800/90 bg-[#1c1510] px-4 py-2.5">
              <div
                className="flex items-center gap-1 rounded-lg bg-[#120e0b] p-1"
                role="tablist"
                aria-label="Postfach-Filter"
              >
                {(
                  [
                    { id: 'all', label: 'Alle', unread: unreadCount },
                    { id: 'reports', label: 'Berichte', unread: unreadReportsCount },
                    {
                      id: 'rewards_system',
                      label: 'Belohnungen & System',
                      unread: unreadRewardsSystemCount,
                    },
                  ] as Array<{ id: MailFilterTab; label: string; unread: number }>
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setStatusNotice(null);
                      }}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-amber-600/25 text-amber-200 shadow-sm'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      {tab.label}
                      {tab.unread > 0 && (
                        <span className="mono ml-1.5 text-[11px] font-bold text-amber-400 tabular-nums">
                          ({tab.unread})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={filteredEntries.every((m) => m.read)}
                  onClick={() => {
                    markAllRead(activeTab);
                    setStatusNotice({ kind: 'ok', text: 'Alle Briefe als gelesen markiert.' });
                  }}
                  className="whitespace-nowrap rounded-lg border border-stone-700/70 bg-[#231a14] px-2.5 py-1.5 text-xs font-semibold text-stone-300 transition-colors hover:bg-stone-800 hover:text-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Alle lesen
                </button>
                <button
                  type="button"
                  disabled={!hasDeletableRead}
                  onClick={handleDeleteAllRead}
                  className="whitespace-nowrap rounded-lg border border-stone-700/70 bg-[#231a14] px-2.5 py-1.5 text-xs font-semibold text-stone-300 transition-colors hover:border-red-500/45 hover:bg-red-950/40 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Gelesene löschen
                </button>
              </div>
            </div>

            {statusNotice && (
              <div
                role="status"
                className={`border-b px-5 py-2 text-xs font-medium ${
                  statusNotice.kind === 'ok'
                    ? 'border-emerald-500/30 bg-emerald-950/50 text-emerald-200'
                    : 'border-amber-500/35 bg-amber-950/50 text-amber-200'
                }`}
              >
                {statusNotice.text}
              </div>
            )}

            {/* Inhaltsbereich: 2-Spalten-Layout auf Desktop, Listen-/Detail-Wechsel auf Mobilgeräten */}
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {/* Linke Spalte: Brief-Liste */}
              <div
                className={`${
                  selectedMail ? 'hidden md:flex' : 'flex'
                } w-full flex-col overflow-y-auto border-stone-800/90 md:w-[44%] md:border-r`}
              >
                {filteredEntries.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                    <div className="text-sm font-semibold text-stone-300">
                      Keine Briefe in dieser Kategorie
                    </div>
                    <p className="mt-1 max-w-xs text-xs text-stone-500">
                      Sobald Kampf-, Späh- oder Sammelberichte sowie Eventbelohnungen eintreffen, erscheinen sie hier.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-stone-800/80">
                    {filteredEntries.map((mail) => {
                      const meta = MAIL_CATEGORY_META[mail.category] || MAIL_CATEGORY_META.system;
                      const isSelected = selectedMail?.id === mail.id;
                      const hasReward = hasUnclaimedMailReward(mail);

                      return (
                        <button
                          key={mail.id}
                          type="button"
                          onClick={() => handleSelectMail(mail)}
                          className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                            isSelected
                              ? 'bg-amber-500/12'
                              : mail.read
                                ? 'bg-transparent hover:bg-stone-900/60'
                                : 'bg-[#211812]/90 hover:bg-[#2a1e16]'
                          }`}
                        >
                          <span
                            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-700/70 bg-[#140f0c]"
                            style={{ color: meta.accent }}
                          >
                            <CategoryIcon category={mail.category} className="h-4 w-4" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`truncate text-sm ${
                                  mail.read
                                    ? 'font-medium text-stone-300'
                                    : 'font-bold text-amber-50'
                                }`}
                              >
                                {mail.title}
                              </span>
                              <span className="mono shrink-0 text-[11px] text-stone-500 tabular-nums">
                                {formatMailTimestamp(mail.createdAt)}
                              </span>
                            </div>

                            <p className="mt-0.5 truncate text-xs text-stone-400">{mail.summary}</p>

                            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                              <span style={{ color: meta.accent }} className="font-semibold">
                                {meta.label}
                              </span>
                              {!mail.read && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-amber-300">Ungelesen</span>
                                </>
                              )}
                              {hasReward && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-emerald-300">
                                    Belohnung offen
                                  </span>
                                </>
                              )}
                              {mail.coordinates && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="mono tabular-nums text-stone-400">
                                    X:{mail.coordinates.x} Y:{mail.coordinates.y}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Rechte Spalte: Detailansicht */}
              <div
                className={`${
                  selectedMail ? 'flex' : 'hidden md:flex'
                } min-h-0 flex-1 flex-col overflow-y-auto bg-[#140f0c]`}
              >
                {!selectedMail ? (
                  <div className="flex flex-1 flex-col items-center justify-center px-8 py-12 text-center">
                    <div className="text-sm font-semibold text-stone-300">
                      Wähle einen Brief oder Bericht aus
                    </div>
                    <p className="mt-1 max-w-xs text-xs text-stone-500">
                      Details, Kampfstatistiken, Weltkarten-Koordinaten und einsammelbare Belohnungen werden hier angezeigt.
                    </p>
                  </div>
                ) : (
                  (() => {
                    const meta =
                      MAIL_CATEGORY_META[selectedMail.category] || MAIL_CATEGORY_META.system;
                    const rewardUnclaimed = hasUnclaimedMailReward(selectedMail);
                    const rewardResources = selectedMail.rewards?.resources || {};
                    const resourceEntries = (['meat', 'wood', 'stone', 'fur'] as ResourceKey[])
                      .map((rk) => ({
                        key: rk,
                        label: RESOURCE_MAIL_LABELS[rk],
                        amount: Math.max(0, Math.floor(Number(rewardResources[rk] || 0))),
                      }))
                      .filter((r) => r.amount > 0);

                    return (
                      <div className="flex flex-1 flex-col p-5">
                        {/* Mobile Zurück-Button */}
                        <div className="mb-3 md:hidden">
                          <button
                            type="button"
                            onClick={() => setSelectedId(null)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200"
                          >
                            ← Zurück zur Übersicht
                          </button>
                        </div>

                        {/* Brief-Metadaten */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
                          <span style={{ color: meta.accent }} className="font-semibold">
                            {meta.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{selectedMail.sender}</span>
                          <span aria-hidden="true">·</span>
                          <span className="mono tabular-nums">
                            {formatMailTimestamp(selectedMail.createdAt)}
                          </span>
                        </div>

                        <h3 className="mt-1.5 text-lg font-bold tracking-tight text-amber-50">
                          {selectedMail.title}
                        </h3>

                        <p className="mt-3 text-sm leading-relaxed text-stone-300">
                          {selectedMail.body}
                        </p>

                        {/* Strukturierte Berichts-Kennzahlen */}
                        {selectedMail.stats && selectedMail.stats.length > 0 && (
                          <div className="mt-5 border-y border-stone-800/90 divide-y divide-stone-800/80 text-sm">
                            {selectedMail.stats.map((st, idx) => (
                              <div
                                key={`${st.label}-${idx}`}
                                className="flex items-center justify-between gap-3 py-2"
                              >
                                <span className="text-stone-400">{st.label}</span>
                                <span
                                  className={`mono font-semibold tabular-nums ${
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

                        {/* Weltkarten-Koordinaten-Sprung */}
                        {selectedMail.coordinates && (
                          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-[#1d1510] px-4 py-3">
                            <div>
                              <div className="text-xs font-medium text-stone-400">
                                {selectedMail.coordinates.label || 'Ort auf der Weltkarte'}
                              </div>
                              <div className="mono mt-0.5 text-sm font-bold text-amber-200 tabular-nums">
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
                              className="whitespace-nowrap rounded-lg border border-amber-400/55 bg-amber-600/20 px-3.5 py-2 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-600/35 hover:text-white"
                            >
                              Auf Weltkarte zeigen
                            </button>
                          </div>
                        )}

                        {/* Belohnungs-Anhang */}
                        {selectedMail.rewards && (
                          <div className="mt-5 rounded-xl border border-amber-500/30 bg-[#1d1610] p-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-amber-200">
                                Belohnungs-Anhang
                              </span>
                              <span
                                className={`text-xs font-semibold ${
                                  rewardUnclaimed ? 'text-emerald-300' : 'text-stone-500'
                                }`}
                              >
                                {rewardUnclaimed ? 'Bereit zum Einsammeln' : 'Bereits eingesammelt'}
                              </span>
                            </div>

                            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                              {resourceEntries.map((r) => (
                                <div
                                  key={r.key}
                                  className="flex items-center justify-between rounded-lg bg-[#140f0c] px-3 py-2 text-xs"
                                >
                                  <span className="text-stone-400">{r.label}</span>
                                  <span className="mono font-bold text-amber-200 tabular-nums">
                                    +{formatDeNum(r.amount)}
                                  </span>
                                </div>
                              ))}
                              {selectedMail.rewards.sapphires &&
                                selectedMail.rewards.sapphires > 0 && (
                                  <div className="flex items-center justify-between rounded-lg bg-[#140f0c] px-3 py-2 text-xs">
                                    <span className="text-stone-400">Saphire</span>
                                    <span className="mono font-bold text-sky-300 tabular-nums">
                                      +{formatDeNum(selectedMail.rewards.sapphires)}
                                    </span>
                                  </div>
                                )}
                              {(selectedMail.rewards.items || []).map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-[#140f0c] px-3 py-2 text-xs"
                                >
                                  <span className="truncate text-stone-300">{item.label}</span>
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
                                  className="w-full rounded-xl border border-amber-300/70 bg-gradient-to-b from-amber-500 to-amber-700 px-4 py-2.5 text-sm font-bold text-stone-950 shadow-[0_6px_18px_rgba(245,158,11,0.3)] transition-transform hover:brightness-110 active:scale-[0.99]"
                                >
                                  Belohnung einsammeln
                                </button>
                              ) : (
                                <div className="rounded-lg border border-stone-800 bg-[#140f0c] px-3 py-2 text-center text-xs font-semibold text-stone-500">
                                  Belohnung wurde deinem Dorflager gutgeschrieben
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Fußzeile der Detailansicht: Brief löschen */}
                        <div className="mt-auto flex items-center justify-end border-t border-stone-800/80 pt-4">
                          <button
                            type="button"
                            disabled={rewardUnclaimed}
                            onClick={() => handleDeleteSingle(selectedMail.id)}
                            className="rounded-lg border border-stone-700/80 bg-[#1f1712] px-3.5 py-2 text-xs font-semibold text-stone-300 transition-colors hover:border-red-500/50 hover:bg-red-950/40 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {rewardUnclaimed ? 'Erst Belohnung einsammeln' : 'Brief löschen'}
                          </button>
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <>
      {portalHost ? createPortal(fabButton, portalHost) : null}
      {modalOverlay}
    </>
  );
};
