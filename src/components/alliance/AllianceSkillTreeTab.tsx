import React, { useEffect, useState } from 'react';
import type { ResourceStock } from '../../game/gameRuntime';
import type { AllianceDTO, ResourceKey } from '../../shared/apiTypes';
import {
  ALLIANCE_CONTRIBUTION_PACKS,
  ALLIANCE_RESOURCE_LABELS,
  ALLIANCE_SKILL_BRANCHES,
  ALLIANCE_SKILL_MAP,
  ALLIANCE_SKILLS,
  ALLIANCE_WAREHOUSE_XP_PER_UNIT,
  getSkillXpRequiredForNextLevel,
  isSkillPrerequisiteMet,
  type AllianceSkillBranch,
  type AllianceSkillDefinition,
  type AllianceTerritoryStats,
} from '../../shared/allianceConfig';
import { allianceResearchDurationMs } from '../../shared/allianceResearch';
import { useI18n } from '../../shared/i18n';
import { ALLIANCE_ECONOMY_BONUS_CAP_PCT } from '../../shared/allianceEconomy';

const RESOURCE_KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];
const PACK_MULTIPLIERS = [1, 10, 50];

/** Uhr für laufende Forschung: 1d 04:12:09 */
function fmtClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return d > 0 ? `${d}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

/** Dauer kurz: 1d 6h, 4h 48m */
function fmtSpan(ms: number): string {
  const totalMin = Math.max(1, Math.round(ms / 60000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

export interface AllianceSkillTreeTabProps {
  myAlliance: AllianceDTO;
  resources: ResourceStock;
  warehouse: Record<ResourceKey, number>;
  territoryStats: AllianceTerritoryStats;
  totemCount: number;
  skillBranchView: 'all' | AllianceSkillBranch;
  skillsByBranch: Record<AllianceSkillBranch, AllianceSkillDefinition[]>;
  visibleSkillBranches: typeof ALLIANCE_SKILL_BRANCHES;
  selectedSkillDef: AllianceSkillDefinition;
  selectedSkillState: { level: number; xp: number };
  selectedSkillPre: {
    met: boolean;
    requiredSkillName?: string;
    requiredLevel?: number;
    currentLevel?: number;
  };
  selectedSkillIsMax: boolean;
  selectedSkillReqXp: number;
  selectedSkillPct: number;
  selectedSkillReady: boolean;
  canUpgradeSkills: boolean;
  canSpendWarehouse: boolean;
  canMarkPriority: boolean;
  busyKey: string | null;
  skillInspectorRef: React.RefObject<HTMLElement | null>;
  renderSkillGlyph: (skillId: string) => React.ReactNode;
  onSelectBranchView: (view: 'all' | AllianceSkillBranch) => void;
  onSelectSkillId: (skillId: string) => void;
  onOpenDiscoverTab: () => void;
  onOpenWarehouseTab: () => void;
  onUpgradeSkill: (skillId: string) => void | Promise<void>;
  onDonateSkill: (skillId: string, resource: ResourceKey, amount: number) => void | Promise<void>;
  onFundSkillFromWarehouse: (
    skillId: string,
    opts: { resource?: ResourceKey; amount?: number; autoFill?: boolean }
  ) => void | Promise<void>;
  onSetPrioritySkill: (skillId: string) => void | Promise<void>;
  /** Wird einmal aufgerufen, wenn die laufende Forschung abgelaufen ist (Allianz neu laden). */
  onResearchDue?: () => void;
}

export const AllianceSkillTreeTab: React.FC<AllianceSkillTreeTabProps> = ({
  myAlliance,
  resources,
  warehouse,
  territoryStats,
  totemCount,
  skillBranchView,
  skillsByBranch,
  selectedSkillDef,
  selectedSkillState,
  selectedSkillPre,
  selectedSkillIsMax,
  selectedSkillReqXp,
  selectedSkillPct,
  selectedSkillReady,
  canUpgradeSkills,
  canSpendWarehouse,
  canMarkPriority,
  busyKey,
  skillInspectorRef,
  renderSkillGlyph,
  onSelectBranchView,
  onSelectSkillId,
  onOpenDiscoverTab,
  onOpenWarehouseTab,
  onUpgradeSkill,
  onDonateSkill,
  onFundSkillFromWarehouse,
  onSetPrioritySkill,
  onResearchDue,
}) => {
  const { t } = useI18n();
  const [showBonus, setShowBonus] = useState(false);
  const [packMult, setPackMult] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const active = myAlliance?.activeResearch || null;
  const activeDef = active ? ALLIANCE_SKILL_MAP[active.skillId] : undefined;

  // Sekundentakt nur, solange eine Forschung läuft; nach Ablauf einmal neu laden
  useEffect(() => {
    if (!active) return undefined;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active?.skillId, active?.endsAt]);
  const dueFor = active ? active.endsAt : 0;
  useEffect(() => {
    if (!active) return undefined;
    const wait = Math.max(500, active.endsAt - Date.now() + 1500);
    const id = window.setTimeout(() => onResearchDue?.(), wait);
    return () => window.clearTimeout(id);
  }, [active?.skillId, dueFor]);

  const branchId: AllianceSkillBranch = skillBranchView === 'all' ? 'territory' : skillBranchView;
  const nodes = skillsByBranch[branchId] || [];

  const skills = myAlliance?.skills || {};
  const totalLevels = ALLIANCE_SKILLS.reduce((acc, n) => acc + (skills[n.id]?.level || 0), 0);
  const maxLevels = ALLIANCE_SKILLS.reduce((acc, n) => acc + n.maxLevel, 0);
  const maxedCount = ALLIANCE_SKILLS.filter((n) => (skills[n.id]?.level || 0) >= n.maxLevel).length;

  // Erstes Feld, dessen XP-Leiste voll ist (Fokus zuerst)
  const readyDef = (() => {
    if (active) return undefined;
    const isReady = (d: AllianceSkillDefinition) => {
      const st = skills[d.id] || { level: 0, xp: 0 };
      if (st.level >= d.maxLevel || !isSkillPrerequisiteMet(d.id, skills).met) return false;
      const req = getSkillXpRequiredForNextLevel(d.id, st.level);
      return req > 0 && st.xp >= req;
    };
    const focus = myAlliance?.prioritySkillId ? ALLIANCE_SKILL_MAP[myAlliance.prioritySkillId] : undefined;
    if (focus && isReady(focus)) return focus;
    return ALLIANCE_SKILLS.find(isReady);
  })();

  const durationOf = (d: AllianceSkillDefinition) =>
    allianceResearchDurationMs(d.id, skills[d.id]?.level || 0);

  const selectedIsRunning = Boolean(active && active.skillId === selectedSkillDef.id);

  const renderBranchTabs = () => (
    <div className="bk-tabs rs-tabs ali-rs-tabs" role="tablist" aria-label={t('ali.tree.heading')}>
      {ALLIANCE_SKILL_BRANCHES.map((b) => (
        <button
          key={b.id}
          type="button"
          role="tab"
          aria-selected={!showBonus && branchId === b.id}
          className={`bk-tab${!showBonus && branchId === b.id ? ' is-active' : ''}`}
          onClick={() => {
            setShowBonus(false);
            onSelectBranchView(b.id);
            if (selectedSkillDef.branch !== b.id && skillsByBranch[b.id][0]) {
              onSelectSkillId(skillsByBranch[b.id][0].id);
            }
          }}
        >
          {t(`ali.branch.${b.id}.short`)}
        </button>
      ))}
      <button
        type="button"
        role="tab"
        aria-selected={showBonus}
        className={`bk-tab${showBonus ? ' is-active' : ''}`}
        onClick={() => setShowBonus(true)}
      >
        {t('ali.rs.tabBonus')}
      </button>
    </div>
  );

  const renderBonuses = () => (
    <div className="ali-section">
      <div className="ali-section-head">
        <h3 className="ali-section-title">{t('ali.tree.totalBonusesTitle')}</h3>
        <span className="ali-inline-meta mono">
          {t('ali.tree.totemsAndMaxTribes', {
            totems: totemCount,
            maxTotems: territoryStats.maxTotems,
            limit: territoryStats.memberLimit,
          })}
        </span>
      </div>
      <div className="ali-bonus-grid">
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusNodeRate')}</span>
          <strong className="mono">+{territoryStats.allianceNodeYieldBonusPct} %</strong>
        </div>
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusWoodStone')}</span>
          <strong className="mono">+{Math.min(ALLIANCE_ECONOMY_BONUS_CAP_PCT, territoryStats.woodStoneBonusPct)} %{territoryStats.woodStoneBonusPct > ALLIANCE_ECONOMY_BONUS_CAP_PCT ? ` (${t('ali.tree.capped')})` : ''}</strong>
        </div>
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusMeatFur')}</span>
          <strong className="mono">+{Math.min(ALLIANCE_ECONOMY_BONUS_CAP_PCT, territoryStats.meatFurBonusPct)} %{territoryStats.meatFurBonusPct > ALLIANCE_ECONOMY_BONUS_CAP_PCT ? ` (${t('ali.tree.capped')})` : ''}</strong>
        </div>
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusFirewood')}</span>
          <strong className="mono">−{territoryStats.firewoodSavePct} %</strong>
        </div>
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusTraining')}</span>
          <strong className="mono">+{Math.min(ALLIANCE_ECONOMY_BONUS_CAP_PCT, territoryStats.trainingBonusPct)} %{territoryStats.trainingBonusPct > ALLIANCE_ECONOMY_BONUS_CAP_PCT ? ` (${t('ali.tree.capped')})` : ''}</strong>
        </div>
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusHealing')}</span>
          <strong className="mono">+{Math.min(ALLIANCE_ECONOMY_BONUS_CAP_PCT, territoryStats.healingBonusPct)} %{territoryStats.healingBonusPct > ALLIANCE_ECONOMY_BONUS_CAP_PCT ? ` (${t('ali.tree.capped')})` : ''}</strong>
        </div>
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusBeds')}</span>
          <strong className="mono">+{territoryStats.infirmaryBedsBonusPct} %</strong>
        </div>
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusPower')}</span>
          <strong className="mono">+{territoryStats.troopPowerBonusPct} %</strong>
        </div>
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusDefense')}</span>
          <strong className="mono">+{territoryStats.defenseBonusPct} %</strong>
        </div>
        <div className="ali-bonus-item">
          <span>{t('ali.tree.bonusVolcano')}</span>
          <strong className="mono">+{territoryStats.volcanoPowerBonusPct} %</strong>
        </div>
      </div>
    </div>
  );

  const renderChain = () => (
    <div className="ali-rs-chain">
      {nodes.map((def, idx) => {
        const st = skills[def.id] || { level: 0, xp: 0 };
        const pre = isSkillPrerequisiteMet(def.id, skills);
        const isMax = st.level >= def.maxLevel;
        const reqXp = getSkillXpRequiredForNextLevel(def.id, st.level);
        const pct = isMax ? 100 : reqXp > 0 ? Math.min(100, Math.floor((st.xp / reqXp) * 100)) : 0;
        const isRunning = Boolean(active && active.skillId === def.id);
        const isReady = !active && !isMax && pre.met && reqXp > 0 && st.xp >= reqXp;
        const status = isRunning
          ? 'running'
          : !pre.met
          ? 'locked'
          : isMax
          ? 'done'
          : isReady
          ? 'ready'
          : 'open';
        const isSelected = selectedSkillDef.id === def.id;
        const isPriority = myAlliance?.prioritySkillId === def.id;
        const statusText = isRunning
          ? fmtClock((active?.endsAt || 0) - nowMs)
          : isPriority
          ? t('ali.tree.statusFocus')
          : isReady
          ? t('ali.tree.statusReady')
          : isMax
          ? t('ali.tree.statusMax')
          : !pre.met
          ? t('ali.tree.statusReqLv', { lv: def.prerequisite?.minLevel || 1 })
          : `${pct}% XP`;
        return (
          <React.Fragment key={def.id}>
            {idx > 0 && (
              <div
                className={`ali-rs-link${
                  def.prerequisite &&
                  (skills[nodes[idx - 1].id]?.level || 0) >= def.prerequisite.minLevel
                    ? ' is-done'
                    : ''
                }`}
                aria-hidden="true"
              />
            )}
            <button
              type="button"
              className={`rs-node ali-rs-node is-${status}${isSelected ? ' is-selected' : ''}${
                isReady && canUpgradeSkills ? ' can-start' : ''
              }`}
              aria-pressed={isSelected}
              onClick={() => onSelectSkillId(def.id)}
            >
              <span className="rs-circle">{renderSkillGlyph(def.id)}</span>
              <span className="ali-rs-text">
                <span className="ali-rs-name">{def.name}</span>
                <span className="ali-rs-effect">{def.shortEffect}</span>
                <span className="rs-pips">
                  {Array.from({ length: def.maxLevel }, (_, i) => (
                    <i key={i} className={i < st.level ? 'on' : ''} />
                  ))}
                </span>
              </span>
              <span className="ali-rs-status mono">
                <span>
                  T{def.tier} · {st.level}/{def.maxLevel}
                </span>
                <span>{statusText}</span>
              </span>
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <div className="ali-stack ali-rs">
      <div className="alidash-tree-header">
        <div>
          <strong className="alidash-tree-heading">{t('ali.tree.heading')}</strong>
          <p className="alidash-tree-sub">{t('ali.tree.sub')}</p>
        </div>
        <div className="ali-stock-strip mono">
          <span>
            {ALLIANCE_RESOURCE_LABELS.meat} {Math.floor(resources.meat)}
          </span>
          <span>
            · {ALLIANCE_RESOURCE_LABELS.wood} {Math.floor(resources.wood)}
          </span>
          <span>
            · {ALLIANCE_RESOURCE_LABELS.stone} {Math.floor(resources.stone)}
          </span>
          <span>
            · {ALLIANCE_RESOURCE_LABELS.fur} {Math.floor(resources.fur)}
          </span>
        </div>
      </div>

      <div className="ali-rs-stats">
        <div>
          <span>{t('ali.rs.statLevels')}</span>
          <strong className="mono">
            {totalLevels} / {maxLevels}
          </strong>
        </div>
        <div>
          <span>{t('ali.rs.statMaxed')}</span>
          <strong className="mono">
            {maxedCount} / {ALLIANCE_SKILLS.length}
          </strong>
        </div>
        <div>
          <span>{t('ali.rs.statSlots')}</span>
          <strong className="mono">{territoryStats.memberLimit}</strong>
        </div>
      </div>

      {active && activeDef && (
        <div className="rs-banner rs-running">
          <div className="card-top-row">
            <div>
              <p className="card-title">
                {t('ali.rs.running', { name: activeDef.name, lv: active.targetLevel })}
              </p>
              <p className="card-effect">{activeDef.shortEffect}</p>
            </div>
            <span className="status-text running mono">
              {active.endsAt - nowMs > 0 ? fmtClock(active.endsAt - nowMs) : t('ali.rs.finishing')}
            </span>
          </div>
          <div className="prog-bar">
            <div
              className="prog-fill"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(
                    0,
                    ((nowMs - active.startedAt) / Math.max(1, active.endsAt - active.startedAt)) * 100
                  )
                ).toFixed(1)}%`,
              }}
            />
          </div>
        </div>
      )}

      {!active && readyDef && (
        <div className="rs-banner rs-recommend">
          <p className="rs-kicker">{t('ali.rs.readyKicker')}</p>
          <button
            type="button"
            className="rs-recommend-main"
            onClick={() => {
              setShowBonus(false);
              onSelectBranchView(readyDef.branch);
              onSelectSkillId(readyDef.id);
            }}
          >
            <span className="rs-circle ali-rs-mini">{renderSkillGlyph(readyDef.id)}</span>
            <span className="rs-recommend-text">
              <strong>{readyDef.name}</strong>
              <span>{readyDef.shortEffect}</span>
              <span className="mono">
                {t('ali.rs.duration', { time: fmtSpan(durationOf(readyDef)) })}
              </span>
            </span>
          </button>
          {canUpgradeSkills ? (
            <button
              type="button"
              className="btn-primary"
              disabled={busyKey !== null}
              onClick={() => void onUpgradeSkill(readyDef.id)}
            >
              {t('ali.rs.startBtn')}
            </button>
          ) : (
            <p className="rs-recommend-cost">
              {t('ali.rs.readyHintRole', { lv: (skills[readyDef.id]?.level || 0) + 1 })}
            </p>
          )}
        </div>
      )}

      {renderBranchTabs()}

      {showBonus ? (
        renderBonuses()
      ) : (
        <>
          {renderChain()}

          {/* Ausgewähltes Feld: Details, Spenden, Forschung starten */}
          <aside
            ref={skillInspectorRef}
            className="alidash-inspector"
            aria-label={selectedSkillDef.name}
          >
            <div className="alidash-inspector-eyebrow mono">
              <span>{t('ali.tree.selectedNodeEyebrow', { tier: selectedSkillDef.tier })}</span>
              <span>{t(`ali.branch.${selectedSkillDef.branch}.title`)}</span>
            </div>
            <div className="alidash-inspector-head">
              <span className="alidash-inspector-icon">{renderSkillGlyph(selectedSkillDef.id)}</span>
              <div className="alidash-inspector-titles">
                <div className="ali-skill-title-row">
                  <span className="ali-skill-tier mono">Tier {selectedSkillDef.tier}</span>
                  <h3 className="ali-skill-name">{selectedSkillDef.name}</h3>
                </div>
                <p className="ali-skill-effect">{selectedSkillDef.shortEffect}</p>
              </div>
            </div>

            <p className="ali-skill-desc">{selectedSkillDef.description}</p>

            <div className="alidash-inspector-metrics">
              <div className="alidash-metric-row">
                <span>{t('ali.tree.currentLevel')}</span>
                <strong className="mono">
                  {t('ali.tree.levelOfMax', {
                    cur: selectedSkillState.level,
                    max: selectedSkillDef.maxLevel,
                  })}
                </strong>
              </div>
              <div className="alidash-metric-row">
                <span>{t('ali.tree.activeBonus')}</span>
                <strong className="mono">
                  +{selectedSkillState.level * selectedSkillDef.perLevelValue}{' '}
                  {selectedSkillDef.valueUnit}
                </strong>
              </div>
              {!selectedSkillIsMax && (
                <div className="alidash-metric-row">
                  <span>{t('ali.tree.nextLevel')}</span>
                  <strong className="mono">
                    +{(selectedSkillState.level + 1) * selectedSkillDef.perLevelValue}{' '}
                    {selectedSkillDef.valueUnit}
                  </strong>
                </div>
              )}
              {!selectedSkillIsMax && (
                <div className="alidash-metric-row">
                  <span>{t('ali.rs.durationLabel')}</span>
                  <strong className="mono">{fmtSpan(durationOf(selectedSkillDef))}</strong>
                </div>
              )}
            </div>

            {!myAlliance ? (
              <div className="alidash-preview-cta">
                <p>{t('ali.tree.noAllianceCta')}</p>
                <button type="button" className="ali-btn-primary" onClick={onOpenDiscoverTab}>
                  {t('ali.tree.findOrCreateBtn')}
                </button>
              </div>
            ) : !selectedSkillPre.met ? (
              <div className="ali-skill-lock-note">
                {t('ali.tree.lockedNote', {
                  name: selectedSkillPre.requiredSkillName || '',
                  req: selectedSkillPre.requiredLevel || 1,
                  cur: selectedSkillPre.currentLevel || 0,
                })}
              </div>
            ) : selectedSkillIsMax ? (
              <div className="ali-skill-max-note mono">
                {t('ali.tree.maxReachedNote', {
                  val: selectedSkillState.level * selectedSkillDef.perLevelValue,
                  unit: selectedSkillDef.valueUnit,
                })}
              </div>
            ) : selectedIsRunning && active ? (
              <div className="ali-skill-max-note mono">
                {t('ali.rs.researchingNote', { time: fmtClock(active.endsAt - nowMs) })}
              </div>
            ) : (
              <>
                <div className="ali-xp-row">
                  <div className="ali-xp-bar">
                    <div className="ali-xp-fill" style={{ width: `${selectedSkillPct}%` }} />
                  </div>
                  <span className="ali-xp-text mono">
                    {selectedSkillState.xp.toLocaleString()} / {selectedSkillReqXp.toLocaleString()} XP (
                    {selectedSkillPct}%)
                  </span>
                </div>

                {selectedSkillReady ? (
                  <div className="ali-upgrade-bar">
                    {active ? (
                      <div className="ali-ready-hint">{t('ali.rs.busyHint')}</div>
                    ) : canUpgradeSkills ? (
                      <button
                        type="button"
                        className="ali-btn-primary"
                        disabled={busyKey === `upgrade:${selectedSkillDef.id}`}
                        onClick={() => void onUpgradeSkill(selectedSkillDef.id)}
                      >
                        {t('ali.rs.startBtnLv', { lv: selectedSkillState.level + 1 })}
                      </button>
                    ) : (
                      <div className="ali-ready-hint">
                        {t('ali.rs.readyHintRole', { lv: selectedSkillState.level + 1 })}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="ali-rs-mult" role="group" aria-label={t('ali.rs.packMult')}>
                      <span>{t('ali.rs.packMult')}</span>
                      {PACK_MULTIPLIERS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={`ali-rs-mult-btn${packMult === m ? ' is-active' : ''}`}
                          onClick={() => setPackMult(m)}
                        >
                          ×{m}
                        </button>
                      ))}
                    </div>
                    <div className="alidash-donate-box">
                      <span className="alidash-donate-label">{t('ali.tree.donateVillageRes')}</span>
                      <div className="alidash-donate-grid">
                        {ALLIANCE_CONTRIBUTION_PACKS.map((pack) => {
                          const have = Math.floor(Number(resources[pack.resource] || 0));
                          const amount = pack.amount * packMult;
                          const enough = have >= amount;
                          return (
                            <button
                              key={pack.resource}
                              type="button"
                              className={`ali-donate-btn${!enough ? ' is-short' : ''}`}
                              disabled={!enough || busyKey !== null}
                              onClick={() =>
                                void onDonateSkill(selectedSkillDef.id, pack.resource, amount)
                              }
                            >
                              <span className="ali-donate-res">
                                {amount} {pack.label}
                              </span>
                              <span className="ali-donate-xp mono">
                                +{pack.xpGain * packMult} XP
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Schnell-Förderung aus dem gemeinsamen Allianz-Lager */}
                    <div className="alidash-wh-skillbox">
                      <div className="alidash-wh-skillbox-head">
                        <span className="alidash-donate-label">{t('ali.tree.fundFromWarehouse')}</span>
                        <button type="button" className="ali-link-btn" onClick={onOpenWarehouseTab}>
                          {t('ali.tree.openWarehouseLink')}
                        </button>
                      </div>
                      <div className="alidash-wh-ministock mono">
                        <span>
                          {ALLIANCE_RESOURCE_LABELS.meat.slice(0, 2)} {Math.floor(warehouse.meat)}
                        </span>
                        <span>
                          · {ALLIANCE_RESOURCE_LABELS.wood.slice(0, 2)} {Math.floor(warehouse.wood)}
                        </span>
                        <span>
                          · {ALLIANCE_RESOURCE_LABELS.stone.slice(0, 2)} {Math.floor(warehouse.stone)}
                        </span>
                        <span>
                          · {ALLIANCE_RESOURCE_LABELS.fur.slice(0, 2)} {Math.floor(warehouse.fur)}
                        </span>
                      </div>
                      {canSpendWarehouse ? (
                        <>
                          <button
                            type="button"
                            className="ali-btn-primary ali-btn-compact"
                            disabled={
                              busyKey !== null ||
                              warehouse.meat + warehouse.wood + warehouse.stone + warehouse.fur < 1
                            }
                            onClick={() =>
                              void onFundSkillFromWarehouse(selectedSkillDef.id, { autoFill: true })
                            }
                          >
                            {t('ali.tree.autoFillXpBtn')}
                          </button>
                          <div className="alidash-donate-grid">
                            {RESOURCE_KEYS.map((rk) => {
                              const stock = Math.floor(warehouse[rk] || 0);
                              const spendAmt = Math.min(100 * packMult, stock);
                              const xpEst = Math.max(
                                1,
                                Math.round(spendAmt * ALLIANCE_WAREHOUSE_XP_PER_UNIT[rk])
                              );
                              return (
                                <button
                                  key={rk}
                                  type="button"
                                  className={`ali-donate-btn${stock < 1 ? ' is-short' : ''}`}
                                  disabled={stock < 1 || busyKey !== null}
                                  onClick={() =>
                                    void onFundSkillFromWarehouse(selectedSkillDef.id, {
                                      resource: rk,
                                      amount: spendAmt,
                                    })
                                  }
                                >
                                  <span className="ali-donate-res">
                                    {spendAmt || 100 * packMult} {ALLIANCE_RESOURCE_LABELS[rk]}
                                  </span>
                                  <span className="ali-donate-xp mono">+{xpEst} XP</span>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <p className="alidash-wh-rolehint">{t('ali.tree.warehouseRoleHint')}</p>
                      )}
                    </div>
                  </>
                )}

                {canMarkPriority && (
                  <button
                    type="button"
                    className="ali-btn-subtle"
                    disabled={busyKey === `prio:${selectedSkillDef.id}`}
                    onClick={() => void onSetPrioritySkill(selectedSkillDef.id)}
                  >
                    {myAlliance.prioritySkillId === selectedSkillDef.id
                      ? t('ali.tree.removeFocusBtn')
                      : t('ali.tree.markFocusBtn')}
                  </button>
                )}
              </>
            )}
          </aside>
        </>
      )}
    </div>
  );
};
