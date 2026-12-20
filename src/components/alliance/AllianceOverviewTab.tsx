import React from 'react';
import type { ResourceStock } from '../../game/gameRuntime';
import type {
  AllianceDTO,
  AllianceRank,
  ResourceKey,
  WorldAllianceNodeDTO,
} from '../../shared/apiTypes';
import {
  ALLIANCE_HQ_BUILD_COST,
  ALLIANCE_HQ_MIN_MEMBERS,
  ALLIANCE_HQ2_BUILD_COST,
  ALLIANCE_HQ2_MIN_MEMBERS,
  hasWarehouseResources,
  ALLIANCE_RESOURCE_LABELS,
  ALLIANCE_TERRITORY_FIELD_SIZE,
  ALLIANCE_TOTEM_BUILD_COST,
  ALLIANCE_WAREHOUSE_DONATE_PRESETS,
  isTileInside15x15Field,
  type AllianceTerritoryStats,
} from '../../shared/allianceConfig';
import { DODO_NEST_BUILD_COST, DODO_NEST_MAX_LEVEL, dodoNestUpgradeCost } from '../../shared/dodoNest';
import { useI18n } from '../../shared/i18n';
import { tm } from '../../shared/mailI18n';
import { ConstructionCard } from './ConstructionCard';
import { AllianceLevelCard } from './AllianceLevelCard';
import type { RallyTroopSnapshot } from '../../game/gameRuntime';
import type { BuilderTroops } from '../../shared/allianceConstruction';

const RESOURCE_KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

export interface AllianceOverviewTabProps {
  myAlliance: AllianceDTO;
  territoryStats: AllianceTerritoryStats;
  warehouse: Record<ResourceKey, number>;
  passiveIncomePerMin: Record<ResourceKey, number>;
  resources: ResourceStock;
  donateResource: ResourceKey;
  donateAmountInput: string;
  busyKey: string | null;
  myRank: AllianceRank;
  confirmDismantleHq: boolean;
  confirmDismantleTotemId: string | null;
  hqMembersOk: boolean;
  hqCostOk: boolean;
  canStartHqBuild: boolean;
  canBuildStructures: boolean;
  totemCount: number;
  totemCostOk: boolean;
  canStartTotemBuild: boolean;
  allianceNodes: WorldAllianceNodeDTO[];
  myOwnedAllianceNodes: WorldAllianceNodeDTO[];
  nearbyFreeAllianceNodes: Array<{ node: WorldAllianceNodeDTO; dist: number }>;
  onDonateResourceChange: (resource: ResourceKey) => void;
  onDonateAmountInputChange: (value: string) => void;
  onDonateToWarehouse: (resource: ResourceKey, rawAmount: number) => void | Promise<void>;
  onJumpToTileAndClose: (tileX: number, tileY: number) => void;
  onDismantleHq: () => void | Promise<void>;
  onOpenSkillInTree: (skillId: string) => void;
  onStartPlacementAndClose: (kind: 'hq' | 'hq2' | 'totem' | 'nest') => void;
  onUpgradeNest: () => void | Promise<void>;
  getTroopSnapshot: () => RallyTroopSnapshot;
  onSendBuilders: (troops: BuilderTroops) => Promise<{ ok: boolean; error?: string }>;
  onCancelConstruction: () => Promise<{ ok: boolean; error?: string }>;
  onDismantleTotem: (totemId: string) => void | Promise<void>;
}

export const AllianceOverviewTab: React.FC<AllianceOverviewTabProps> = ({
  myAlliance,
  territoryStats,
  warehouse,
  passiveIncomePerMin,
  resources,
  donateResource,
  donateAmountInput,
  busyKey,
  myRank,
  confirmDismantleHq,
  confirmDismantleTotemId,
  hqMembersOk,
  hqCostOk,
  canStartHqBuild,
  canBuildStructures,
  totemCount,
  totemCostOk,
  canStartTotemBuild,
  allianceNodes,
  myOwnedAllianceNodes,
  nearbyFreeAllianceNodes,
  onDonateResourceChange,
  onDonateAmountInputChange,
  onDonateToWarehouse,
  onJumpToTileAndClose,
  onDismantleHq,
  onOpenSkillInTree,
  onStartPlacementAndClose,
  getTroopSnapshot,
  onSendBuilders,
  onCancelConstruction,
  onDismantleTotem,
  onUpgradeNest,
}) => {
  const { t } = useI18n();
  const hq2Min = myAlliance.hq2MinMembers ?? ALLIANCE_HQ2_MIN_MEMBERS;
  const hq2MembersOk = myAlliance.memberCount >= hq2Min;
  const hq2CostOk = hasWarehouseResources(warehouse, ALLIANCE_HQ2_BUILD_COST);
  const hq2SkillOk = territoryStats.deadLandLevel >= 1;
  const canStartHq2Build = Boolean(
    myAlliance.hq && !myAlliance.hq2 && !myAlliance.construction && canBuildStructures && hq2SkillOk && hq2MembersOk && hq2CostOk
  );

  return (
    <div className="ali-stack">
      {/* 0. Allianz-Level */}
      <AllianceLevelCard ep={myAlliance.ep} />

      {/* 1. Gemeinsames Allianz-Lager */}
      <div className="ali-section">
        <div className="ali-section-head">
          <h3 className="ali-section-title">{t('ali.ov.whTitle')}</h3>
          <span className="ali-inline-meta mono">
            {t('ali.ov.whCap', { cap: territoryStats.warehouseCapacity.toLocaleString() })}
          </span>
        </div>
        <div className="alidash-wh-grid">
          {RESOURCE_KEYS.map((rk) => {
            const qty = Math.floor(warehouse[rk] || 0);
            const pct = Math.min(
              100,
              Math.round((qty / Math.max(1, territoryStats.warehouseCapacity)) * 100)
            );
            const rate = passiveIncomePerMin[rk] || 0;
            return (
              <div key={rk} className="alidash-wh-card">
                <div className="alidash-wh-top">
                  <span className="alidash-wh-label">{ALLIANCE_RESOURCE_LABELS[rk]}</span>
                  {rate > 0 && (
                    <span className="alidash-wh-rate mono">
                      {t('ali.ov.perMin', { rate })}
                    </span>
                  )}
                </div>
                <strong className="alidash-wh-val mono">{qty.toLocaleString()}</strong>
                <div className="alidash-wh-bar" aria-hidden="true">
                  <div className="alidash-wh-bar-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Spenden ins Allianz-Lager */}
        <div className="alidash-wh-donate">
          <div className="alidash-wh-donate-head">
            <span className="alidash-donate-label">{t('ali.ov.donateTitle')}</span>
            <span className="alidash-wh-hint">{t('ali.ov.donateHint')}</span>
          </div>
          <div className="alidash-wh-res-tabs" role="group" aria-label={t('ali.ov.donateTitle')}>
            {RESOURCE_KEYS.map((rk) => {
              const have = Math.floor(Number(resources[rk] || 0));
              return (
                <button
                  key={rk}
                  type="button"
                  className={`ali-sort-btn${donateResource === rk ? ' active' : ''}`}
                  onClick={() => onDonateResourceChange(rk)}
                >
                  {ALLIANCE_RESOURCE_LABELS[rk]} ({have.toLocaleString()})
                </button>
              );
            })}
          </div>
          <div className="alidash-wh-donate-row">
            <div className="alidash-wh-presets">
              {ALLIANCE_WAREHOUSE_DONATE_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className="ali-btn-subtle ali-btn-compact mono"
                  disabled={
                    busyKey !== null ||
                    Math.floor(Number(resources[donateResource] || 0)) < amt
                  }
                  onClick={() => void onDonateToWarehouse(donateResource, amt)}
                >
                  +{amt}
                </button>
              ))}
              <button
                type="button"
                className="ali-btn-subtle ali-btn-compact mono"
                disabled={
                  busyKey !== null ||
                  Math.floor(Number(resources[donateResource] || 0)) < 1 ||
                  Math.max(
                    0,
                    territoryStats.warehouseCapacity - (warehouse[donateResource] || 0)
                  ) < 1
                }
                onClick={() => {
                  const have = Math.floor(Number(resources[donateResource] || 0));
                  const room = Math.max(
                    0,
                    territoryStats.warehouseCapacity - (warehouse[donateResource] || 0)
                  );
                  const maxDonate = Math.min(have, room, 50000);
                  if (maxDonate >= 1) {
                    onDonateAmountInputChange(String(maxDonate));
                    void onDonateToWarehouse(donateResource, maxDonate);
                  }
                }}
              >
                Max
              </button>
            </div>
            <form
              className="alidash-wh-custom-form"
              onSubmit={(e) => {
                e.preventDefault();
                void onDonateToWarehouse(donateResource, Number(donateAmountInput));
              }}
            >
              <input
                className="ali-input alidash-wh-num mono"
                type="number"
                min={1}
                max={50000}
                step={1}
                aria-label={t('ali.ov.donateBtn')}
                value={donateAmountInput}
                onChange={(e) => onDonateAmountInputChange(e.target.value)}
              />
              <button
                type="submit"
                className="ali-btn-primary ali-btn-compact"
                disabled={
                  busyKey !== null ||
                  Math.floor(Number(resources[donateResource] || 0)) < 1
                }
              >
                {t('ali.ov.donateBtn')}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* 2. Allianz-Hauptstützpunkt (HQ) & 25×25 Totempfähle */}
      <div className="alidash-struct-grid">
        {myAlliance.construction && (
          <ConstructionCard
            myAlliance={myAlliance}
            canCancel={canBuildStructures}
            getTroopSnapshot={getTroopSnapshot}
            onSend={onSendBuilders}
            onCancel={onCancelConstruction}
            onJumpToTile={onJumpToTileAndClose}
          />
        )}
        {/* Hauptstützpunkt */}
        <div className="ali-section alidash-struct-card">
          <div className="ali-section-head">
            <h3 className="ali-section-title">{t('ali.ov.hqTitle')}</h3>
            <span className="ali-inline-meta mono">
              {myAlliance.hq
                ? `[${myAlliance.hq.tileX}, ${myAlliance.hq.tileY}]`
                : t('ali.ov.notBuilt')}
            </span>
          </div>

          {myAlliance.hq ? (
            <div className="alidash-struct-body">
              <p className="alidash-struct-desc">
                {t('ali.ov.hqBuiltDesc', {
                  tribe: myAlliance.hq.builtByTribeName,
                  size: ALLIANCE_TERRITORY_FIELD_SIZE,
                })}
              </p>
              <div className="ali-btn-group">
                <button
                  type="button"
                  className="ali-btn-subtle ali-btn-compact"
                  onClick={() => {
                    if (!myAlliance.hq) return;
                    onJumpToTileAndClose(myAlliance.hq.tileX, myAlliance.hq.tileY);
                  }}
                >
                  {t('ali.ov.showOnMap')}
                </button>
                {myRank === 5 && (
                  <button
                    type="button"
                    className={`ali-btn-danger-sm${confirmDismantleHq ? ' armed' : ''}`}
                    disabled={busyKey === 'dismantle-hq'}
                    onClick={() => void onDismantleHq()}
                  >
                    {confirmDismantleHq
                      ? t('ali.ov.confirmDismantleHq')
                      : t('ali.ov.dismantleHq')}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="alidash-struct-body">
              <ul className="alidash-req-list">
                <li className={territoryStats.hqUnlocked ? 'is-met' : 'is-missing'}>
                  <span>
                    {territoryStats.hqUnlocked ? '✓' : '✕'} {t('ali.ov.reqHqSkill')}
                  </span>
                  {!territoryStats.hqUnlocked && (
                    <button
                      type="button"
                      className="ali-link-btn"
                      onClick={() => onOpenSkillInTree('territory_hq')}
                    >
                      {t('ali.ov.skillTreeLink')}
                    </button>
                  )}
                </li>
                <li className={hqMembersOk ? 'is-met' : 'is-missing'}>
                  <span>
                    {hqMembersOk ? '✓' : '✕'}{' '}
                    {t('ali.ov.reqMinMembers', { min: myAlliance.hqMinMembers ?? ALLIANCE_HQ_MIN_MEMBERS })}
                  </span>
                  <span className="mono">
                    {myAlliance.memberCount}/{myAlliance.hqMinMembers ?? ALLIANCE_HQ_MIN_MEMBERS}
                  </span>
                </li>
                <li className={hqCostOk ? 'is-met' : 'is-missing'}>
                  <span>
                    {hqCostOk ? '✓' : '✕'} {t('ali.ov.reqBuildCost')}
                  </span>
                  <span className="mono">
                    {ALLIANCE_HQ_BUILD_COST.meat} {ALLIANCE_RESOURCE_LABELS.meat.slice(0, 2)} ·{' '}
                    {ALLIANCE_HQ_BUILD_COST.wood} {ALLIANCE_RESOURCE_LABELS.wood.slice(0, 2)} ·{' '}
                    {ALLIANCE_HQ_BUILD_COST.stone} {ALLIANCE_RESOURCE_LABELS.stone.slice(0, 2)} ·{' '}
                    {ALLIANCE_HQ_BUILD_COST.fur} {ALLIANCE_RESOURCE_LABELS.fur.slice(0, 2)}
                  </span>
                </li>
              </ul>
              <button
                type="button"
                className="ali-btn-primary"
                disabled={!canStartHqBuild}
                onClick={() => onStartPlacementAndClose('hq')}
              >
                {!canBuildStructures
                  ? t('ali.ov.onlyR4R5')
                  : !territoryStats.hqUnlocked
                  ? t('ali.ov.unlockInTreeFirst')
                  : !hqMembersOk
                  ? t('ali.ov.needMoreMembers', {
                      count: (myAlliance.hqMinMembers ?? ALLIANCE_HQ_MIN_MEMBERS) - myAlliance.memberCount,
                    })
                  : !hqCostOk
                  ? t('ali.ov.fillWarehouse')
                  : t('ali.ov.placeHqOnMap')}
              </button>
            </div>
          )}
        </div>

        {/* Zweites Hauptquartier (nur im toten Land) */}
        <div className="ali-section alidash-struct-card">
          <div className="ali-section-head">
            <h3 className="ali-section-title">{tm('Zweites Hauptquartier')}</h3>
            <span className="ali-inline-meta mono">
              {myAlliance.hq2 ? `[${myAlliance.hq2.tileX}, ${myAlliance.hq2.tileY}]` : t('ali.ov.notBuilt')}
            </span>
          </div>
          <div className="alidash-struct-body">
            <p className="alidash-struct-desc">
              {tm('Steht nur im toten Land (2. Gebiet, mit „Totes Land“ Stufe 2 auch im Kampfbereich). Von hier wachsen eure Totempfähle weiter. Braucht mehr Mitglieder und kostet das Dreifache.')}
            </p>
            {myAlliance.hq2 ? (
              <div className="ali-btn-group">
                <button
                  type="button"
                  className="ali-btn-subtle ali-btn-compact"
                  onClick={() => {
                    if (!myAlliance.hq2) return;
                    onJumpToTileAndClose(myAlliance.hq2.tileX, myAlliance.hq2.tileY);
                  }}
                >
                  {t('ali.ov.showOnMap')}
                </button>
              </div>
            ) : (
              <>
                <ul className="alidash-req-list">
                  <li className={myAlliance.hq ? 'is-met' : 'is-missing'}>
                    <span>{myAlliance.hq ? '✓' : '✕'} {t('ali.ov.reqHqBuilt')}</span>
                  </li>
                  <li className={hq2SkillOk ? 'is-met' : 'is-missing'}>
                    <span>{hq2SkillOk ? '✓' : '✕'} {tm('Forschung „Totes Land“ (Stufe 1)')}</span>
                    {!hq2SkillOk && (
                      <button type="button" className="ali-link-btn" onClick={() => onOpenSkillInTree('territory_deadland')}>
                        {t('ali.ov.skillTreeLink')}
                      </button>
                    )}
                  </li>
                  <li className={hq2MembersOk ? 'is-met' : 'is-missing'}>
                    <span>{hq2MembersOk ? '✓' : '✕'} {t('ali.ov.reqMinMembers', { min: hq2Min })}</span>
                    <span className="mono">{myAlliance.memberCount}/{hq2Min}</span>
                  </li>
                  <li className={hq2CostOk ? 'is-met' : 'is-missing'}>
                    <span>{hq2CostOk ? '✓' : '✕'} {t('ali.ov.reqBuildCost')}</span>
                    <span className="mono">
                      {ALLIANCE_HQ2_BUILD_COST.meat} {ALLIANCE_RESOURCE_LABELS.meat.slice(0, 2)} ·{' '}
                      {ALLIANCE_HQ2_BUILD_COST.wood} {ALLIANCE_RESOURCE_LABELS.wood.slice(0, 2)} ·{' '}
                      {ALLIANCE_HQ2_BUILD_COST.stone} {ALLIANCE_RESOURCE_LABELS.stone.slice(0, 2)} ·{' '}
                      {ALLIANCE_HQ2_BUILD_COST.fur} {ALLIANCE_RESOURCE_LABELS.fur.slice(0, 2)}
                    </span>
                  </li>
                </ul>
                <button
                  type="button"
                  className="ali-btn-primary"
                  disabled={!canStartHq2Build}
                  onClick={() => onStartPlacementAndClose('hq2')}
                >
                  {tm('Zweites Hauptquartier auf der Karte platzieren')}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Allianz-Totempfähle (25×25) */}
        <div className="ali-section alidash-struct-card">
          <div className="ali-section-head">
            <h3 className="ali-section-title">
              {t('ali.ov.totemsTitle', { size: ALLIANCE_TERRITORY_FIELD_SIZE })}
            </h3>
            <span className="ali-inline-meta mono">
              {t('ali.ov.totemsBuilt', {
                count: totemCount,
                max: territoryStats.maxTotems,
              })}
            </span>
          </div>

          <div className="alidash-struct-body">
            <p className="alidash-struct-desc">{t('ali.ov.totemsDesc')}</p>
            <ul className="alidash-req-list">
              <li className={myAlliance.hq ? 'is-met' : 'is-missing'}>
                <span>
                  {myAlliance.hq ? '✓' : '✕'} {t('ali.ov.reqHqBuilt')}
                </span>
              </li>
              <li className={territoryStats.totemUnlocked ? 'is-met' : 'is-missing'}>
                <span>
                  {territoryStats.totemUnlocked ? '✓' : '✕'}{' '}
                  {t('ali.ov.reqTotemSkill', { max: territoryStats.maxTotems })}
                </span>
                {!territoryStats.totemUnlocked && (
                  <button
                    type="button"
                    className="ali-link-btn"
                    onClick={() => onOpenSkillInTree('territory_totems')}
                  >
                    {t('ali.ov.skillTreeLink')}
                  </button>
                )}
              </li>
              <li className={totemCostOk ? 'is-met' : 'is-missing'}>
                <span>
                  {totemCostOk ? '✓' : '✕'} {t('ali.ov.reqBuildCost')}
                </span>
                <span className="mono">
                  {ALLIANCE_TOTEM_BUILD_COST.meat} {ALLIANCE_RESOURCE_LABELS.meat.slice(0, 2)} ·{' '}
                  {ALLIANCE_TOTEM_BUILD_COST.wood} {ALLIANCE_RESOURCE_LABELS.wood.slice(0, 2)} ·{' '}
                  {ALLIANCE_TOTEM_BUILD_COST.stone} {ALLIANCE_RESOURCE_LABELS.stone.slice(0, 2)} ·{' '}
                  {ALLIANCE_TOTEM_BUILD_COST.fur} {ALLIANCE_RESOURCE_LABELS.fur.slice(0, 2)}
                </span>
              </li>
            </ul>

            <button
              type="button"
              className="ali-btn-primary"
              disabled={!canStartTotemBuild}
              onClick={() => onStartPlacementAndClose('totem')}
            >
              {!canBuildStructures
                ? t('ali.ov.onlyR4R5')
                : !myAlliance.hq
                ? t('ali.ov.buildHqFirst')
                : !territoryStats.totemUnlocked
                ? t('ali.ov.unlockInTreeFirst')
                : totemCount >= territoryStats.maxTotems
                ? t('ali.ov.totemLimitReached')
                : !totemCostOk
                ? t('ali.ov.fillWarehouse')
                : t('ali.ov.placeTotemOnMap')}
            </button>

            {myAlliance.totems.length > 0 && (
              <div className="alidash-totem-list">
                {myAlliance.totems.map((totem, idx) => {
                  const covered = allianceNodes.filter((n) =>
                    isTileInside15x15Field(n.tileX, n.tileY, totem.tileX, totem.tileY)
                  ).length;
                  const armed = confirmDismantleTotemId === totem.totemId;
                  return (
                    <div key={totem.totemId} className="alidash-totem-row">
                      <div className="alidash-totem-info">
                        <strong>{t('ali.ov.totemNum', { num: idx + 1 })}</strong>
                        <span className="mono">
                          [{totem.tileX}, {totem.tileY}] ·{' '}
                          {t('ali.ov.nodesCovered', { count: covered })}
                        </span>
                        {totem.inactive && <span className="mono" style={{ color: '#f87171' }}>{t('ali.ov.totemInactive')}</span>}
                      </div>
                      <div className="ali-btn-group">
                        <button
                          type="button"
                          className="ali-btn-subtle ali-btn-compact"
                          onClick={() => onJumpToTileAndClose(totem.tileX, totem.tileY)}
                        >
                          {t('ali.ov.mapBtn')}
                        </button>
                        {canBuildStructures && (
                          <button
                            type="button"
                            className={`ali-btn-danger-sm${armed ? ' armed' : ''}`}
                            disabled={busyKey === `dismantle-totem:${totem.totemId}`}
                            onClick={() => void onDismantleTotem(totem.totemId)}
                          >
                            {armed ? t('ali.ov.confirmShort') : t('ali.ov.dismantleBtn')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dodonest (Allianz-Gebäude für die Dodo-Jagd) */}
      {(() => {
        const nest = myAlliance.nest;
        const buildOk = hasWarehouseResources(warehouse, DODO_NEST_BUILD_COST);
        const upCost = nest ? dodoNestUpgradeCost(nest.level) : null;
        const upOk = upCost ? hasWarehouseResources(warehouse, upCost) : false;
        const hasHq = Boolean(myAlliance.hq || myAlliance.hq2);
        const costText = (c: Record<ResourceKey, number>) =>
          RESOURCE_KEYS.map((k) => `${c[k]} ${ALLIANCE_RESOURCE_LABELS[k].slice(0, 2)}`).join(' · ');
        const building = myAlliance.construction?.kind === 'nest';
        return (
          <div className="ali-section alidash-struct-card">
            <div className="ali-section-head">
              <h3 className="ali-section-title">{tm('Dodonest')}</h3>
              <span className="ali-inline-meta mono">
                {nest ? `${tm('Stufe')} ${nest.level}/${DODO_NEST_MAX_LEVEL}` : building ? tm('Im Bau') : tm('Nicht gebaut')}
              </span>
            </div>
            <div className="alidash-struct-body">
              <p className="alidash-struct-desc">{tm('Das Dodonest ist die Heimat der Dodo-Jagd. Es muss im Allianzgebiet stehen (bei Hauptstützpunkt oder Totems).')}</p>
              {nest ? (
                <>
                  <p className="mono">[{nest.tileX}, {nest.tileY}]</p>
                  <div className="ali-btn-group">
                    <button type="button" className="ali-btn-subtle ali-btn-compact" onClick={() => onJumpToTileAndClose(nest.tileX, nest.tileY)}>
                      {t('ali.ov.mapBtn')}
                    </button>
                    {upCost && (
                      <button
                        type="button"
                        className="ali-btn-primary"
                        disabled={!canBuildStructures || !upOk || busyKey === 'upgrade-nest'}
                        onClick={() => void onUpgradeNest()}
                      >
                        {!canBuildStructures ? t('ali.ov.onlyR4R5') : !upOk ? t('ali.ov.fillWarehouse') : tm('Ausbauen')}
                      </button>
                    )}
                  </div>
                  {upCost ? <p className="mono">{tm('Ausbau')}: {costText(upCost)}</p> : <p className="mono">{tm('Höchste Stufe erreicht')}</p>}
                </>
              ) : (
                <>
                  <ul className="alidash-req-list">
                    <li className={hasHq ? 'is-met' : 'is-missing'}>
                      <span>{hasHq ? '✓' : '✕'} {t('ali.ov.reqHqBuilt')}</span>
                    </li>
                    <li className={buildOk ? 'is-met' : 'is-missing'}>
                      <span>{buildOk ? '✓' : '✕'} {t('ali.ov.reqBuildCost')}</span>
                      <span className="mono">{costText(DODO_NEST_BUILD_COST)}</span>
                    </li>
                  </ul>
                  <button
                    type="button"
                    className="ali-btn-primary"
                    disabled={!canBuildStructures || !hasHq || !buildOk || Boolean(myAlliance.construction)}
                    onClick={() => onStartPlacementAndClose('nest')}
                  >
                    {!canBuildStructures
                      ? t('ali.ov.onlyR4R5')
                      : !hasHq
                      ? t('ali.ov.buildHqFirst')
                      : myAlliance.construction
                      ? tm('Es wird schon gebaut')
                      : !buildOk
                      ? t('ali.ov.fillWarehouse')
                      : tm('Dodonest auf der Karte platzieren')}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* 3. Allianz-Sammelstellen auf der Weltkarte */}
      <div className="ali-section">
        <div className="ali-section-head">
          <h3 className="ali-section-title">
            {t('ali.ov.nodesTitle', { count: myOwnedAllianceNodes.length })}
          </h3>
          <span className="ali-inline-meta mono">
            {t('ali.ov.storageBonus', { pct: territoryStats.allianceNodeYieldBonusPct })}
          </span>
        </div>

        {myOwnedAllianceNodes.length > 0 ? (
          <div className="alidash-node-list">
            {myOwnedAllianceNodes.map((n) => {
              const effRate =
                Math.round(
                  n.ratePerMin * (1 + territoryStats.allianceNodeYieldBonusPct / 100) * 10
                ) / 10;
              return (
                <div key={n.nodeId} className="alidash-worldnode-row is-owned">
                  <div className="alidash-worldnode-main">
                    <strong>{n.name}</strong>
                    <span className="mono">
                      +{effRate} {ALLIANCE_RESOURCE_LABELS[n.resource]}/m ·{' '}
                      {t('ali.ov.harvested', {
                        amount: Math.floor(n.totalHarvested).toLocaleString(),
                      })}{' '}
                      · [{n.tileX}, {n.tileY}]
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ali-btn-subtle ali-btn-compact"
                    onClick={() => onJumpToTileAndClose(n.tileX, n.tileY)}
                  >
                    {t('ali.ov.mapBtn')}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="ali-empty-state">{t('ali.ov.noNodesEmpty')}</div>
        )}

        {nearbyFreeAllianceNodes.length > 0 && (
          <div className="alidash-nearby-wrap">
            <span className="alidash-donate-label">{t('ali.ov.nearbyFreeNodes')}</span>
            <div className="alidash-node-list">
              {nearbyFreeAllianceNodes.map(({ node: n, dist }) => (
                <div key={n.nodeId} className="alidash-worldnode-row">
                  <div className="alidash-worldnode-main">
                    <strong>{n.name}</strong>
                    <span className="mono">
                      +{n.ratePerMin} {ALLIANCE_RESOURCE_LABELS[n.resource]}/m ·{' '}
                      {t('ali.ov.distance', { dist })} · [{n.tileX}, {n.tileY}]
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ali-btn-subtle ali-btn-compact"
                    onClick={() => onJumpToTileAndClose(n.tileX, n.tileY)}
                  >
                    {t('ali.ov.showBtn')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
