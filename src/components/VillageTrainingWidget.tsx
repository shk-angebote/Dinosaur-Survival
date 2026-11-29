import React, { useEffect, useMemo, useState } from 'react';
import type {
  BarracksSlotSnapshot,
  BatchTrainResult,
  ResourceKey,
  ResourceStock,
  TroopKey,
  TroopTrainingSnapshot,
} from '../game/gameRuntime';

interface VillageTrainingWidgetProps {
  visible: boolean;
  resources: ResourceStock;
  sapphires: number;
  training: TroopTrainingSnapshot | null;
  onTrainMultiple: (orders: Partial<Record<TroopKey, number>>) => BatchTrainResult;
  onUpgradeTroops?: (troopType: TroopKey, fromTier: number, count: number) => BatchTrainResult;
  onAccelerateTraining: (troopType: TroopKey) => boolean;
  onOpenBarracks: (troopType: TroopKey) => void;
}

const TROOP_ORDER: TroopKey[] = ['slinger', 'clubman', 'dinorider'];

const TROOP_TIER_LABELS: Record<number, { roman: string; title: string }> = {
  1: { roman: 'I', title: 'Frischling' },
  2: { roman: 'II', title: 'Späher' },
  3: { roman: 'III', title: 'Stammeskrieger' },
  4: { roman: 'IV', title: 'Knochenbrecher' },
  5: { roman: 'V', title: 'Sturmjäger' },
  6: { roman: 'VI', title: 'Blutwache' },
  7: { roman: 'VII', title: 'Ahnenchampion' },
  8: { roman: 'VIII', title: 'Urzeit-Titan' },
};

const RESOURCE_LABELS: Record<ResourceKey, string> = {
  meat: 'Fleisch',
  wood: 'Holz',
  stone: 'Stein',
  fur: 'Fell',
};

const RESOURCE_KEYS: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];

function fmtNum(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('de-DE');
}

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h}h ${rm}m` : `${h}h`;
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function calcUnitOrderCost(slot: BarracksSlotSnapshot, qty: number): ResourceStock {
  const base = Math.max(1, slot.baseBatch);
  const safeQty = Math.max(1, Math.min(slot.maxBatch, Math.floor(qty)));
  const ratio = safeQty / base;
  const out: ResourceStock = { meat: 0, wood: 0, stone: 0, fur: 0 };
  for (const res of RESOURCE_KEYS) {
    const baseAmt = Number(slot.baseCost[res] || 0);
    if (baseAmt > 0) {
      out[res] = Math.max(1, Math.round(baseAmt * ratio));
    }
  }
  return out;
}

function calcUnitOrderDurationSec(slot: BarracksSlotSnapshot, qty: number): number {
  const base = Math.max(1, slot.baseBatch);
  const safeQty = Math.max(1, Math.min(slot.maxBatch, Math.floor(qty)));
  const ratio = safeQty / base;
  return Math.max(5, Math.round(slot.baseDurationSec * ratio));
}

export const VillageTrainingWidget: React.FC<VillageTrainingWidgetProps> = ({
  visible,
  resources,
  sapphires,
  training,
  onTrainMultiple,
  onUpgradeTroops,
  onAccelerateTraining,
  onOpenBarracks,
}) => {
  const [open, setOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selected, setSelected] = useState<Record<TroopKey, boolean>>({
    slinger: true,
    clubman: true,
    dinorider: true,
  });
  const [quantities, setQuantities] = useState<Record<TroopKey, string>>({
    slinger: '15',
    clubman: '15',
    dinorider: '10',
  });
  const [upgradeFromTiers, setUpgradeFromTiers] = useState<Record<TroopKey, number>>({
    slinger: 1,
    clubman: 1,
    dinorider: 1,
  });
  const [upgradeCounts, setUpgradeCounts] = useState<Record<TroopKey, number>>({
    slinger: 5,
    clubman: 5,
    dinorider: 5,
  });
  const [sharedQtyInput, setSharedQtyInput] = useState<string>('15');
  const [initializedDefaults, setInitializedDefaults] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Close panel when leaving village tab
  useEffect(() => {
    if (!visible && open) {
      setOpen(false);
    }
  }, [visible, open]);

  // Live 1s countdown ticker while open or while jobs are running
  useEffect(() => {
    if (!open && (!training || training.activeCount === 0)) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open, training?.activeCount]);

  // Escape key closes panel
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Sync initial default batch sizes once training snapshot arrives
  useEffect(() => {
    if (!training || initializedDefaults) return;
    setQuantities({
      slinger: String(training.slots.slinger.baseBatch),
      clubman: String(training.slots.clubman.baseBatch),
      dinorider: String(training.slots.dinorider.baseBatch),
    });
    setSharedQtyInput(String(training.slots.slinger.baseBatch));
    setInitializedDefaults(true);
  }, [training, initializedDefaults]);

  const parsedQty = useMemo<Record<TroopKey, number>>(() => {
    const out: Record<TroopKey, number> = { slinger: 1, clubman: 1, dinorider: 1 };
    if (!training) return out;
    for (const tk of TROOP_ORDER) {
      const slot = training.slots[tk];
      const n = Math.floor(Number(quantities[tk]));
      if (Number.isFinite(n) && n >= 1) {
        out[tk] = Math.min(slot.maxBatch, n);
      } else {
        out[tk] = slot.baseBatch;
      }
    }
    return out;
  }, [training, quantities]);

  const readyTroops = useMemo<TroopKey[]>(() => {
    if (!training) return [];
    return TROOP_ORDER.filter((tk) => {
      const s = training.slots[tk];
      return s.buildingLevel > 0 && !s.activeJob;
    });
  }, [training]);

  const activeOrderKeys = useMemo<TroopKey[]>(() => {
    return readyTroops.filter((tk) => selected[tk]);
  }, [readyTroops, selected]);

  const combinedStats = useMemo(() => {
    const totalCost: ResourceStock = { meat: 0, wood: 0, stone: 0, fur: 0 };
    let totalUnits = 0;
    let totalPowerGain = 0;
    let maxDurationSec = 0;

    if (training) {
      for (const tk of activeOrderKeys) {
        const slot = training.slots[tk];
        const qty = parsedQty[tk];
        const cost = calcUnitOrderCost(slot, qty);
        const dur = calcUnitOrderDurationSec(slot, qty);
        for (const res of RESOURCE_KEYS) {
          totalCost[res] += cost[res];
        }
        totalUnits += qty;
        totalPowerGain += qty * slot.powerPerUnit;
        if (dur > maxDurationSec) maxDurationSec = dur;
      }
    }

    const affordable = RESOURCE_KEYS.every((res) => (resources[res] || 0) >= totalCost[res]);
    return { totalCost, totalUnits, totalPowerGain, maxDurationSec, affordable };
  }, [training, activeOrderKeys, parsedQty, resources]);

  if (!visible || !training) return null;

  const builtCount = TROOP_ORDER.filter((tk) => training.slots[tk].buildingLevel > 0).length;
  const maxAllowedGlobal = Math.max(
    ...TROOP_ORDER.map((tk) => training.slots[tk].maxBatch),
    50
  );

  const handleToggleSelect = (tk: TroopKey) => {
    setFeedback(null);
    setSelected((prev) => ({ ...prev, [tk]: !prev[tk] }));
  };

  const handleQtyChange = (tk: TroopKey, raw: string) => {
    setFeedback(null);
    if (raw === '') {
      setQuantities((prev) => ({ ...prev, [tk]: '' }));
      return;
    }
    const digitsOnly = raw.replace(/[^0-9]/g, '');
    if (digitsOnly === '') {
      setQuantities((prev) => ({ ...prev, [tk]: '' }));
      return;
    }
    const maxB = training.slots[tk].maxBatch;
    const clamped = Math.min(maxB, Math.max(1, parseInt(digitsOnly, 10)));
    setQuantities((prev) => ({ ...prev, [tk]: String(clamped) }));
  };

  const handleQtyBlur = (tk: TroopKey) => {
    const slot = training.slots[tk];
    const n = Math.floor(Number(quantities[tk]));
    const next = Number.isFinite(n) && n >= 1 ? Math.min(slot.maxBatch, n) : slot.baseBatch;
    setQuantities((prev) => ({ ...prev, [tk]: String(next) }));
  };

  const handleStepQty = (tk: TroopKey, delta: number) => {
    setFeedback(null);
    const slot = training.slots[tk];
    const next = Math.max(1, Math.min(slot.maxBatch, parsedQty[tk] + delta));
    setQuantities((prev) => ({ ...prev, [tk]: String(next) }));
  };

  const handleApplySharedQty = (rawVal?: string) => {
    setFeedback(null);
    const valStr = rawVal !== undefined ? rawVal : sharedQtyInput;
    const n = Math.floor(Number(valStr));
    if (!Number.isFinite(n) || n < 1) return;
    setQuantities((prev) => {
      const next = { ...prev };
      for (const tk of TROOP_ORDER) {
        next[tk] = String(Math.min(training.slots[tk].maxBatch, Math.max(1, n)));
      }
      return next;
    });
  };

  const handleResetStandard = () => {
    setFeedback(null);
    setQuantities({
      slinger: String(training.slots.slinger.baseBatch),
      clubman: String(training.slots.clubman.baseBatch),
      dinorider: String(training.slots.dinorider.baseBatch),
    });
    setSharedQtyInput(String(training.slots.slinger.baseBatch));
  };

  const handleFillMaxAffordable = () => {
    setFeedback(null);
    const targets = activeOrderKeys.length > 0 ? activeOrderKeys : readyTroops;
    if (targets.length === 0) return;

    // Binary search highest uniform quantity across all selected ready barracks that fits resources
    const cap = Math.max(...targets.map((tk) => training.slots[tk].maxBatch));
    const canFitAll = (q: number): boolean => {
      const sum: ResourceStock = { meat: 0, wood: 0, stone: 0, fur: 0 };
      for (const tk of targets) {
        const slot = training.slots[tk];
        const c = calcUnitOrderCost(slot, Math.min(slot.maxBatch, q));
        for (const r of RESOURCE_KEYS) sum[r] += c[r];
      }
      return RESOURCE_KEYS.every((r) => (resources[r] || 0) >= sum[r]);
    };

    if (!canFitAll(1)) {
      setFeedback({ kind: 'err', text: 'Ressourcen reichen aktuell nicht für eine kombinierte Ausbildung.' });
      return;
    }

    let lo = 1;
    let hi = cap;
    let best = 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (canFitAll(mid)) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    setSharedQtyInput(String(best));
    setQuantities((prev) => {
      const next = { ...prev };
      for (const tk of targets) {
        next[tk] = String(Math.min(training.slots[tk].maxBatch, best));
      }
      return next;
    });
  };

  const handleStartBatch = () => {
    const orders: Partial<Record<TroopKey, number>> = {};
    for (const tk of activeOrderKeys) {
      orders[tk] = parsedQty[tk];
    }
    const res = onTrainMultiple(orders);
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleStartSingle = (tk: TroopKey) => {
    const res = onTrainMultiple({ [tk]: parsedQty[tk] });
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
  };

  const triggerStatusText =
    builtCount === 0
      ? 'Kasernen'
      : training.activeCount > 0
      ? `${training.activeCount}/3 aktiv`
      : `${readyTroops.length} bereit`;

  const ctaDisabled = activeOrderKeys.length === 0 || !combinedStats.affordable;
  const ctaLabel =
    builtCount === 0
      ? 'Erst Kaserne errichten'
      : readyTroops.length === 0
      ? 'Alle 3 Kasernen in Ausbildung'
      : activeOrderKeys.length === 0
      ? 'Mindestens 1 Truppentyp wählen'
      : !combinedStats.affordable
      ? 'Ressourcen fehlen'
      : activeOrderKeys.length === 3
      ? `Alle 3 Typen gleichzeitig ausbilden (${fmtNum(combinedStats.totalUnits)})`
      : activeOrderKeys.length === 2
      ? `2 Typen gleichzeitig ausbilden (${fmtNum(combinedStats.totalUnits)})`
      : `${training.slots[activeOrderKeys[0]].name} ausbilden (${fmtNum(combinedStats.totalUnits)})`;

  return (
    <>
      <button
        type="button"
        className={`vtr-trigger ${open ? 'is-open' : ''} ${training.activeCount > 0 ? 'is-active' : ''}`}
        onClick={() => {
          setFeedback(null);
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-controls="village-training-panel"
        title="Truppen-Ausbildung (Alle 3 Truppentypen gleichzeitig)"
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M14.5 17.5 3 6V3h3l11.5 11.5" />
          <path d="M13 19 19 13" />
          <path d="M16 16 20 20" />
          <path d="M19 21 21 19" />
          <path d="M14.5 6.5 18 3h3v3l-3.5 3.5" />
          <path d="M5 14 9 18" />
          <path d="M7 17 4 20" />
          <path d="M3 19 5 21" />
        </svg>
        <span className="vtr-trigger-label">Ausbildung</span>
        <span className="vtr-trigger-sep" aria-hidden="true">·</span>
        <span className="vtr-trigger-meta mono">{triggerStatusText}</span>
      </button>

      {open && (
        <div
          className="vtr-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <section
        id="village-training-panel"
        className={`vtr-panel ${open ? 'open' : ''}`}
        role="dialog"
        aria-label="Simultan-Ausbildung aller Truppentypen"
        aria-hidden={!open}
      >
        <header className="vtr-header">
          <div className="vtr-title-block">
            <h2 className="vtr-title">Truppen-Ausbildung</h2>
            <p className="vtr-subtitle mono">
              <span>{training.activeCount} / 3 Kasernen aktiv</span>
              <span aria-hidden="true">·</span>
              <span>Truppenkraft {fmtNum(training.totalPower)}</span>
            </p>
          </div>
          <button
            type="button"
            className="vtr-close-btn"
            onClick={() => setOpen(false)}
            aria-label="Ausbildungsmenü schließen"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div className="vtr-body">
          {/* Gemeinsame Stückzahl-Steuerung für alle 3 Truppentypen */}
          <div className="vtr-global-bar">
            <label htmlFor="vtr-global-qty" className="vtr-global-label">
              Stückzahl für alle
            </label>
            <div className="vtr-global-controls">
              <input
                id="vtr-global-qty"
                type="number"
                className="vtr-num-input mono"
                min={1}
                max={maxAllowedGlobal}
                step={1}
                inputMode="numeric"
                value={sharedQtyInput}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '');
                  setSharedQtyInput(val);
                  if (val !== '') handleApplySharedQty(val);
                }}
                onBlur={() => {
                  const n = Math.floor(Number(sharedQtyInput));
                  const safe = Number.isFinite(n) && n >= 1 ? Math.min(maxAllowedGlobal, n) : 15;
                  setSharedQtyInput(String(safe));
                  handleApplySharedQty(String(safe));
                }}
                disabled={readyTroops.length === 0}
                aria-label="Gemeinsame Stückzahl für alle Truppentypen"
              />
              <button
                type="button"
                className="vtr-quick-btn"
                onClick={handleResetStandard}
                disabled={readyTroops.length === 0}
              >
                Standard
              </button>
              <button
                type="button"
                className="vtr-quick-btn"
                onClick={handleFillMaxAffordable}
                disabled={readyTroops.length === 0}
              >
                Leistbar
              </button>
            </div>
          </div>

          {/* Alle 3 Truppentypen (Slinger, Clubman, Dinorider) */}
          <div className="vtr-troop-list">
            {TROOP_ORDER.map((tk) => {
              const slot = training.slots[tk];
              const isBuilt = slot.buildingLevel > 0;
              const isRunning = Boolean(slot.activeJob);
              const isReady = isBuilt && !isRunning;
              const isChecked = isReady && selected[tk];
              const qty = parsedQty[tk];
              const unitCost = calcUnitOrderCost(slot, qty);
              const unitDur = calcUnitOrderDurationSec(slot, qty);
              const unitAffordable = RESOURCE_KEYS.every((r) => (resources[r] || 0) >= unitCost[r]);

              let activeRem = 0;
              let activePct = 0;
              if (slot.activeJob) {
                const totalSec = Math.max(1, (slot.activeJob.endsAt - slot.activeJob.startedAt) / 1000);
                activeRem = Math.max(0, (slot.activeJob.endsAt - nowMs) / 1000);
                activePct = Math.min(100, Math.max(0, ((totalSec - activeRem) / totalSec) * 100));
              }

              const maxTier = Math.max(1, Math.min(8, Number(slot.maxTier || 1)));
              const maxTierInfo = TROOP_TIER_LABELS[maxTier] || TROOP_TIER_LABELS[1];
              const tierCounts = slot.tierCounts || { 1: slot.ownedCount };
              const lowerTiersWithUnits: number[] = [];
              for (let t = 1; t < maxTier; t++) {
                if ((Number(tierCounts[t]) || 0) > 0) {
                  lowerTiersWithUnits.push(t);
                }
              }
              const activeFromTier = lowerTiersWithUnits.includes(upgradeFromTiers[tk])
                ? upgradeFromTiers[tk]
                : (lowerTiersWithUnits[0] || 1);
              const availInFromTier = Math.max(0, Number(tierCounts[activeFromTier]) || 0);
              const batchCap = Math.max(5, Number(slot.upgradeBatchLimit) || Math.floor(slot.maxBatch * 0.45) || 12);
              const notAllCap = availInFromTier > 1 ? Math.min(availInFromTier - 1, batchCap) : Math.min(availInFromTier, batchCap);
              const maxUpgSlider = Math.max(1, notAllCap);
              const curUpgCount = Math.max(1, Math.min(maxUpgSlider, Number(upgradeCounts[tk]) || Math.min(5, maxUpgSlider)));

              const isJobUpgrade = slot.activeJob?.mode === 'upgrade';

              return (
                <div
                  key={tk}
                  className={`vtr-troop-row ${isRunning ? 'is-running' : ''} ${!isBuilt ? 'is-locked' : ''} ${
                    isChecked ? 'is-selected' : ''
                  }`}
                >
                  <div className="vtr-row-top">
                    <div className="vtr-row-left">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        aria-label={`${slot.name} für gleichzeitige Ausbildung auswählen`}
                        className={`vtr-check-btn ${isChecked ? 'checked' : ''}`}
                        onClick={() => handleToggleSelect(tk)}
                        disabled={!isReady}
                      >
                        {isChecked && (
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        )}
                      </button>
                      <div className="vtr-row-identity">
                        <div className="vtr-row-name">
                          <span>{slot.name}</span>
                          {isBuilt && (
                            <span className="vtr-max-tier-badge mono" title={`Aktuelle Ausbildungs-Stärke durch Lager St. ${slot.buildingLevel}`}>
                              Kat. {maxTierInfo.roman} (St. {maxTier}) · {maxTierInfo.title}
                            </span>
                          )}
                        </div>
                        <div className="vtr-row-meta mono">
                          <span>{slot.role}</span>
                          <span aria-hidden="true">·</span>
                          <span>Bestand {fmtNum(slot.ownedCount)}</span>
                          {isBuilt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Lager St. {slot.buildingLevel}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {!isBuilt ? (
                      <button
                        type="button"
                        className="vtr-inline-action"
                        onClick={() => {
                          setOpen(false);
                          onOpenBarracks(tk);
                        }}
                      >
                        Bauen
                      </button>
                    ) : isReady ? (
                      <div className="vtr-qty-stepper">
                        <button
                          type="button"
                          className="vtr-step-btn"
                          onClick={() => handleStepQty(tk, -5)}
                          disabled={qty <= 1}
                          aria-label={`${slot.name} Stückzahl verringern`}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          className="vtr-num-input vtr-num-input--row mono"
                          min={1}
                          max={slot.maxBatch}
                          step={1}
                          inputMode="numeric"
                          value={quantities[tk]}
                          onChange={(e) => handleQtyChange(tk, e.target.value)}
                          onBlur={() => handleQtyBlur(tk)}
                          aria-label={`Stückzahl ${slot.name}`}
                        />
                        <button
                          type="button"
                          className="vtr-step-btn"
                          onClick={() => handleStepQty(tk, 5)}
                          disabled={qty >= slot.maxBatch}
                          aria-label={`${slot.name} Stückzahl erhöhen`}
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span className="vtr-running-clock mono">{fmtClock(activeRem)}</span>
                    )}
                  </div>

                  {/* 8 Stärke-Kategorien Übersicht (St. 1 bis St. 8) */}
                  {isBuilt && (
                    <div className="vtr-tier-strip" aria-label={`8 Stärke-Kategorien für ${slot.name}`}>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((t) => {
                        const cnt = Math.max(0, Number(tierCounts[t]) || 0);
                        const unlocked = t <= maxTier;
                        const isMax = t === maxTier;
                        const isLowerOwned = t < maxTier && cnt > 0;
                        return (
                          <div
                            key={t}
                            className={`vtr-tier-chip ${isMax ? 'is-max' : ''} ${!unlocked ? 'is-locked' : ''} ${
                              isLowerOwned ? 'is-upgradable' : ''
                            }`}
                            title={`Stufe ${t} (Kat. ${TROOP_TIER_LABELS[t]?.roman} · ${TROOP_TIER_LABELS[t]?.title}): ${fmtNum(cnt)} Soldaten`}
                          >
                            <span className="vtr-tier-chip-lvl">St.{t}</span>
                            <span className="vtr-tier-chip-cnt mono">{unlocked ? fmtNum(cnt) : '🔒'}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {!isBuilt && (
                    <div className="vtr-row-foot vtr-row-foot--muted">
                      Kaserne noch nicht errichtet · tippe auf „Bauen“ zum Ausbauen
                    </div>
                  )}

                  {isRunning && slot.activeJob && (() => {
                    const sapCost = Math.max(1, Math.ceil(Math.max(0, activeRem) / 30));
                    const canPaySap = sapphires >= sapCost;
                    return (
                      <div className="vtr-row-progress">
                        <div className="vtr-row-foot">
                          <span>
                            {isJobUpgrade
                              ? `${fmtNum(slot.activeJob.count)}× Aufwertung (St. ${slot.activeJob.fromTier || 1} → St. ${slot.activeJob.toTier || maxTier})`
                              : `${fmtNum(slot.activeJob.count)}× in Ausbildung (St. ${slot.activeJob.toTier || maxTier})`}
                          </span>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span className="mono">{Math.round(activePct)}%</span>
                            <button
                              type="button"
                              className="sapphire-inline-btn"
                              disabled={!canPaySap}
                              onClick={() => {
                                const ok = onAccelerateTraining(tk);
                                setFeedback({
                                  kind: ok ? 'ok' : 'err',
                                  text: ok
                                    ? `${slot.name} mit ${sapCost} Saphiren sofort fertiggestellt!`
                                    : `Nicht genügend Saphire (${sapphires}/${sapCost}).`,
                                });
                              }}
                              title={`Mit ${sapCost} Saphiren sofort abschließen`}
                            >
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <polygon points="6 3 18 3 22 9 12 22 2 9 6 3" />
                              </svg>
                              <span className="mono">{sapCost}</span>
                              <span>Sofort</span>
                            </button>
                          </div>
                        </div>
                        <div className="vtr-prog-track">
                          <div className="vtr-prog-fill" style={{ width: `${activePct.toFixed(1)}%` }} />
                        </div>
                      </div>
                    );
                  })()}

                  {isReady && (
                    <div className="vtr-row-foot">
                      <span className="vtr-cost-inline mono">
                        {RESOURCE_KEYS.filter((r) => unitCost[r] > 0)
                          .map((r) => `${fmtNum(unitCost[r])} ${RESOURCE_LABELS[r]}`)
                          .join(' · ')}{' '}
                        · {fmtDuration(unitDur)}
                      </span>
                      <button
                        type="button"
                        className="vtr-single-btn"
                        onClick={() => handleStartSingle(tk)}
                        disabled={!unitAffordable}
                      >
                        Einzeln (St.{maxTier})
                      </button>
                    </div>
                  )}

                  {/* Soldaten aufwerten (St. X -> Max. St. Y) mit Regler */}
                  {isReady && maxTier >= 2 && lowerTiersWithUnits.length > 0 && onUpgradeTroops && (
                    <div className="vtr-upgrade-box">
                      <div className="vtr-upgrade-head">
                        <span className="vtr-upgrade-title">
                          ⬆️ Soldaten aufwerten (St. {activeFromTier} → Max. St. {maxTier})
                        </span>
                        <span className="vtr-upgrade-limit mono">
                          Bestand St.{activeFromTier}: {fmtNum(availInFromTier)} · Schub-Limit: max. {fmtNum(maxUpgSlider)}
                        </span>
                      </div>

                      {lowerTiersWithUnits.length > 1 && (
                        <div className="vtr-upgrade-tier-picks">
                          {lowerTiersWithUnits.map((t) => (
                            <button
                              key={t}
                              type="button"
                              className={`vtr-upgrade-tier-btn ${t === activeFromTier ? 'active' : ''}`}
                              onClick={() => {
                                setFeedback(null);
                                setUpgradeFromTiers((prev) => ({ ...prev, [tk]: t }));
                              }}
                            >
                              St. {t} ({fmtNum(Number(tierCounts[t]) || 0)})
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="vtr-upgrade-slider-row">
                        <input
                          type="range"
                          className="vtr-upgrade-range"
                          min={1}
                          max={maxUpgSlider}
                          step={1}
                          value={curUpgCount}
                          onChange={(e) => {
                            setFeedback(null);
                            const v = Math.max(1, Math.min(maxUpgSlider, Number(e.target.value) || 1));
                            setUpgradeCounts((prev) => ({ ...prev, [tk]: v }));
                          }}
                          aria-label={`${slot.name} St. ${activeFromTier} auf St. ${maxTier} Anzahl-Regler`}
                        />
                        <span className="vtr-upgrade-qty-pill mono">
                          {fmtNum(curUpgCount)} / {fmtNum(maxUpgSlider)}
                        </span>
                        <button
                          type="button"
                          className="vtr-upgrade-cta"
                          onClick={() => {
                            const res = onUpgradeTroops(tk, activeFromTier, curUpgCount);
                            setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
                          }}
                        >
                          Auf St.{maxTier} aufwerten
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Kombinierte Gesamtkosten */}
          {activeOrderKeys.length > 0 && (
            <div className="vtr-summary">
              <div className="vtr-summary-head">
                <span className="vtr-summary-title">
                  Gesamtkosten ({activeOrderKeys.length} {activeOrderKeys.length === 1 ? 'Kaserne' : 'Kasernen'})
                </span>
                <span className="vtr-summary-power mono">
                  +{fmtNum(combinedStats.totalPowerGain)} Kraft · max. {fmtDuration(combinedStats.maxDurationSec)}
                </span>
              </div>
              <div className="vtr-cost-grid">
                {RESOURCE_KEYS.filter((r) => combinedStats.totalCost[r] > 0).map((res) => {
                  const need = combinedStats.totalCost[res];
                  const have = Math.floor(resources[res] || 0);
                  const ok = have >= need;
                  return (
                    <div key={res} className={`vtr-cost-cell ${ok ? 'is-ok' : 'is-short'}`}>
                      <span className="vtr-cost-name">{RESOURCE_LABELS[res]}</span>
                      <span className="vtr-cost-val mono">
                        {fmtNum(have)} / {fmtNum(need)} {ok ? '✓' : `(−${fmtNum(need - have)})`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {feedback && (
            <div className={`vtr-feedback ${feedback.kind === 'ok' ? 'is-ok' : 'is-err'}`} role="status">
              {feedback.text}
            </div>
          )}
        </div>

        <footer className="vtr-footer">
          <button
            type="button"
            className="vtr-primary-btn"
            onClick={handleStartBatch}
            disabled={ctaDisabled}
          >
            {ctaLabel}
          </button>
        </footer>
      </section>
    </>
  );
};
