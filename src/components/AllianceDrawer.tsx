import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMultiplayer } from '../hooks/useMultiplayer';
import type { ResourceStock } from '../game/gameRuntime';
import type { AllianceRank, AllianceSummaryDTO, ResourceKey } from '../shared/apiTypes';
import {
  ALLIANCE_CONTRIBUTION_PACKS,
  ALLIANCE_EMBLEM_COLORS,
  ALLIANCE_RANK_LIST,
  ALLIANCE_RANKS,
  ALLIANCE_SKILL_BRANCHES,
  ALLIANCE_SKILLS,
  canAssignRank,
  canEditAllianceSettings,
  canKickMember,
  canSetPrioritySkill,
  canUpgradeAllianceSkill,
  computeAllianceTerritoryStats,
  getSkillXpRequiredForNextLevel,
  isSkillPrerequisiteMet,
  type AllianceSkillBranch,
} from '../shared/allianceConfig';

interface AllianceDrawerProps {
  bonfireLevel: number;
  power: number;
  homeTile: { x: number; y: number };
  resources: ResourceStock;
  onJumpToTile: (tileX: number, tileY: number) => void;
  onSpendResources: (cost: Partial<ResourceStock>) => boolean;
  onRefundResources: (refund: Partial<ResourceStock>) => void;
}

type AllianceTab = 'overview' | 'skills' | 'chat' | 'search' | 'create';

export const AllianceDrawer: React.FC<AllianceDrawerProps> = ({
  bonfireLevel,
  power,
  homeTile,
  resources,
  onJumpToTile,
  onSpendResources,
  onRefundResources,
}) => {
  const {
    session,
    alliances,
    myAlliance,
    allianceChat,
    refreshMyAlliance,
    searchAlliances,
    createAlliance,
    joinAlliance,
    leaveAlliance,
    setAllianceMemberRank,
    kickAllianceMember,
    updateAllianceSettings,
    sendAllianceChat,
    contributeAllianceSkill,
    upgradeAllianceSkill,
  } = useMultiplayer();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<AllianceTab>(myAlliance ? 'overview' : 'search');
  const [skillBranch, setSkillBranch] = useState<AllianceSkillBranch>('territory');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'power' | 'members' | 'newest'>('power');
  const [searchResults, setSearchResults] = useState<AllianceSummaryDTO[] | null>(null);
  const [searching, setSearching] = useState(false);

  // Create form state
  const [createName, setCreateName] = useState('');
  const [createTag, setCreateTag] = useState('');
  const [createDesc, setCreateDesc] = useState('');
  const [createColor, setCreateColor] = useState(ALLIANCE_EMBLEM_COLORS[0].hex);
  const [createOpenJoin, setCreateOpenJoin] = useState(true);

  // Settings edit state (R4/R5)
  const [editingSettings, setEditingSettings] = useState(false);
  const [noticeDraft, setNoticeDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [openJoinDraft, setOpenJoinDraft] = useState(true);

  // Chat state
  const [chatDraft, setChatDraft] = useState('');
  const [unreadAllianceChat, setUnreadAllianceChat] = useState(0);
  const lastSeenAliMsgRef = useRef<string | null>(null);
  const chatInitRef = useRef(false);
  const chatListRef = useRef<HTMLDivElement | null>(null);

  // Action feedback & inline confirmations (never window.confirm/alert)
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmKickUid, setConfirmKickUid] = useState<string | null>(null);
  const [confirmTransferUid, setConfirmTransferUid] = useState<string | null>(null);
  const [showRankLegend, setShowRankLegend] = useState(false);

  const myMember = useMemo(
    () => myAlliance?.members.find((m) => m.uid === session.uid) || null,
    [myAlliance, session.uid]
  );
  const myRank: AllianceRank = myMember?.rank ?? 1;
  const myRankMeta = ALLIANCE_RANKS[myRank];

  const territoryStats = useMemo(
    () => computeAllianceTerritoryStats(myAlliance?.skills),
    [myAlliance?.skills]
  );

  // Switch default tab cleanly when joining/leaving an alliance
  useEffect(() => {
    if (myAlliance) {
      if (tab === 'create') setTab('overview');
    } else {
      if (tab === 'overview' || tab === 'skills' || tab === 'chat') setTab('search');
      setConfirmLeave(false);
      setEditingSettings(false);
    }
  }, [myAlliance, tab]);

  // Sync unread counter for private alliance chat
  useEffect(() => {
    const newest = allianceChat.length > 0 ? allianceChat[allianceChat.length - 1] : null;
    if (!newest) {
      setUnreadAllianceChat(0);
      return;
    }
    if (!chatInitRef.current) {
      chatInitRef.current = true;
      lastSeenAliMsgRef.current = newest.messageId;
      return;
    }
    const viewingChat = open && tab === 'chat';
    if (viewingChat) {
      lastSeenAliMsgRef.current = newest.messageId;
      setUnreadAllianceChat(0);
    } else if (newest.messageId !== lastSeenAliMsgRef.current) {
      setUnreadAllianceChat((prev) => prev + 1);
      lastSeenAliMsgRef.current = newest.messageId;
    }
  }, [allianceChat, open, tab]);

  useEffect(() => {
    if (open && tab === 'chat' && chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [open, tab, allianceChat.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Refresh data when drawer opens
  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    void refreshMyAlliance();
    if (tab === 'search') {
      void runSearch(searchQuery, onlyOpen, sortBy);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const showStatus = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
  };

  const runSearch = async (
    q: string,
    openOnly: boolean,
    sort: 'power' | 'members' | 'newest'
  ) => {
    setSearching(true);
    const res = await searchAlliances({ q, onlyOpen: openOnly, sort });
    setSearching(false);
    if (res.ok) {
      setSearchResults(res.alliances);
    } else {
      setSearchResults(null);
      if (res.error) showStatus('err', res.error);
    }
  };

  const visibleAlliances = useMemo(() => {
    const base = searchResults ?? alliances;
    const q = searchQuery.trim().toLowerCase();
    let list = [...base];
    if (onlyOpen) {
      list = list.filter((a) => a.openJoin && a.memberCount < a.memberLimit);
    }
    if (q) {
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.tag.toLowerCase().includes(q) ||
          a.leaderTribeName.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'members') {
      list.sort((a, b) => b.memberCount - a.memberCount || b.totalPower - a.totalPower);
    } else if (sortBy === 'newest') {
      list.sort((a, b) => b.createdAt - a.createdAt);
    } else {
      list.sort((a, b) => b.totalPower - a.totalPower || b.memberCount - a.memberCount);
    }
    return list;
  }, [searchResults, alliances, searchQuery, onlyOpen, sortBy]);

  const handleOpenToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && myAlliance && tab === 'chat') {
        setUnreadAllianceChat(0);
      }
      return next;
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = createName.trim();
    const cleanTag = createTag.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanName.length < 3) {
      showStatus('err', 'Bitte mindestens 3 Zeichen für den Allianznamen eingeben.');
      return;
    }
    if (cleanTag.length < 2 || cleanTag.length > 5) {
      showStatus('err', 'Das Kürzel [TAG] benötigt 2 bis 5 Buchstaben oder Zahlen.');
      return;
    }
    setBusyKey('create');
    const res = await createAlliance({
      name: cleanName,
      tag: cleanTag,
      description: createDesc.trim(),
      emblemColor: createColor,
      openJoin: createOpenJoin,
      bonfireLevel,
      power,
      tileX: homeTile.x,
      tileY: homeTile.y,
    });
    setBusyKey(null);
    if (res.ok && res.alliance) {
      setCreateName('');
      setCreateTag('');
      setCreateDesc('');
      setTab('overview');
      showStatus('ok', `Allianz [${res.alliance.tag}] ${res.alliance.name} gegründet! Du bist Anführer (R5).`);
    } else {
      showStatus('err', res.error || 'Allianz konnte nicht erstellt werden.');
    }
  };

  const handleJoin = async (allianceId: string) => {
    setBusyKey(`join:${allianceId}`);
    const res = await joinAlliance(allianceId);
    setBusyKey(null);
    if (res.ok && res.alliance) {
      setTab('overview');
      showStatus('ok', `Du bist [${res.alliance.tag}] ${res.alliance.name} beigetreten.`);
    } else {
      showStatus('err', res.error || 'Beitritt fehlgeschlagen.');
    }
  };

  const handleLeave = async () => {
    if (!confirmLeave) {
      setConfirmLeave(true);
      return;
    }
    setBusyKey('leave');
    const res = await leaveAlliance();
    setBusyKey(null);
    setConfirmLeave(false);
    if (res.ok) {
      setTab('search');
      showStatus(
        'ok',
        res.dissolved ? 'Allianz wurde aufgelöst.' : 'Du hast die Allianz verlassen.'
      );
      void runSearch(searchQuery, onlyOpen, sortBy);
    } else {
      showStatus('err', res.error || 'Austritt fehlgeschlagen.');
    }
  };

  const handleRankChange = async (targetUid: string, nextRank: AllianceRank) => {
    if (nextRank === 5 && confirmTransferUid !== targetUid) {
      setConfirmTransferUid(targetUid);
      return;
    }
    setConfirmTransferUid(null);
    setBusyKey(`rank:${targetUid}`);
    const res = await setAllianceMemberRank(targetUid, nextRank);
    setBusyKey(null);
    if (res.ok) {
      const meta = ALLIANCE_RANKS[nextRank];
      showStatus(
        'ok',
        nextRank === 5
          ? 'Führung übergeben! Du bist jetzt Vize-Anführer (R4).'
          : `Rang aktualisiert auf ${meta.code}: ${meta.name}.`
      );
    } else {
      showStatus('err', res.error || 'Rang konnte nicht geändert werden.');
    }
  };

  const handleKick = async (targetUid: string) => {
    if (confirmKickUid !== targetUid) {
      setConfirmKickUid(targetUid);
      return;
    }
    setConfirmKickUid(null);
    setBusyKey(`kick:${targetUid}`);
    const res = await kickAllianceMember(targetUid);
    setBusyKey(null);
    if (res.ok) {
      showStatus('ok', 'Mitglied wurde aus der Allianz entfernt.');
    } else {
      showStatus('err', res.error || 'Entfernen fehlgeschlagen.');
    }
  };

  const openSettingsEditor = () => {
    if (!myAlliance) return;
    setNoticeDraft(myAlliance.notice || '');
    setDescDraft(myAlliance.description || '');
    setOpenJoinDraft(myAlliance.openJoin);
    setEditingSettings(true);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('settings');
    const res = await updateAllianceSettings({
      notice: noticeDraft.trim(),
      description: descDraft.trim(),
      openJoin: openJoinDraft,
    });
    setBusyKey(null);
    if (res.ok) {
      setEditingSettings(false);
      showStatus('ok', 'Allianz-Einstellungen gespeichert.');
    } else {
      showStatus('err', res.error || 'Speichern fehlgeschlagen.');
    }
  };

  const handleSetPrioritySkill = async (skillId: string) => {
    if (!myAlliance) return;
    const nextPriority = myAlliance.prioritySkillId === skillId ? null : skillId;
    setBusyKey(`prio:${skillId}`);
    const res = await updateAllianceSettings({ prioritySkillId: nextPriority });
    setBusyKey(null);
    if (res.ok) {
      showStatus('ok', nextPriority ? 'Fokus-Skill im Allianz-Skillbaum markiert.' : 'Fokus-Markierung entfernt.');
    } else {
      showStatus('err', res.error || 'Fokus konnte nicht gesetzt werden.');
    }
  };

  const handleDonateSkill = async (skillId: string, resource: ResourceKey, amount: number) => {
    const stock = Math.floor(Number(resources[resource] || 0));
    if (stock < amount) {
      showStatus('err', `Nicht genug Rohstoffe (${stock}/${amount}).`);
      return;
    }
    const spent = onSpendResources({ [resource]: amount });
    if (!spent) {
      showStatus('err', 'Rohstoffe konnten nicht abgebucht werden.');
      return;
    }
    setBusyKey(`donate:${skillId}:${resource}`);
    const res = await contributeAllianceSkill(skillId, resource);
    setBusyKey(null);
    if (res.ok) {
      showStatus('ok', `+${res.xpGained || 0} Allianz-XP in den Skillbaum gespendet.`);
    } else {
      onRefundResources({ [resource]: amount });
      showStatus('err', res.error || 'Spende fehlgeschlagen (Rohstoffe erstattet).');
    }
  };

  const handleUpgradeSkill = async (skillId: string) => {
    setBusyKey(`upgrade:${skillId}`);
    const res = await upgradeAllianceSkill(skillId);
    setBusyKey(null);
    if (res.ok) {
      showStatus('ok', `Allianz-Skill erfolgreich auf Stufe ${res.upgradedLevel} ausgebaut!`);
    } else {
      showStatus('err', res.error || 'Skill konnte nicht ausgebaut werden.');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatDraft.trim();
    if (!clean) return;
    setChatDraft('');
    const res = await sendAllianceChat(clean);
    if (!res.ok) {
      showStatus('err', res.error || 'Nachricht konnte nicht gesendet werden.');
    }
  };

  const branchSkills = useMemo(
    () => ALLIANCE_SKILLS.filter((s) => s.branch === skillBranch).sort((a, b) => a.tier - b.tier),
    [skillBranch]
  );

  const canManageSettings = myMember ? canEditAllianceSettings(myRank) : false;
  const canUpgradeSkills = myMember ? canUpgradeAllianceSkill(myRank) : false;
  const canMarkPriority = myMember ? canSetPrioritySkill(myRank) : false;

  return (
    <>
      <button
        type="button"
        className="ali-hud-trigger"
        aria-label={myAlliance ? `Allianz ${myAlliance.name} öffnen` : 'Allianzen suchen oder erstellen'}
        onClick={handleOpenToggle}
      >
        <span
          className="ali-trigger-crest"
          style={{
            borderColor: myAlliance ? myAlliance.emblemColor : 'rgba(251, 191, 36, 0.55)',
            color: myAlliance ? myAlliance.emblemColor : '#fbbf24',
          }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        </span>
        <span className="ali-trigger-text">
          {myAlliance ? (
            <>
              <strong>[{myAlliance.tag}]</strong> {myAlliance.name}
            </>
          ) : (
            'Allianz'
          )}
        </span>
        {myAlliance && (
          <span className="ali-trigger-rank mono" style={{ color: myRankMeta.color }}>
            {myRankMeta.code}
          </span>
        )}
        {!open && unreadAllianceChat > 0 && (
          <span className="mp-chat-badge">{unreadAllianceChat > 99 ? '99+' : unreadAllianceChat}</span>
        )}
      </button>

      {open && (
        <div
          className="ali-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Allianz-Zentrale"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <section className="ali-modal">
            <header className="ali-header">
              <div className="ali-header-id">
                <span
                  className="ali-crest-lg"
                  style={{
                    borderColor: myAlliance?.emblemColor || 'rgba(249, 115, 22, 0.6)',
                    color: myAlliance?.emblemColor || '#fb923c',
                  }}
                >
                  {myAlliance ? myAlliance.tag : 'ALI'}
                </span>
                <div className="ali-header-copy">
                  <h2 className="ali-title">
                    {myAlliance ? `[${myAlliance.tag}] ${myAlliance.name}` : 'Allianz-Zentrale'}
                  </h2>
                  <p className="ali-subtitle">
                    {myAlliance
                      ? `${myRankMeta.code} ${myRankMeta.name} · ${myAlliance.memberCount}/${myAlliance.memberLimit} Stämme · Gebiet R${myAlliance.territoryRadius}`
                      : 'Finde eine Allianz oder gründe dein eigenes Bündnis'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="close-btn"
                aria-label="Allianz-Zentrale schließen"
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
            </header>

            <nav className="ali-tabs" aria-label="Allianz-Bereiche">
              {myAlliance ? (
                <>
                  <button
                    type="button"
                    className={`ali-tab${tab === 'overview' ? ' active' : ''}`}
                    onClick={() => setTab('overview')}
                  >
                    Übersicht & Ränge
                  </button>
                  <button
                    type="button"
                    className={`ali-tab${tab === 'skills' ? ' active' : ''}`}
                    onClick={() => setTab('skills')}
                  >
                    Skillbaum
                    <span className="ali-tab-meta mono">{myAlliance.totalSkillLevels}</span>
                  </button>
                  <button
                    type="button"
                    className={`ali-tab${tab === 'chat' ? ' active' : ''}`}
                    onClick={() => {
                      setTab('chat');
                      setUnreadAllianceChat(0);
                    }}
                  >
                    Allianz-Chat
                    {unreadAllianceChat > 0 && tab !== 'chat' && (
                      <span className="mp-chat-badge">{unreadAllianceChat}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    className={`ali-tab${tab === 'search' ? ' active' : ''}`}
                    onClick={() => {
                      setTab('search');
                      void runSearch(searchQuery, onlyOpen, sortBy);
                    }}
                  >
                    Suchen
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={`ali-tab${tab === 'search' ? ' active' : ''}`}
                    onClick={() => {
                      setTab('search');
                      void runSearch(searchQuery, onlyOpen, sortBy);
                    }}
                  >
                    Allianz suchen
                  </button>
                  <button
                    type="button"
                    className={`ali-tab${tab === 'create' ? ' active' : ''}`}
                    onClick={() => setTab('create')}
                  >
                    Allianz erstellen
                  </button>
                </>
              )}
            </nav>

            {feedback && (
              <div className={`ali-feedback ${feedback.kind === 'ok' ? 'is-ok' : 'is-err'}`}>
                <span>{feedback.text}</span>
                <button
                  type="button"
                  className="ali-feedback-close"
                  aria-label="Hinweis schließen"
                  onClick={() => setFeedback(null)}
                >
                  ×
                </button>
              </div>
            )}

            <div className="ali-body">
              {/* ==================== TAB 1: ÜBERSICHT & 5 RÄNGE ==================== */}
              {myAlliance && tab === 'overview' && (
                <div className="ali-stack">
                  <div className="ali-stats-bar">
                    <div className="ali-stat-cell">
                      <span className="ali-stat-label">Allianz-Macht</span>
                      <strong className="ali-stat-val mono">{myAlliance.totalPower.toLocaleString('de-DE')}</strong>
                    </div>
                    <div className="ali-stat-cell">
                      <span className="ali-stat-label">Mitglieder</span>
                      <strong className="ali-stat-val mono">
                        {myAlliance.memberCount} / {myAlliance.memberLimit}
                      </strong>
                    </div>
                    <div className="ali-stat-cell">
                      <span className="ali-stat-label">Allianzgebiet</span>
                      <strong className="ali-stat-val mono">
                        X:{myAlliance.territoryCenter.tileX} · Y:{myAlliance.territoryCenter.tileY} · R
                        {territoryStats.territoryRadius}
                      </strong>
                    </div>
                    <div className="ali-stat-cell ali-stat-cell-action">
                      <button
                        type="button"
                        className="ali-btn-subtle"
                        onClick={() => {
                          onJumpToTile(
                            myAlliance.territoryCenter.tileX,
                            myAlliance.territoryCenter.tileY
                          );
                          setOpen(false);
                        }}
                      >
                        Gebiet zeigen
                      </button>
                    </div>
                  </div>

                  {/* Bekanntmachung & Beschreibung */}
                  <div className="ali-section">
                    <div className="ali-section-head">
                      <h3 className="ali-section-title">Bekanntmachung & Status</h3>
                      <div className="ali-inline-meta">
                        <span>{myAlliance.openJoin ? 'Offener Beitritt' : 'Geschlossen'}</span>
                        {canManageSettings && !editingSettings && (
                          <button
                            type="button"
                            className="ali-link-btn"
                            onClick={openSettingsEditor}
                          >
                            Bearbeiten
                          </button>
                        )}
                      </div>
                    </div>

                    {editingSettings ? (
                      <form className="ali-form" onSubmit={handleSaveSettings}>
                        <label className="ali-field">
                          <span>Bekanntmachung (für Mitglieder)</span>
                          <textarea
                            className="ali-textarea"
                            rows={2}
                            maxLength={240}
                            value={noticeDraft}
                            onChange={(e) => setNoticeDraft(e.target.value)}
                          />
                        </label>
                        <label className="ali-field">
                          <span>Öffentliche Beschreibung (Allianz-Suche)</span>
                          <input
                            className="ali-input"
                            type="text"
                            maxLength={160}
                            value={descDraft}
                            onChange={(e) => setDescDraft(e.target.value)}
                          />
                        </label>
                        <label className="ali-checkbox-row">
                          <input
                            type="checkbox"
                            checked={openJoinDraft}
                            onChange={(e) => setOpenJoinDraft(e.target.checked)}
                          />
                          <span>Offener Beitritt (Spieler können direkt über die Suche beitreten)</span>
                        </label>
                        <div className="ali-btn-group">
                          <button
                            type="submit"
                            className="ali-btn-primary"
                            disabled={busyKey === 'settings'}
                          >
                            Speichern
                          </button>
                          <button
                            type="button"
                            className="ali-btn-subtle"
                            onClick={() => setEditingSettings(false)}
                          >
                            Abbrechen
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <p className="ali-notice-text">
                          {myAlliance.notice || 'Keine Bekanntmachung hinterlegt.'}
                        </p>
                        {myAlliance.description && (
                          <p className="ali-desc-text">{myAlliance.description}</p>
                        )}
                      </>
                    )}
                  </div>

                  {/* Aktive Allianzgebiets-Boni */}
                  <div className="ali-section">
                    <div className="ali-section-head">
                      <h3 className="ali-section-title">Aktive Allianzgebiets-Boni</h3>
                      <button
                        type="button"
                        className="ali-link-btn"
                        onClick={() => setTab('skills')}
                      >
                        Skillbaum öffnen →
                      </button>
                    </div>
                    <div className="ali-bonus-grid">
                      <div className="ali-bonus-item">
                        <span>Gebiets-Radius</span>
                        <strong className="mono">{territoryStats.territoryRadius} Kacheln</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Holz & Stein</span>
                        <strong className="mono">+{territoryStats.woodStoneBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Fleisch & Fell</span>
                        <strong className="mono">+{territoryStats.meatFurBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Feuerholz-Ersparnis</span>
                        <strong className="mono">−{territoryStats.firewoodSavePct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Truppen-Ausbildung</span>
                        <strong className="mono">+{territoryStats.trainingBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Feldlazarett</span>
                        <strong className="mono">+{territoryStats.healingBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Gebiets-Verteidigung</span>
                        <strong className="mono">+{territoryStats.defenseBonusPct} %</strong>
                      </div>
                      <div className="ali-bonus-item">
                        <span>Vulkan-Kampfkraft</span>
                        <strong className="mono">+{territoryStats.volcanoPowerBonusPct} %</strong>
                      </div>
                    </div>
                  </div>

                  {/* 5 Ränge Übersicht + Mitgliederliste */}
                  <div className="ali-section">
                    <div className="ali-section-head">
                      <h3 className="ali-section-title">
                        Mitglieder & 5-Ränge-Hierarchie ({myAlliance.members.length})
                      </h3>
                      <button
                        type="button"
                        className="ali-link-btn"
                        onClick={() => setShowRankLegend((v) => !v)}
                      >
                        {showRankLegend ? 'Ränge ausblenden' : 'Alle 5 Ränge anzeigen'}
                      </button>
                    </div>

                    {showRankLegend && (
                      <div className="ali-rank-legend">
                        {ALLIANCE_RANK_LIST.map((r) => (
                          <div key={r.rank} className="ali-rank-legend-row">
                            <span className="ali-rank-code mono" style={{ color: r.color }}>
                              {r.code} · {r.name}
                            </span>
                            <span className="ali-rank-desc">{r.description}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="ali-member-list">
                      {myAlliance.members.map((m) => {
                        const rMeta = ALLIANCE_RANKS[m.rank] || ALLIANCE_RANKS[1];
                        const isSelf = m.uid === session.uid;
                        const assignableRanks = ALLIANCE_RANK_LIST.filter((r) =>
                          canAssignRank(myRank, m.rank, r.rank)
                        );
                        const canKickThis = !isSelf && canKickMember(myRank, m.rank);
                        const isConfirmingTransfer = confirmTransferUid === m.uid;
                        const isConfirmingKick = confirmKickUid === m.uid;

                        return (
                          <div
                            key={m.uid}
                            className={`ali-member-row${isSelf ? ' is-self' : ''}`}
                          >
                            <div className="ali-member-main">
                              <div className="ali-member-top">
                                <span className="ali-member-name">
                                  {m.tribeName}
                                  {isSelf ? ' (Du)' : ''}
                                </span>
                                <span
                                  className="ali-member-rank mono"
                                  style={{ color: rMeta.color }}
                                >
                                  {rMeta.code} {rMeta.name}
                                </span>
                              </div>
                              <div className="ali-member-meta mono">
                                Feuer St.{m.bonfireLevel} · KK {m.power.toLocaleString('de-DE')} ·{' '}
                                {m.contributionXp.toLocaleString('de-DE')} Spenden-XP
                              </div>
                            </div>

                            {!isSelf && (assignableRanks.length > 0 || canKickThis) && (
                              <div className="ali-member-controls">
                                {assignableRanks.length > 0 && (
                                  <select
                                    className="ali-rank-select"
                                    aria-label={`Rang für ${m.tribeName} ändern`}
                                    value={m.rank}
                                    disabled={busyKey === `rank:${m.uid}`}
                                    onChange={(e) => {
                                      const next = Number(e.target.value) as AllianceRank;
                                      if (next !== m.rank) {
                                        void handleRankChange(m.uid, next);
                                      }
                                    }}
                                  >
                                    <option value={m.rank}>
                                      {rMeta.code} {rMeta.name}
                                    </option>
                                    {assignableRanks.map((r) => (
                                      <option key={r.rank} value={r.rank}>
                                        {r.rank === 5
                                          ? `→ ${r.code} ${r.name} (Führung übergeben)`
                                          : `→ ${r.code} ${r.name}`}
                                      </option>
                                    ))}
                                  </select>
                                )}

                                {isConfirmingTransfer && (
                                  <button
                                    type="button"
                                    className="ali-btn-warn"
                                    onClick={() => void handleRankChange(m.uid, 5)}
                                  >
                                    Übergabe bestätigen
                                  </button>
                                )}

                                {canKickThis && (
                                  <button
                                    type="button"
                                    className={`ali-btn-danger-sm${isConfirmingKick ? ' armed' : ''}`}
                                    disabled={busyKey === `kick:${m.uid}`}
                                    onClick={() => void handleKick(m.uid)}
                                  >
                                    {isConfirmingKick ? 'Wirklich entfernen?' : 'Entfernen'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Austritt */}
                  <div className="ali-footer-actions">
                    <button
                      type="button"
                      className={`ali-btn-danger${confirmLeave ? ' armed' : ''}`}
                      disabled={busyKey === 'leave'}
                      onClick={() => void handleLeave()}
                    >
                      {confirmLeave
                        ? myAlliance.members.length === 1
                          ? 'Allianz endgültig auflösen?'
                          : 'Austritt jetzt bestätigen'
                        : 'Allianz verlassen'}
                    </button>
                    {confirmLeave && (
                      <button
                        type="button"
                        className="ali-btn-subtle"
                        onClick={() => setConfirmLeave(false)}
                      >
                        Abbrechen
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* ==================== TAB 2: ALLIANZ-SKILLBAUM (ALLIANZGEBIET) ==================== */}
              {myAlliance && tab === 'skills' && (
                <div className="ali-stack">
                  <div className="ali-skill-intro">
                    <div className="ali-skill-intro-copy">
                      <strong>Allianz-Skillbaum · Allianzgebiet</strong>
                      <span>
                        Spende Dorf-Rohstoffe für Allianz-XP. Anführer (R5) & Vize-Anführer (R4)
                        schalten fertige Gebiets-Upgrades frei.
                      </span>
                    </div>
                    <div className="ali-stock-strip mono">
                      <span>Fleisch {Math.floor(resources.meat)}</span>
                      <span>· Holz {Math.floor(resources.wood)}</span>
                      <span>· Stein {Math.floor(resources.stone)}</span>
                      <span>· Fell {Math.floor(resources.fur)}</span>
                    </div>
                  </div>

                  <div className="ali-branch-tabs" role="tablist" aria-label="Skillbaum-Zweige">
                    {ALLIANCE_SKILL_BRANCHES.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        role="tab"
                        aria-selected={skillBranch === b.id}
                        className={`ali-branch-btn${skillBranch === b.id ? ' active' : ''}`}
                        onClick={() => setSkillBranch(b.id)}
                      >
                        <span>{b.title}</span>
                      </button>
                    ))}
                  </div>

                  <p className="ali-branch-sub">
                    {ALLIANCE_SKILL_BRANCHES.find((b) => b.id === skillBranch)?.subtitle}
                  </p>

                  <div className="ali-skill-tree">
                    {branchSkills.map((def) => {
                      const state = myAlliance.skills[def.id] || { level: 0, xp: 0 };
                      const pre = isSkillPrerequisiteMet(def.id, myAlliance.skills);
                      const isMax = state.level >= def.maxLevel;
                      const reqXp = getSkillXpRequiredForNextLevel(def.id, state.level);
                      const pct = isMax
                        ? 100
                        : reqXp > 0
                        ? Math.min(100, Math.round((state.xp / reqXp) * 100))
                        : 0;
                      const isReadyToUpgrade = !isMax && pre.met && reqXp > 0 && state.xp >= reqXp;
                      const isPriority = myAlliance.prioritySkillId === def.id;

                      return (
                        <article
                          key={def.id}
                          className={`ali-skill-node${!pre.met ? ' is-locked' : ''}${
                            isReadyToUpgrade ? ' is-ready' : ''
                          }${isPriority ? ' is-priority' : ''}`}
                        >
                          <div className="ali-skill-head">
                            <div>
                              <div className="ali-skill-title-row">
                                <span className="ali-skill-tier mono">T{def.tier}</span>
                                <h4 className="ali-skill-name">{def.name}</h4>
                                {isPriority && (
                                  <span className="ali-priority-label">· Fokus</span>
                                )}
                              </div>
                              <p className="ali-skill-effect">{def.shortEffect}</p>
                            </div>
                            <div className="ali-skill-level-col">
                              <strong className="ali-skill-level mono">
                                St. {state.level} / {def.maxLevel}
                              </strong>
                              {canMarkPriority && !isMax && (
                                <button
                                  type="button"
                                  className="ali-link-btn"
                                  disabled={busyKey === `prio:${def.id}`}
                                  onClick={() => void handleSetPrioritySkill(def.id)}
                                >
                                  {isPriority ? 'Fokus lösen' : 'Als Fokus'}
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="ali-skill-desc">{def.description}</p>

                          {!pre.met ? (
                            <div className="ali-skill-lock-note">
                              Gesperrt · Benötigt {pre.requiredSkillName} St. {pre.requiredLevel}{' '}
                              (aktuell St. {pre.currentLevel})
                            </div>
                          ) : isMax ? (
                            <div className="ali-skill-max-note mono">
                              Vollständig im Allianzgebiet ausgebaut (+
                              {state.level * def.perLevelValue} {def.valueUnit})
                            </div>
                          ) : (
                            <>
                              <div className="ali-xp-row">
                                <div className="ali-xp-bar">
                                  <div
                                    className="ali-xp-fill"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="ali-xp-text mono">
                                  {state.xp} / {reqXp} XP ({pct}%)
                                </span>
                              </div>

                              {isReadyToUpgrade ? (
                                <div className="ali-upgrade-bar">
                                  {canUpgradeSkills ? (
                                    <button
                                      type="button"
                                      className="ali-btn-primary"
                                      disabled={busyKey === `upgrade:${def.id}`}
                                      onClick={() => void handleUpgradeSkill(def.id)}
                                    >
                                      {state.level === 0
                                        ? `Freischalten (Stufe 1)`
                                        : `Auf Stufe ${state.level + 1} ausbauen`}
                                    </button>
                                  ) : (
                                    <div className="ali-ready-hint">
                                      Bereit zum Ausbau · Anführer (R5) oder Vize-Anführer (R4)
                                      können Stufe {state.level + 1} freischalten.
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="ali-donate-grid">
                                  {ALLIANCE_CONTRIBUTION_PACKS.map((pack) => {
                                    const have = Math.floor(Number(resources[pack.resource] || 0));
                                    const enough = have >= pack.amount;
                                    return (
                                      <button
                                        key={pack.resource}
                                        type="button"
                                        className={`ali-donate-btn${!enough ? ' is-short' : ''}`}
                                        disabled={!enough || busyKey !== null}
                                        onClick={() =>
                                          void handleDonateSkill(def.id, pack.resource, pack.amount)
                                        }
                                      >
                                        <span className="ali-donate-res">
                                          {pack.amount} {pack.label}
                                        </span>
                                        <span className="ali-donate-xp mono">+{pack.xpGain} XP</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ==================== TAB 3: PRIVATER ALLIANZ-CHAT ==================== */}
              {myAlliance && tab === 'chat' && (
                <div className="ali-chat-wrap">
                  <div className="ali-chat-list" ref={chatListRef}>
                    {allianceChat.length === 0 ? (
                      <div className="ali-empty-state">
                        Noch keine Nachrichten im Allianz-Chat. Nur Mitglieder von [{myAlliance.tag}]{' '}
                        können diesen Kanal lesen.
                      </div>
                    ) : (
                      allianceChat.map((m) => {
                        const isMine = m.uid === session.uid;
                        const rMeta = ALLIANCE_RANKS[m.rank] || ALLIANCE_RANKS[1];
                        const dt = new Date(m.createdAt || Date.now());
                        const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
                          dt.getMinutes()
                        ).padStart(2, '0')}`;
                        return (
                          <div
                            key={m.messageId}
                            className={`ali-chat-msg${isMine ? ' is-mine' : ''}${
                              m.isSystem ? ' is-system' : ''
                            }`}
                          >
                            <div className="ali-chat-meta">
                              <span className="ali-chat-sender">
                                {m.tribeName}
                                {!m.isSystem && (
                                  <span
                                    className="ali-chat-rank mono"
                                    style={{ color: rMeta.color }}
                                  >
                                    {' '}
                                    · {rMeta.code} {rMeta.name}
                                  </span>
                                )}
                              </span>
                              <span className="ali-chat-time mono">{timeStr}</span>
                            </div>
                            <div className="ali-chat-text">{m.text}</div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <form className="ali-chat-form" onSubmit={handleSendChat} autoComplete="off">
                    <input
                      className="ali-input"
                      type="text"
                      maxLength={240}
                      placeholder={`Nachricht an [${myAlliance.tag}] ${myAlliance.name}...`}
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                    />
                    <button type="submit" className="ali-btn-primary ali-chat-send-btn">
                      Senden
                    </button>
                  </form>
                </div>
              )}

              {/* ==================== TAB 4: ALLIANZ SUCHEN TOOL ==================== */}
              {tab === 'search' && (
                <div className="ali-stack">
                  <form
                    className="ali-search-bar"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runSearch(searchQuery, onlyOpen, sortBy);
                    }}
                  >
                    <input
                      className="ali-input"
                      type="search"
                      maxLength={40}
                      placeholder="Nach Allianzname, [TAG] oder Anführer suchen..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <button type="submit" className="ali-btn-primary ali-search-btn" disabled={searching}>
                      {searching ? '...' : 'Suchen'}
                    </button>
                  </form>

                  <div className="ali-filter-row">
                    <label className="ali-checkbox-row">
                      <input
                        type="checkbox"
                        checked={onlyOpen}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setOnlyOpen(next);
                          void runSearch(searchQuery, next, sortBy);
                        }}
                      />
                      <span>Nur offene Allianzen</span>
                    </label>
                    <div className="ali-sort-group" role="group" aria-label="Sortierung">
                      {(
                        [
                          { id: 'power', label: 'Macht' },
                          { id: 'members', label: 'Mitglieder' },
                          { id: 'newest', label: 'Neu' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`ali-sort-btn${sortBy === opt.id ? ' active' : ''}`}
                          onClick={() => {
                            setSortBy(opt.id);
                            void runSearch(searchQuery, onlyOpen, opt.id);
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {visibleAlliances.length === 0 ? (
                    <div className="ali-empty-state">
                      Keine Allianzen gefunden.
                      {!myAlliance && (
                        <>
                          {' '}
                          <button
                            type="button"
                            className="ali-link-btn"
                            onClick={() => setTab('create')}
                          >
                            Jetzt erste Allianz gründen →
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="ali-directory-list">
                      {visibleAlliances.map((a) => {
                        const isMine = myAlliance?.allianceId === a.allianceId;
                        const isFull = a.memberCount >= a.memberLimit;
                        const canJoinNow = !myAlliance && a.openJoin && !isFull;

                        return (
                          <article key={a.allianceId} className="ali-dir-card">
                            <div className="ali-dir-main">
                              <div className="ali-dir-title-row">
                                <span
                                  className="ali-crest-sm mono"
                                  style={{ borderColor: a.emblemColor, color: a.emblemColor }}
                                >
                                  {a.tag}
                                </span>
                                <strong className="ali-dir-name">{a.name}</strong>
                                {isMine && <span className="ali-dir-mine">· Deine Allianz</span>}
                              </div>
                              <p className="ali-dir-desc">{a.description}</p>
                              <div className="ali-dir-meta mono">
                                Anführer: {a.leaderTribeName} · {a.memberCount}/{a.memberLimit}{' '}
                                Stämme · KK {a.totalPower.toLocaleString('de-DE')} · Gebiet R
                                {a.territoryRadius} · {a.totalSkillLevels} Skills
                              </div>
                            </div>
                            <div className="ali-dir-actions">
                              {canJoinNow ? (
                                <button
                                  type="button"
                                  className="ali-btn-primary ali-btn-compact"
                                  disabled={busyKey === `join:${a.allianceId}`}
                                  onClick={() => void handleJoin(a.allianceId)}
                                >
                                  Beitreten
                                </button>
                              ) : !myAlliance ? (
                                <span className="ali-dir-status">
                                  {isFull ? 'Voll' : 'Geschlossen'}
                                </span>
                              ) : null}
                              <button
                                type="button"
                                className="ali-btn-subtle ali-btn-compact"
                                onClick={() => {
                                  onJumpToTile(a.territoryCenter.tileX, a.territoryCenter.tileY);
                                  setOpen(false);
                                }}
                              >
                                Karte
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ==================== TAB 5: ALLIANZ ERSTELLEN ==================== */}
              {!myAlliance && tab === 'create' && (
                <form className="ali-form ali-stack" onSubmit={handleCreateSubmit}>
                  <div className="ali-create-note">
                    Als Gründer erhältst du automatisch <strong>Rang 5: Anführer</strong>. Dein
                    Dorf bei{' '}
                    <span className="mono">
                      X:{homeTile.x} · Y:{homeTile.y}
                    </span>{' '}
                    bildet das Zentrum eures neuen Allianzgebiets.
                  </div>

                  <div className="ali-form-grid">
                    <label className="ali-field">
                      <span>Allianzname (3–32 Zeichen)</span>
                      <input
                        className="ali-input"
                        type="text"
                        required
                        minLength={3}
                        maxLength={32}
                        placeholder="z. B. Caldera-Wächter"
                        value={createName}
                        onChange={(e) => setCreateName(e.target.value)}
                      />
                    </label>
                    <label className="ali-field">
                      <span>Kürzel [TAG] (2–5 Zeichen)</span>
                      <input
                        className="ali-input mono"
                        type="text"
                        required
                        minLength={2}
                        maxLength={5}
                        placeholder="CLD"
                        value={createTag}
                        onChange={(e) =>
                          setCreateTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                        }
                      />
                    </label>
                  </div>

                  <label className="ali-field">
                    <span>Beschreibung (optional)</span>
                    <textarea
                      className="ali-textarea"
                      rows={2}
                      maxLength={160}
                      placeholder="Ziele, Spielstil oder Anforderungen deiner Allianz..."
                      value={createDesc}
                      onChange={(e) => setCreateDesc(e.target.value)}
                    />
                  </label>

                  <div className="ali-field">
                    <span>Wappenfarbe</span>
                    <div className="ali-color-row">
                      {ALLIANCE_EMBLEM_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className={`ali-color-btn${createColor === c.hex ? ' active' : ''}`}
                          style={{ '--ali-swatch': c.hex } as React.CSSProperties}
                          onClick={() => setCreateColor(c.hex)}
                        >
                          <span className="ali-color-dot" />
                          <span>{c.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="ali-checkbox-row">
                    <input
                      type="checkbox"
                      checked={createOpenJoin}
                      onChange={(e) => setCreateOpenJoin(e.target.checked)}
                    />
                    <span>Offener Beitritt (Spieler dürfen über die Allianz-Suche direkt beitreten)</span>
                  </label>

                  <div className="ali-rank-preview">
                    <span className="ali-rank-preview-title">5 Ränge in deiner Allianz:</span>
                    <span className="ali-rank-preview-line">
                      R5 Anführer · R4 Vize-Anführer · R3 Kriegsherr · R2 Jäger · R1 Rekrut
                    </span>
                  </div>

                  <button
                    type="submit"
                    className="ali-btn-primary"
                    disabled={busyKey === 'create'}
                  >
                    {busyKey === 'create' ? 'Allianz wird gegründet...' : 'Allianz jetzt gründen'}
                  </button>
                </form>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
};
