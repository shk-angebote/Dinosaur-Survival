import React from 'react';
import { EmblemPicker } from './AllianceEmblem';
import { JoinRequestsPanel, RequirementFields, RequirementLine, type RequirementDraft } from './AllianceJoinParts';
import type {
  AllianceDTO,
  AllianceMemberDTO,
  AllianceRank,
  JoinApplicantDTO,
  VolcanoAllianceBuffsDTO,
} from '../../shared/apiTypes';
import {
  ALLIANCE_RANK_LIST,
  ALLIANCE_RANKS,
  canAssignRank,
  canKickMember,
} from '../../shared/allianceConfig';
import { useI18n } from '../../shared/i18n';

export interface AllianceMembersTabProps {
  myAlliance: AllianceDTO;
  myAllianceVolcanoBuffs: VolcanoAllianceBuffsDTO | null;
  sessionUid: string;
  myRank: AllianceRank;
  canManageSettings: boolean;
  editingSettings: boolean;
  noticeDraft: string;
  descDraft: string;
  openJoinDraft: boolean;
  requirementsDraft: RequirementDraft;
  onRequirementsDraftChange: (next: RequirementDraft) => void;
  applicants: JoinApplicantDTO[];
  onDecideRequest: (applicant: JoinApplicantDTO, accept: boolean) => void | Promise<void>;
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
  colorDraft: string;
  symbolDraft: string;
  onColorDraftChange: (color: string) => void;
  onSymbolDraftChange: (symbol: string) => void;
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
  sessionUid,
  myRank,
  canManageSettings,
  editingSettings,
  noticeDraft,
  descDraft,
  openJoinDraft,
  requirementsDraft,
  onRequirementsDraftChange,
  applicants,
  onDecideRequest,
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
  colorDraft,
  symbolDraft,
  onColorDraftChange,
  onSymbolDraftChange,
  onSaveSettings,
  onToggleRankGuide,
  onMemberSearchChange,
  onRankFilterChange,
  onRankChange,
  onKickMember,
  onLeaveAlliance,
  onCancelLeave,
}) => {
  const { t } = useI18n();
  return (
    <div className="ali-stack">
      <>
        {/* Aktiver Vulkan-Allianz-Buff Banner */}
        {myAllianceVolcanoBuffs && (
          <div className="ali-volc-buff-banner">
            <div className="ali-volc-buff-head">
              <span className="ali-volc-buff-title">
                {t('ali.members.volcCitadelActive', { tier: myAllianceVolcanoBuffs.tierLabel })}
              </span>
              <span className="ali-volc-buff-live">{t('ali.members.allMembers')}</span>
            </div>
            <div className="ali-volc-buff-stats mono">
              <span className="is-prod">
                {t('ali.members.resProd', { pct: myAllianceVolcanoBuffs.resourceProdPct })}
              </span>
              <span className="is-speed">
                {t('ali.members.troopSpeed', { pct: myAllianceVolcanoBuffs.troopSpeedPct })}
              </span>
            </div>
            <div className="ali-volc-buff-sub">
              {t('ali.members.stationedBy', {
                name: myAllianceVolcanoBuffs.holderTribeName || t('alliance.title'),
                count: myAllianceVolcanoBuffs.stationedTroopsTotal.toLocaleString('de-DE'),
              })}
            </div>
          </div>
        )}

        {/* 4-Column KPI Strip */}
        <div className="ali-stats-bar">
          <div className="ali-stat-cell">
            <span className="ali-stat-label">{t('ali.members.powerLabel')}</span>
            <strong className="ali-stat-val mono">
              {myAlliance.totalPower.toLocaleString('de-DE')}
            </strong>
          </div>
          <div className="ali-stat-cell">
            <span className="ali-stat-label">{t('ali.members.membersLabel')}</span>
            <strong className="ali-stat-val mono">
              {myAlliance.memberCount} / {myAlliance.memberLimit}
            </strong>
          </div>
          <div className="ali-stat-cell">
            <span className="ali-stat-label">{t('ali.members.territoryLabel')}</span>
            <strong className="ali-stat-val mono">
              X:{myAlliance.territoryCenter.tileX} · Y:{myAlliance.territoryCenter.tileY}
            </strong>
          </div>
          <div className="ali-stat-cell ali-stat-cell-action">
            <button type="button" className="ali-btn-subtle" onClick={onJumpToTerritory}>
              {t('ali.members.showTerritoryBtn')}
            </button>
          </div>
        </div>

        {/* Bekanntmachung & Einstellungen */}
        <div className="ali-section">
          <div className="ali-section-head">
            <h3 className="ali-section-title">{t('ali.members.noticeTitle')}</h3>
            <div className="ali-inline-meta">
              <span>
                {myAlliance.openJoin
                  ? t('ali.members.openJoin')
                  : t('ali.members.closedJoin')}
              </span>
              {canManageSettings && !editingSettings && (
                <button type="button" className="ali-link-btn" onClick={onOpenSettingsEditor}>
                  {t('ali.members.editBtn')}
                </button>
              )}
            </div>
          </div>

          {editingSettings ? (
            <form className="ali-form" onSubmit={onSaveSettings}>
              <label className="ali-field">
                <span>{t('ali.members.noticeField')}</span>
                <textarea
                  className="ali-textarea"
                  rows={2}
                  maxLength={240}
                  value={noticeDraft}
                  onChange={(e) => onNoticeDraftChange(e.target.value)}
                />
              </label>
              <label className="ali-field">
                <span>{t('ali.members.descField')}</span>
                <input
                  className="ali-input"
                  type="text"
                  maxLength={160}
                  value={descDraft}
                  onChange={(e) => onDescDraftChange(e.target.value)}
                />
              </label>
              <EmblemPicker symbol={symbolDraft} color={colorDraft} onSymbolChange={onSymbolDraftChange} onColorChange={onColorDraftChange} />
              <label className="ali-checkbox-row">
                <input
                  type="checkbox"
                  checked={openJoinDraft}
                  onChange={(e) => onOpenJoinDraftChange(e.target.checked)}
                />
                <span>{t('ali.members.openJoinCheck')}</span>
              </label>
              <RequirementFields value={requirementsDraft} onChange={onRequirementsDraftChange} />
              <div className="ali-btn-group">
                <button
                  type="submit"
                  className="ali-btn-primary"
                  disabled={busyKey === 'settings'}
                >
                  {t('ali.members.saveBtn')}
                </button>
                <button
                  type="button"
                  className="ali-btn-subtle"
                  onClick={onCloseSettingsEditor}
                >
                  {t('ali.members.cancelBtn')}
                </button>
              </div>
            </form>
          ) : (
            <>
              <p className="ali-notice-text">
                {myAlliance.notice || t('ali.members.noNotice')}
              </p>
              {myAlliance.description && (
                <p className="ali-desc-text">{myAlliance.description}</p>
              )}
              <RequirementLine requirements={myAlliance} />
            </>
          )}
        </div>

        <JoinRequestsPanel alliance={myAlliance} applicants={applicants} busyKey={busyKey} onDecide={onDecideRequest} />

        {/* Mitgliederliste mit 5-Ränge-Filter */}
        <div className="ali-section">
          <div className="ali-section-head">
            <h3 className="ali-section-title">
              {t('ali.members.listTitle', {
                shown: filteredMembers.length,
                total: myAlliance.members.length,
              })}
            </h3>
            <button type="button" className="ali-link-btn" onClick={onToggleRankGuide}>
              {showRankGuide
                ? t('ali.members.closeRankGuide')
                : t('ali.members.openRankGuide')}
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
              placeholder={t('ali.members.filterPlaceholder')}
              value={memberSearch}
              onChange={(e) => onMemberSearchChange(e.target.value)}
            />
            <div className="alidash-rank-filters" role="group" aria-label={t('ali.members.filterPlaceholder')}>
              <button
                type="button"
                className={`ali-sort-btn${rankFilter === 'all' ? ' active' : ''}`}
                onClick={() => onRankFilterChange('all')}
              >
                {t('ali.members.filterAll')}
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
              {t('ali.members.emptyFilter')}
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
                          <span data-no-i18n>{m.tribeName}</span>
                          {isSelf ? t('ali.members.youSuffix') : ''}
                        </span>
                        <span
                          className="ali-member-rank mono"
                          style={{ color: rMeta.color }}
                        >
                          {rMeta.code} {rMeta.name}
                        </span>
                      </div>
                      <div className="ali-member-meta mono">
                        {t('ali.members.memberMeta', {
                          bonfire: m.bonfireLevel,
                          power: m.power.toLocaleString('de-DE'),
                          xp: m.contributionXp.toLocaleString('de-DE'),
                        })}
                      </div>
                    </div>

                    {!isSelf && (assignableRanks.length > 0 || canKickThis) && (
                      <div className="ali-member-controls">
                        {assignableRanks.length > 0 && (
                          <select
                            className="ali-rank-select"
                            aria-label={`${m.tribeName}`}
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
                                  ? t('ali.members.transferLeaderOpt', {
                                      code: r.code,
                                      name: r.name,
                                    })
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
                            {t('ali.members.confirmTransferBtn')}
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
                            {isConfirmingKick
                              ? t('ali.members.confirmKickBtn')
                              : t('ali.members.kickBtn')}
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
                ? t('ali.members.confirmDisbandBtn')
                : t('ali.members.confirmLeaveBtn')
              : t('ali.members.leaveBtn')}
          </button>
          {confirmLeave && (
            <button
              type="button"
              className="ali-btn-subtle"
              onClick={onCancelLeave}
            >
              {t('ali.members.cancelBtn')}
            </button>
          )}
        </div>
      </>
    </div>
  );
};

