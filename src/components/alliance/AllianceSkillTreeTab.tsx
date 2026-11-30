import React from 'react';
import type { ResourceStock } from '../../game/gameRuntime';
import type { AllianceDTO, ResourceKey } from '../../shared/apiTypes';
import {
  ALLIANCE_CONTRIBUTION_PACKS,
  ALLIANCE_RESOURCE_LABELS,
  ALLIANCE_SKILL_BRANCHES,
  ALLIANCE_WAREHOUSE_XP_PER_UNIT,
  getSkillXpRequiredForNextLevel,
  isSkillPrerequisiteMet,
  type AllianceSkillBranch,
  type AllianceSkillDefinition,
  type AllianceTerritoryStats,
} from '../../shared/allianceConfig';

const RESOURCE_KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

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
}

export const AllianceSkillTreeTab: React.FC<AllianceSkillTreeTabProps> = ({
  myAlliance,
  resources,
  warehouse,
  territoryStats,
  totemCount,
  skillBranchView,
  skillsByBranch,
  visibleSkillBranches,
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
}) => {
  return (
    <div className="ali-stack">
      <div className="alidash-tree-header">
        <div>
          <strong className="alidash-tree-heading">Allianz-Skillbaum · Allianzgebiet</strong>
          <p className="alidash-tree-sub">
            Wähle einen Knoten im Skillbaum aus, spende Dorf-Rohstoffe oder Allianz-Lagerbestände
            für XP und schalte Gebiets-Erweiterungen frei.
          </p>
        </div>
        <div className="ali-stock-strip mono">
          <span>Fleisch {Math.floor(resources.meat)}</span>
          <span>· Holz {Math.floor(resources.wood)}</span>
          <span>· Stein {Math.floor(resources.stone)}</span>
          <span>· Fell {Math.floor(resources.fur)}</span>
        </div>
      </div>

      {/* Branch Switcher Bar: 3-Branch Overview or Single-Branch Deep View */}
      <div
        className="alidash-branch-switcher"
        role="tablist"
        aria-label="Skillbaum-Zweig wählen"
      >
        <button
          type="button"
          role="tab"
          aria-selected={skillBranchView === 'all'}
          className={`alidash-branch-tab${skillBranchView === 'all' ? ' is-active' : ''}`}
          onClick={() => onSelectBranchView('all')}
        >
          <span>Alle 3 Zweige</span>
          <span className="alidash-branch-tab-lvl mono">
            {myAlliance?.totalSkillLevels || 0}
          </span>
        </button>
        {ALLIANCE_SKILL_BRANCHES.map((b) => {
          const bNodes = skillsByBranch[b.id];
          const curSum = bNodes.reduce(
            (acc, n) => acc + (myAlliance?.skills[n.id]?.level || 0),
            0
          );
          const maxSum = bNodes.reduce((acc, n) => acc + n.maxLevel, 0);
          const shortTitle =
            b.id === 'territory'
              ? 'Gebiet & Bau'
              : b.id === 'economy'
              ? 'Wirtschaft'
              : 'Krieg & Schutz';
          return (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={skillBranchView === b.id}
              className={`alidash-branch-tab is-branch-${b.id}${
                skillBranchView === b.id ? ' is-active' : ''
              }`}
              onClick={() => {
                onSelectBranchView(b.id);
                if (selectedSkillDef.branch !== b.id && bNodes[0]) {
                  onSelectSkillId(bNodes[0].id);
                }
              }}
            >
              <span>{shortTitle}</span>
              <span className="alidash-branch-tab-lvl mono">
                {curSum}/{maxSum}
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive Visual Skill Tree + Stacked Inspector */}
      <div className="alidash-tree-layout">
        <div
          className={`alidash-graph-canvas ${
            skillBranchView === 'all' ? 'is-three-branch' : 'is-single-branch'
          }`}
          role="region"
          aria-label="Visueller Allianz-Skillbaum"
        >
          {visibleSkillBranches.map((branch) => {
            const nodes = skillsByBranch[branch.id];
            const branchCur = nodes.reduce(
              (acc, n) => acc + (myAlliance?.skills[n.id]?.level || 0),
              0
            );
            const branchMax = nodes.reduce((acc, n) => acc + n.maxLevel, 0);
            const compactBranchTitle =
              branch.id === 'territory'
                ? 'Gebiet & Bau'
                : branch.id === 'economy'
                ? 'Wirtschaft'
                : 'Krieg & Schutz';
            return (
              <div
                key={branch.id}
                className={`alidash-branch-col is-branch-${branch.id}`}
              >
                <div className="alidash-branch-head">
                  <span className="alidash-branch-title">
                    {skillBranchView === 'all' ? compactBranchTitle : branch.title}
                  </span>
                  <span className="alidash-branch-progress mono">
                    St. {branchCur}/{branchMax}
                  </span>
                </div>

                <div className="alidash-branch-nodes">
                  {nodes.map((def, idx) => {
                    const st = myAlliance?.skills[def.id] || { level: 0, xp: 0 };
                    const pre = isSkillPrerequisiteMet(def.id, myAlliance?.skills || {});
                    const isMax = st.level >= def.maxLevel;
                    const reqXp = getSkillXpRequiredForNextLevel(def.id, st.level);
                    const pct = isMax
                      ? 100
                      : reqXp > 0
                      ? Math.min(100, Math.round((st.xp / reqXp) * 100))
                      : 0;
                    const isReady =
                      Boolean(myAlliance) &&
                      !isMax &&
                      pre.met &&
                      reqXp > 0 &&
                      st.xp >= reqXp;
                    const isSelected = selectedSkillDef.id === def.id;
                    const isPriority = myAlliance?.prioritySkillId === def.id;
                    const nodeStatus = !pre.met
                      ? 'locked'
                      : isMax
                      ? 'maxed'
                      : isReady
                      ? 'ready'
                      : st.level > 0
                      ? 'active'
                      : 'available';

                    const prevNode = idx > 0 ? nodes[idx - 1] : null;
                    const prevLevel = prevNode
                      ? myAlliance?.skills[prevNode.id]?.level || 0
                      : 0;
                    const edgeActive =
                      prevNode && def.prerequisite
                        ? prevLevel >= def.prerequisite.minLevel
                        : false;

                    const statusText = isPriority
                      ? '★ Fokus'
                      : isReady
                      ? 'Bereit!'
                      : isMax
                      ? 'Max'
                      : !pre.met
                      ? `Ab St.${def.prerequisite?.minLevel || 1}`
                      : st.level > 0
                      ? `+${st.level * def.perLevelValue} ${def.valueUnit}`
                      : `${pct}% XP`;

                    return (
                      <React.Fragment key={def.id}>
                        {idx > 0 && (
                          <div
                            className={`alidash-edge${edgeActive ? ' is-unlocked' : ''}`}
                            aria-hidden="true"
                          >
                            <svg width="24" height="26" viewBox="0 0 24 26">
                              <line
                                x1="12"
                                y1="0"
                                x2="12"
                                y2="20"
                                stroke={
                                  edgeActive ? '#fb923c' : 'rgba(255,255,255,0.18)'
                                }
                                strokeWidth="2.4"
                                strokeDasharray={edgeActive ? undefined : '3 3'}
                              />
                              <path
                                d="M7.5 16l4.5 6 4.5-6"
                                fill="none"
                                stroke={
                                  edgeActive ? '#fbbf24' : 'rgba(255,255,255,0.24)'
                                }
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </div>
                        )}

                        <button
                          type="button"
                          className={`alidash-node is-${nodeStatus}${
                            isSelected ? ' is-selected' : ''
                          }${isPriority ? ' is-priority' : ''}`}
                          aria-pressed={isSelected}
                          onClick={() => {
                            onSelectSkillId(def.id);
                          }}
                        >
                          <div className="alidash-node-top">
                            <span className="alidash-node-tier mono">T{def.tier}</span>
                            <span className="alidash-node-lvl mono">
                              {st.level}/{def.maxLevel}
                            </span>
                          </div>

                          <div className="alidash-node-medallion-wrap">
                            <span className="alidash-node-icon">
                              {renderSkillGlyph(def.id)}
                            </span>
                          </div>

                          <span className="alidash-node-name">{def.name}</span>

                          {skillBranchView !== 'all' && (
                            <span className="alidash-node-effect">{def.shortEffect}</span>
                          )}

                          <span className="alidash-node-meta mono">{statusText}</span>

                          <div className="alidash-node-bar" aria-hidden="true">
                            <div
                              className="alidash-node-bar-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Skill Inspector & Donation / Upgrade Controls */}
        <aside
          ref={skillInspectorRef}
          className="alidash-inspector"
          aria-label="Skill-Details"
        >
          <div className="alidash-inspector-eyebrow mono">
            <span>AUSGEWÄHLTER KNOTEN · TIER {selectedSkillDef.tier}</span>
            <span>
              {selectedSkillDef.branch === 'territory'
                ? 'Gebiet & Bauwerke'
                : selectedSkillDef.branch === 'economy'
                ? 'Lager & Wirtschaft'
                : 'Krieg & Lazarett'}
            </span>
          </div>
          <div className="alidash-inspector-head">
            <span className="alidash-inspector-icon">
              {renderSkillGlyph(selectedSkillDef.id)}
            </span>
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
              <span>Aktuelle Stufe</span>
              <strong className="mono">
                Stufe {selectedSkillState.level} / {selectedSkillDef.maxLevel}
              </strong>
            </div>
            <div className="alidash-metric-row">
              <span>Aktiver Gebietsbonus</span>
              <strong className="mono">
                +{selectedSkillState.level * selectedSkillDef.perLevelValue}{' '}
                {selectedSkillDef.valueUnit}
              </strong>
            </div>
            {!selectedSkillIsMax && (
              <div className="alidash-metric-row">
                <span>Nächste Stufe</span>
                <strong className="mono">
                  +{(selectedSkillState.level + 1) * selectedSkillDef.perLevelValue}{' '}
                  {selectedSkillDef.valueUnit}
                </strong>
              </div>
            )}
          </div>

          {!myAlliance ? (
            <div className="alidash-preview-cta">
              <p>
                Tritt einer Allianz bei oder gründe eine neue, um Rohstoffe zu spenden und
                diesen Gebiets-Skill freizuschalten.
              </p>
              <button
                type="button"
                className="ali-btn-primary"
                onClick={onOpenDiscoverTab}
              >
                Allianz suchen oder gründen
              </button>
            </div>
          ) : !selectedSkillPre.met ? (
            <div className="ali-skill-lock-note">
              Gesperrt · Benötigt {selectedSkillPre.requiredSkillName} Stufe{' '}
              {selectedSkillPre.requiredLevel} (aktuell St.{' '}
              {selectedSkillPre.currentLevel}).
            </div>
          ) : selectedSkillIsMax ? (
            <div className="ali-skill-max-note mono">
              Maximalstufe erreicht (+
              {selectedSkillState.level * selectedSkillDef.perLevelValue}{' '}
              {selectedSkillDef.valueUnit}).
            </div>
          ) : (
            <>
              <div className="ali-xp-row">
                <div className="ali-xp-bar">
                  <div
                    className="ali-xp-fill"
                    style={{ width: `${selectedSkillPct}%` }}
                  />
                </div>
                <span className="ali-xp-text mono">
                  {selectedSkillState.xp} / {selectedSkillReqXp} XP ({selectedSkillPct}%)
                </span>
              </div>

              {selectedSkillReady ? (
                <div className="ali-upgrade-bar">
                  {canUpgradeSkills ? (
                    <button
                      type="button"
                      className="ali-btn-primary"
                      disabled={busyKey === `upgrade:${selectedSkillDef.id}`}
                      onClick={() => void onUpgradeSkill(selectedSkillDef.id)}
                    >
                      {selectedSkillState.level === 0
                        ? 'Jetzt freischalten (Stufe 1)'
                        : `Auf Stufe ${selectedSkillState.level + 1} ausbauen`}
                    </button>
                  ) : (
                    <div className="ali-ready-hint">
                      XP voll! Anführer (R5) oder Vize-Anführer (R4) können Stufe{' '}
                      {selectedSkillState.level + 1} freischalten.
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="alidash-donate-box">
                    <span className="alidash-donate-label">
                      Rohstoffe aus deinem Dorf spenden
                    </span>
                    <div className="alidash-donate-grid">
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
                              void onDonateSkill(
                                selectedSkillDef.id,
                                pack.resource,
                                pack.amount
                              )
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
                  </div>

                  {/* Schnell-Förderung aus dem gemeinsamen Allianz-Lager */}
                  <div className="alidash-wh-skillbox">
                    <div className="alidash-wh-skillbox-head">
                      <span className="alidash-donate-label">
                        Aus gemeinsamem Allianz-Lager fördern
                      </span>
                      <button
                        type="button"
                        className="ali-link-btn"
                        onClick={onOpenWarehouseTab}
                      >
                        Lager öffnen →
                      </button>
                    </div>
                    <div className="alidash-wh-ministock mono">
                      <span>Fl {Math.floor(warehouse.meat)}</span>
                      <span>· Ho {Math.floor(warehouse.wood)}</span>
                      <span>· St {Math.floor(warehouse.stone)}</span>
                      <span>· Fe {Math.floor(warehouse.fur)}</span>
                    </div>
                    {canSpendWarehouse ? (
                      <>
                        <button
                          type="button"
                          className="ali-btn-primary ali-btn-compact"
                          disabled={
                            busyKey !== null ||
                            warehouse.meat +
                              warehouse.wood +
                              warehouse.stone +
                              warehouse.fur <
                              1
                          }
                          onClick={() =>
                            void onFundSkillFromWarehouse(selectedSkillDef.id, {
                              autoFill: true,
                            })
                          }
                        >
                          Fehlende XP aus Allianz-Lager füllen
                        </button>
                        <div className="alidash-donate-grid">
                          {RESOURCE_KEYS.map((rk) => {
                            const stock = Math.floor(warehouse[rk] || 0);
                            const spendAmt = Math.min(100, stock);
                            const xpEst = Math.max(
                              1,
                              Math.round(spendAmt * ALLIANCE_WAREHOUSE_XP_PER_UNIT[rk])
                            );
                            return (
                              <button
                                key={rk}
                                type="button"
                                className={`ali-donate-btn${
                                  stock < 1 ? ' is-short' : ''
                                }`}
                                disabled={stock < 1 || busyKey !== null}
                                onClick={() =>
                                  void onFundSkillFromWarehouse(selectedSkillDef.id, {
                                    resource: rk,
                                    amount: spendAmt,
                                  })
                                }
                              >
                                <span className="ali-donate-res">
                                  {spendAmt || 100} {ALLIANCE_RESOURCE_LABELS[rk]}
                                </span>
                                <span className="ali-donate-xp mono">
                                  +
                                  {xpEst ||
                                    Math.round(100 * ALLIANCE_WAREHOUSE_XP_PER_UNIT[rk])}{' '}
                                  XP
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <p className="alidash-wh-rolehint">
                        Spende Rohstoffe im Tab „Lager &amp; Gebiet“ — Anführer (R5) und
                        Vize-Anführer (R4) setzen das Lager ein, um teure Skills sofort
                        freizuschalten.
                      </p>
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
                    ? 'Fokus-Markierung entfernen'
                    : 'Als Allianz-Fokus markieren'}
                </button>
              )}
            </>
          )}
        </aside>
      </div>

      {/* Active Combined Territory Bonuses Summary */}
      <div className="ali-section">
        <div className="ali-section-head">
          <h3 className="ali-section-title">Gesamte Allianzgebiets-Boni</h3>
          <span className="ali-inline-meta mono">
            Totems {totemCount}/{territoryStats.maxTotems} · Max.{' '}
            {territoryStats.memberLimit} Stämme
          </span>
        </div>
        <div className="ali-bonus-grid">
          <div className="ali-bonus-item">
            <span>Lager-Sammelrate</span>
            <strong className="mono">
              +{territoryStats.allianceNodeYieldBonusPct} %
            </strong>
          </div>
          <div className="ali-bonus-item">
            <span>Holz &amp; Stein</span>
            <strong className="mono">+{territoryStats.woodStoneBonusPct} %</strong>
          </div>
          <div className="ali-bonus-item">
            <span>Fleisch &amp; Fell</span>
            <strong className="mono">+{territoryStats.meatFurBonusPct} %</strong>
          </div>
          <div className="ali-bonus-item">
            <span>Feuerholz-Ersparnis</span>
            <strong className="mono">−{territoryStats.firewoodSavePct} %</strong>
          </div>
          <div className="ali-bonus-item">
            <span>Ausbildung</span>
            <strong className="mono">+{territoryStats.trainingBonusPct} %</strong>
          </div>
          <div className="ali-bonus-item">
            <span>Feldlazarett</span>
            <strong className="mono">+{territoryStats.healingBonusPct} %</strong>
          </div>
          <div className="ali-bonus-item">
            <span>Verteidigung</span>
            <strong className="mono">+{territoryStats.defenseBonusPct} %</strong>
          </div>
          <div className="ali-bonus-item">
            <span>Vulkan-Kraft</span>
            <strong className="mono">+{territoryStats.volcanoPowerBonusPct} %</strong>
          </div>
        </div>
      </div>
    </div>
  );
};
