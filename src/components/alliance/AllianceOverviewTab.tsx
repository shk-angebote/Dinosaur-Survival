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
  ALLIANCE_RESOURCE_LABELS,
  ALLIANCE_TERRITORY_FIELD_SIZE,
  ALLIANCE_TOTEM_BUILD_COST,
  ALLIANCE_WAREHOUSE_DONATE_PRESETS,
  isTileInside15x15Field,
  type AllianceTerritoryStats,
} from '../../shared/allianceConfig';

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
  onStartPlacementAndClose: (kind: 'hq' | 'totem') => void;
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
  onDismantleTotem,
}) => {
  return (
    <div className="ali-stack">
      {/* 1. Gemeinsames Allianz-Lager */}
      <div className="ali-section">
        <div className="ali-section-head">
          <h3 className="ali-section-title">Gemeinsames Allianz-Lager</h3>
          <span className="ali-inline-meta mono">
            Kapazität {territoryStats.warehouseCapacity.toLocaleString('de-DE')} / Rohstoff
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
                  {rate > 0 && <span className="alidash-wh-rate mono">+{rate}/Min</span>}
                </div>
                <strong className="alidash-wh-val mono">{qty.toLocaleString('de-DE')}</strong>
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
            <span className="alidash-donate-label">
              Rohstoffe aus deinem Dorf ins Allianz-Lager spenden
            </span>
            <span className="alidash-wh-hint">
              Finanziert teure Allianz-Skills, HQ &amp; 15×15 Totempfähle
            </span>
          </div>
          <div className="alidash-wh-res-tabs" role="group" aria-label="Rohstoff wählen">
            {RESOURCE_KEYS.map((rk) => {
              const have = Math.floor(Number(resources[rk] || 0));
              return (
                <button
                  key={rk}
                  type="button"
                  className={`ali-sort-btn${donateResource === rk ? ' active' : ''}`}
                  onClick={() => onDonateResourceChange(rk)}
                >
                  {ALLIANCE_RESOURCE_LABELS[rk]} ({have.toLocaleString('de-DE')})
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
                aria-label="Spendenmenge"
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
                Spenden
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* 2. Allianz-Hauptstützpunkt (HQ) & 15×15 Totempfähle */}
      <div className="alidash-struct-grid">
        {/* Hauptstützpunkt */}
        <div className="ali-section alidash-struct-card">
          <div className="ali-section-head">
            <h3 className="ali-section-title">Allianz-Hauptstützpunkt (HQ)</h3>
            <span className="ali-inline-meta mono">
              {myAlliance.hq
                ? `[${myAlliance.hq.tileX}, ${myAlliance.hq.tileY}]`
                : 'Nicht errichtet'}
            </span>
          </div>

          {myAlliance.hq ? (
            <div className="alidash-struct-body">
              <p className="alidash-struct-desc">
                Errichtet von <strong>{myAlliance.hq.builtByTribeName}</strong>. Erzeugt den{' '}
                <strong>
                  {ALLIANCE_TERRITORY_FIELD_SIZE}×{ALLIANCE_TERRITORY_FIELD_SIZE}
                </strong>{' '}
                Gebietskern, von dem aus ihr eure Allianz-Totempfähle errichtet.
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
                  Auf Karte zeigen
                </button>
                {myRank === 5 && (
                  <button
                    type="button"
                    className={`ali-btn-danger-sm${confirmDismantleHq ? ' armed' : ''}`}
                    disabled={busyKey === 'dismantle-hq'}
                    onClick={() => void onDismantleHq()}
                  >
                    {confirmDismantleHq
                      ? 'Abbau bestätigen (50 % zurück)'
                      : 'HQ abbauen'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="alidash-struct-body">
              <ul className="alidash-req-list">
                <li className={territoryStats.hqUnlocked ? 'is-met' : 'is-missing'}>
                  <span>
                    {territoryStats.hqUnlocked ? '✓' : '✕'} Skill „Allianz-Hauptstützpunkt“ St. 1
                  </span>
                  {!territoryStats.hqUnlocked && (
                    <button
                      type="button"
                      className="ali-link-btn"
                      onClick={() => onOpenSkillInTree('territory_hq')}
                    >
                      Skillbaum →
                    </button>
                  )}
                </li>
                <li className={hqMembersOk ? 'is-met' : 'is-missing'}>
                  <span>
                    {hqMembersOk ? '✓' : '✕'} Mindestens {ALLIANCE_HQ_MIN_MEMBERS} Allianz-Mitglieder
                  </span>
                  <span className="mono">
                    {myAlliance.memberCount}/{ALLIANCE_HQ_MIN_MEMBERS}
                  </span>
                </li>
                <li className={hqCostOk ? 'is-met' : 'is-missing'}>
                  <span>{hqCostOk ? '✓' : '✕'} Baukosten (Allianz-Lager)</span>
                  <span className="mono">
                    {ALLIANCE_HQ_BUILD_COST.meat} Fl · {ALLIANCE_HQ_BUILD_COST.wood} Ho ·{' '}
                    {ALLIANCE_HQ_BUILD_COST.stone} St · {ALLIANCE_HQ_BUILD_COST.fur} Fe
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
                  ? 'Nur R5 Anführer & R4 Vize-Anführer'
                  : !territoryStats.hqUnlocked
                  ? 'Zuerst im Skillbaum freischalten'
                  : !hqMembersOk
                  ? `Noch ${ALLIANCE_HQ_MIN_MEMBERS - myAlliance.memberCount} Mitglied(er) benötigt`
                  : !hqCostOk
                  ? 'Allianz-Lager füllen'
                  : 'HQ auf Weltkarte platzieren'}
              </button>
            </div>
          )}
        </div>

        {/* Allianz-Totempfähle (15×15) */}
        <div className="ali-section alidash-struct-card">
          <div className="ali-section-head">
            <h3 className="ali-section-title">
              Allianz-Totempfähle ({ALLIANCE_TERRITORY_FIELD_SIZE}×{ALLIANCE_TERRITORY_FIELD_SIZE})
            </h3>
            <span className="ali-inline-meta mono">
              {totemCount} / {territoryStats.maxTotems} gebaut
            </span>
          </div>

          <div className="alidash-struct-body">
            <p className="alidash-struct-desc">
              Jeder Totempfahl schließt an euer HQ oder einen bestehenden Totempfahl an und erzeugt
              ein <strong>15×15 Allianz-Gebietsfeld</strong>. Erreichte Allianz-Sammelstellen
              sammeln automatisch fürs Allianz-Lager.
            </p>
            <ul className="alidash-req-list">
              <li className={myAlliance.hq ? 'is-met' : 'is-missing'}>
                <span>{myAlliance.hq ? '✓' : '✕'} Hauptstützpunkt errichtet</span>
              </li>
              <li className={territoryStats.totemUnlocked ? 'is-met' : 'is-missing'}>
                <span>
                  {territoryStats.totemUnlocked ? '✓' : '✕'} Skill „Allianz-Totempfähle“ (max.{' '}
                  {territoryStats.maxTotems})
                </span>
                {!territoryStats.totemUnlocked && (
                  <button
                    type="button"
                    className="ali-link-btn"
                    onClick={() => onOpenSkillInTree('territory_totems')}
                  >
                    Skillbaum →
                  </button>
                )}
              </li>
              <li className={totemCostOk ? 'is-met' : 'is-missing'}>
                <span>{totemCostOk ? '✓' : '✕'} Baukosten (Allianz-Lager)</span>
                <span className="mono">
                  {ALLIANCE_TOTEM_BUILD_COST.meat} Fl · {ALLIANCE_TOTEM_BUILD_COST.wood} Ho ·{' '}
                  {ALLIANCE_TOTEM_BUILD_COST.stone} St · {ALLIANCE_TOTEM_BUILD_COST.fur} Fe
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
                ? 'Nur R5 Anführer & R4 Vize-Anführer'
                : !myAlliance.hq
                ? 'Zuerst Hauptstützpunkt errichten'
                : !territoryStats.totemUnlocked
                ? 'Im Skillbaum freischalten'
                : totemCount >= territoryStats.maxTotems
                ? 'Totempfahl-Limit erreicht (Skill ausbauen)'
                : !totemCostOk
                ? 'Allianz-Lager füllen'
                : '15×15 Totempfahl auf Karte bauen'}
            </button>

            {myAlliance.totems.length > 0 && (
              <div className="alidash-totem-list">
                {myAlliance.totems.map((t, idx) => {
                  const covered = allianceNodes.filter((n) =>
                    isTileInside15x15Field(n.tileX, n.tileY, t.tileX, t.tileY)
                  ).length;
                  const armed = confirmDismantleTotemId === t.totemId;
                  return (
                    <div key={t.totemId} className="alidash-totem-row">
                      <div className="alidash-totem-info">
                        <strong>Totempfahl #{idx + 1}</strong>
                        <span className="mono">
                          [{t.tileX}, {t.tileY}] · {covered} Sammelstelle
                          {covered === 1 ? '' : 'n'}
                        </span>
                      </div>
                      <div className="ali-btn-group">
                        <button
                          type="button"
                          className="ali-btn-subtle ali-btn-compact"
                          onClick={() => onJumpToTileAndClose(t.tileX, t.tileY)}
                        >
                          Karte
                        </button>
                        {canBuildStructures && (
                          <button
                            type="button"
                            className={`ali-btn-danger-sm${armed ? ' armed' : ''}`}
                            disabled={busyKey === `dismantle-totem:${t.totemId}`}
                            onClick={() => void onDismantleTotem(t.totemId)}
                          >
                            {armed ? 'Sicher?' : 'Abbauen'}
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

      {/* 3. Allianz-Sammelstellen auf der Weltkarte */}
      <div className="ali-section">
        <div className="ali-section-head">
          <h3 className="ali-section-title">
            Allianz-Sammelstellen ({myOwnedAllianceNodes.length} aktiv im Totemgebiet)
          </h3>
          <span className="ali-inline-meta mono">
            Lager-Bonus +{territoryStats.allianceNodeYieldBonusPct} %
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
                      +{effRate} {ALLIANCE_RESOURCE_LABELS[n.resource]}/Min ·{' '}
                      {Math.floor(n.totalHarvested).toLocaleString('de-DE')} gesammelt · [{n.tileX},{' '}
                      {n.tileY}]
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ali-btn-subtle ali-btn-compact"
                    onClick={() => onJumpToTileAndClose(n.tileX, n.tileY)}
                  >
                    Karte
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="ali-empty-state">
            Noch keine Allianz-Sammelstelle im 15×15-Totemgebiet. Errichte euren Hauptstützpunkt und
            verbinde Allianz-Totempfähle zu den Sammelstellen unten!
          </div>
        )}

        {nearbyFreeAllianceNodes.length > 0 && (
          <div className="alidash-nearby-wrap">
            <span className="alidash-donate-label">
              Nächste freie Allianz-Sammelstellen auf der Karte
            </span>
            <div className="alidash-node-list">
              {nearbyFreeAllianceNodes.map(({ node: n, dist }) => (
                <div key={n.nodeId} className="alidash-worldnode-row">
                  <div className="alidash-worldnode-main">
                    <strong>{n.name}</strong>
                    <span className="mono">
                      +{n.ratePerMin} {ALLIANCE_RESOURCE_LABELS[n.resource]}/Min · Entfernung {dist}{' '}
                      · [{n.tileX}, {n.tileY}]
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ali-btn-subtle ali-btn-compact"
                    onClick={() => onJumpToTileAndClose(n.tileX, n.tileY)}
                  >
                    Zeigen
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
