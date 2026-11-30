import React from 'react';
import type {
  AllianceDTO,
  AllianceMemberDTO,
  AllianceRank,
  VolcanoAllianceBuffsDTO,
} from '../../shared/apiTypes';
import {
  ALLIANCE_RANK_LIST,
  ALLIANCE_RANKS,
  canAssignRank,
  canKickMember,
} from '../../shared/allianceConfig';

export interface AllianceMembersTabProps {
  myAlliance: AllianceDTO;
  myAllianceVolcanoBuffs: VolcanoAllianceBuffsDTO | null;
  territoryRadius: number;
  sessionUid: string;
  myRank: AllianceRank;
  canManageSettings: boolean;
  editingSettings: boolean;
  noticeDraft: string;
  descDraft: string;
  openJoinDraft: boolean;
  busyKey: string | null;
  filteredMembers: AllianceMemberDTO[];
  showRankGuide: boolean;
  memberSearch: string;
  rankFilter: AllianceRank | 'all';
  confirmTransferUid: string | null;
  confirmKickUid: string | null;
  confirmLeave: boolean;
  onJumpToTerritory: () => void;
  onOpenSettingsEditor: () => void;
  onCloseSettingsEditor: () => void;
  onNoticeDraftChange: (value: string) => void;
  onDescDraftChange: (value: string) => void;
  onOpenJoinDraftChange: (checked: boolean) => void;
  onSaveSettings: (e: React.FormEvent) => void | Promise<void>;
  onToggleRankGuide: () => void;
  onMemberSearchChange: (value: string) => void;
  onRankFilterChange: (rank: AllianceRank | 'all') => void;
  onRankChange: (targetUid: string, nextRank: AllianceRank) => void | Promise<void>;
  onKickMember: (targetUid: string) => void | Promise<void>;
  onLeaveAlliance: () => void | Promise<void>;
  onCancelLeave: () => void;
}

export const AllianceMembersTab: React.FC<AllianceMembersTabProps> = ({
  myAlliance,
  myAllianceVolcanoBuffs,
  territoryRadius,
  sessionUid,
  myRank,
  canManageSettings,
  editingSettings,
  noticeDraft,
  descDraft,
  openJoinDraft,
  busyKey,
  filteredMembers,
  showRankGuide,
  memberSearch,
  rankFilter,
  confirmTransferUid,
  confirmKickUid,
  confirmLeave,
  onJumpToTerritory,
  onOpenSettingsEditor,
  onCloseSettingsEditor,
  onNoticeDraftChange,
  onDescDraftChange,
  onOpenJoinDraftChange,
  onSaveSettings,
  onToggleRankGuide,
  onMemberSearchChange,
  onRankFilterChange,
  onRankChange,
  onKickMember,
  onLeaveAlliance,
  onCancelLeave,
}) => {
  return (
    <div className="ali-stack">
      <>
        {/* Aktiver Vulkan-Allianz-Buff Banner */}
        {myAllianceVolcanoBuffs && (
          <div className="ali-volc-buff-banner">
            <div className="ali-volc-buff-head">
              <span className="ali-volc-buff-title">
                Vulkan-Zitadelle aktiv · {myAllianceVolcanoBuffs.tierLabel}
              </span>
              <span className="ali-volc-buff-live">Alle Mitglieder</span>
            </div>
            <div className="ali-volc-buff-stats mono">
              <span className="is-prod">
                +{myAllianceVolcanoBuffs.resourceProdPct}% Ressourcen-Produktion
              </span>
              <span className="is-speed">
                +{myAllianceVolcanoBuffs.troopSpeedPct}% Truppengeschwindigkeit
              </span>
            </div>
            <div className="ali-volc-buff-sub">
              Stationiert durch {myAllianceVolcanoBuffs.holderTribeName || 'Allianz'} (
              {myAllianceVolcanoBuffs.stationedTroopsTotal.toLocaleString('de-DE')} Einheiten)
            </div>
          </div>
        )}

        {/* 4-Column KPI Strip */}
        <div className="ali-stats-bar">
          <div className="ali-stat-cell">
            <span className="ali-stat-label">Allianz-Macht</span>
            <strong className="ali-stat-val mono">
              {myAlliance.totalPower.toLocaleString('de-DE')}
            </strong>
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
              {territoryRadius}
            </strong>
          </div>
          <div className="ali-stat-cell ali-stat-cell-action">
            <button type="button" className="ali-btn-subtle" onClick={onJumpToTerritory}>
              Gebiet zeigen
            </button>
          </div>
        </div>

        {/* Bekanntmachung & Einstellungen */}
        <div className="ali-section">
          <div className="ali-section-head">
            <h3 className="ali-section-title">Bekanntmachung & Beitritt</h3>
            <div className="ali-inline-meta">
              <span>{myAlliance.openJoin ? 'Offener Beitritt' : 'Geschlossen'}</span>
              {canManageSettings && !editingSettings && (
                <button type="button" className="ali-link-btn" onClick={onOpenSettingsEditor}>
                  Bearbeiten
                </button>
              )}
            </div>
          </div>

          {editingSettings ? (
            <form className="ali-form" onSubmit={onSaveSettings}>
              <label className="ali-field">
                <span>Bekanntmachung (für Mitglieder)</span>
                <textarea
                  className="ali-textarea"
                  rows={2}
                  maxLength={240}
                  value={noticeDraft}
                  onChange={(e) => onNoticeDraftChange(e.target.value)}
                />
              </label>
              <label className="ali-field">
                <span>Öffentliche Beschreibung (Allianz-Suche)</span>
                <input
                  className="ali-input"
                  type="text"
                  maxLength={160}
                  value={descDraft}
                  onChange={(e) => onDescDraftChange(e.target.value)}
                />
              </label>
              <label className="ali-checkbox-row">
                <input
                  type="checkbox"
                  checked={openJoinDraft}
                  onChange={(e) => onOpenJoinDraftChange(e.target.checked)}
                />
                <span>Offener Beitritt über das Allianz-Verzeichnis</span>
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
                  onClick={onCloseSettingsEditor}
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

        {/* Mitgliederliste mit 5-Ränge-Filter */}
        <div className="ali-section">
          <div className="ali-section-head">
            <h3 className="ali-section-title">
              Mitgliederliste ({filteredMembers.length} von {myAlliance.members.length})
            </h3>
            <button type="button" className="ali-link-btn" onClick={onToggleRankGuide}>
              {showRankGuide ? 'Rang-Übersicht schließen' : 'Alle 5 Ränge erklären'}
            </button>
          </div>

          {showRankGuide && (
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

          <div className="alidash-member-toolbar">
            <input
              className="ali-input alidash-member-search"
              type="search"
              maxLength={32}
              placeholder="Mitglied filtern..."
              value={memberSearch}
              onChange={(e) => onMemberSearchChange(e.target.value)}
            />
            <div className="alidash-rank-filters" role="group" aria-label="Nach Rang filtern">
              <button
                type="button"
                className={`ali-sort-btn${rankFilter === 'all' ? ' active' : ''}`}
                onClick={() => onRankFilterChange('all')}
              >
                Alle
              </button>
              {ALLIANCE_RANK_LIST.map((r) => (
                <button
                  key={r.rank}
                  type="button"
                  className={`ali-sort-btn${rankFilter === r.rank ? ' active' : ''}`}
                  onClick={() => onRankFilterChange(r.rank)}
                >
                  {r.code}
                </button>
              ))}
            </div>
          </div>

          {filteredMembers.length === 0 ? (
            <div className="ali-empty-state">
              Keine Mitglieder für diesen Filter gefunden.
            </div>
          ) : (
            <div className="ali-member-list">
              {filteredMembers.map((m) => {
                const rMeta = ALLIANCE_RANKS[m.rank] || ALLIANCE_RANKS[1];
                const isSelf = m.uid === sessionUid;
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
                        Feuer St.{m.bonfireLevel} · KK{' '}
                        {m.power.toLocaleString('de-DE')} ·{' '}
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
                                void onRankChange(m.uid, next);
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
                            onClick={() => void onRankChange(m.uid, 5)}
                          >
                            Übergabe bestätigen
                          </button>
                        )}

                        {canKickThis && (
                          <button
                            type="button"
                            className={`ali-btn-danger-sm${
                              isConfirmingKick ? ' armed' : ''
                            }`}
                            disabled={busyKey === `kick:${m.uid}`}
                            onClick={() => void onKickMember(m.uid)}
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
          )}
        </div>

        <div className="ali-footer-actions">
          <button
            type="button"
            className={`ali-btn-danger${confirmLeave ? ' armed' : ''}`}
            disabled={busyKey === 'leave'}
            onClick={() => void onLeaveAlliance()}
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
              onClick={onCancelLeave}
            >
              Abbrechen
            </button>
          )}
        </div>
      </>
    </div>
  );
};
