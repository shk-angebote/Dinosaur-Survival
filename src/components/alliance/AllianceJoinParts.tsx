import React from 'react';
import type { AllianceDTO, JoinApplicantDTO } from '../../shared/apiTypes';
import { unmetRequirements, type JoinRequirements } from '../../shared/joinRules';
import { useI18n } from '../../shared/i18n';

const num = (n: number) => n.toLocaleString('de-DE');

/** „Ab Signalfeuer 10 · Ab 50.000 Kampfkraft“. Mit `village` steht in Rot, was dem Spieler fehlt. */
export const RequirementLine: React.FC<{ requirements: JoinRequirements; village?: { bonfireLevel: number; power: number } }> = ({ requirements, village }) => {
  const { t } = useI18n();
  const { minBonfire = 0, minPower = 0 } = requirements;
  if (!minBonfire && !minPower) return null;
  const unmet = village ? unmetRequirements(requirements, village) : [];
  return (
    <div className="ali-join-reqs">
      {minBonfire > 0 && <span className={unmet.includes('bonfire') ? 'is-unmet' : ''}>{t('ali.join.reqBonfire', { level: minBonfire })}</span>}
      {minPower > 0 && <span className={unmet.includes('power') ? 'is-unmet' : ''}>{t('ali.join.reqPower', { power: num(minPower) })}</span>}
    </div>
  );
};

export interface RequirementDraft { minBonfire: string; minPower: string }
export const EMPTY_REQUIREMENTS: RequirementDraft = { minBonfire: '', minPower: '' };
export const requirementDraft = (r: JoinRequirements): RequirementDraft => ({ minBonfire: r.minBonfire ? String(r.minBonfire) : '', minPower: r.minPower ? String(r.minPower) : '' });

/** Eingabefelder beim Gründen und in den Einstellungen. Den Wert prüft und begrenzt der Server. */
export const RequirementFields: React.FC<{ value: RequirementDraft; onChange: (next: RequirementDraft) => void }> = ({ value, onChange }) => {
  const { t } = useI18n();
  const field = (key: keyof RequirementDraft, maxLength: number) => (
    <label className="ali-field">
      <span>{t(`ali.join.${key}`)}</span>
      <input
        className="ali-input mono"
        type="text"
        inputMode="numeric"
        maxLength={maxLength}
        placeholder={t('ali.join.none')}
        value={value[key]}
        onChange={(e) => onChange({ ...value, [key]: e.target.value.replace(/\D/g, '') })}
      />
    </label>
  );
  return (
    <div className="ali-join-fields">
      <p className="ali-join-hint">{t('ali.join.closedHint')}</p>
      <div className="ali-join-field-row">
        {field('minBonfire', 2)}
        {field('minPower', 9)}
      </div>
      <p className="ali-join-hint">{t('ali.join.hint')}</p>
    </div>
  );
};

/** Offene Anfragen über der Mitgliederliste (nur Anführer und Vize). */
export const JoinRequestsPanel: React.FC<{
  alliance: AllianceDTO;
  applicants: JoinApplicantDTO[];
  busyKey: string | null;
  onDecide: (applicant: JoinApplicantDTO, accept: boolean) => void | Promise<void>;
}> = ({ alliance, applicants, busyKey, onDecide }) => {
  const { t } = useI18n();
  if (!applicants.length) return null;
  const isFull = alliance.memberCount >= alliance.memberLimit;
  return (
    <div className="ali-section ali-join-section">
      <div className="ali-section-head">
        <h3 className="ali-section-title">{t('ali.join.title', { count: applicants.length })}</h3>
      </div>
      {isFull && <p className="ali-join-hint is-warn">{t('ali.join.full')}</p>}
      <div className="ali-member-list">
        {applicants.map((a) => {
          const unmet = unmetRequirements(alliance, a);
          return (
            <div key={a.uid} className="ali-member-row">
              <div className="ali-join-who">
                <span className="ali-member-name" data-no-i18n>{a.tribeName}</span>
                <div className="ali-join-reqs">
                  <span className={unmet.includes('bonfire') ? 'is-unmet' : ''}>{t('ali.join.statBonfire', { level: a.bonfireLevel })}</span>
                  <span className={unmet.includes('power') ? 'is-unmet' : ''}>{t('ali.join.statPower', { power: num(a.power) })}</span>
                </div>
                {unmet.length > 0 && <div className="ali-join-below">{t('ali.join.below')}</div>}
              </div>
              <div className="ali-join-actions">
                <button type="button" className="ali-btn-primary ali-btn-compact" disabled={busyKey !== null || isFull} onClick={() => void onDecide(a, true)}>
                  {t('ali.join.accept')}
                </button>
                <button type="button" className="ali-btn-danger-sm" disabled={busyKey !== null} onClick={() => void onDecide(a, false)}>
                  {t('ali.join.decline')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
