import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { RallyTroopSnapshot } from '../game/gameRuntime';
import { previewSquad, projectedRally, squadBonusPct, squadUnitPower } from '../game/rallyView';
import bridge from '../multiplayerBridge';
import { bossMarchMs } from '../shared/bossRules';
import { isCaveId } from '../shared/caveSpots';
import { useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';
import { formatRallyCountdown } from '../shared/rallyEngine';
import { MAX_SQUAD_HEROES } from '../shared/combatPower';
import { marchCapacity } from '../shared/marchSize';
import { withCompanionCapacity } from '../shared/companionRules';
import { isFortress } from '../shared/rallyPower';
import { CompanionRow, useCompanion } from './CompanionRow';
import {
  computeRallyTargetMatchup,
  RALLY_GATHER_PRESETS,
  RALLY_TROOP_KEYS,
  RALLY_TROOP_META,
  sumRallyTroops,
  type RallyDTO,
  type RallyTargetDTO,
  type RallyTroopsDTO,
} from '../shared/rallyEngine';

/** Text einer Ablehnung, er steht dann im Fenster. */
type ConfirmResult = Promise<string | void> | string | void;

export interface RallyTroopModalProps {
  open: boolean;
  /** 'attack' = einzelner Trupp (Dinonest, Dino-Höhle). */
  mode: 'start' | 'join' | 'attack';
  /** Einzelner Trupp: Die eigene Seite sitzt schon drin. */
  reinforce?: boolean;
  target: RallyTargetDTO | null;
  rally?: RallyDTO | null;
  /** Beitritt: Weg vom eigenen Dorf zum Starter und verbleibende Sammelzeit. */
  travelMs?: number;
  gatherLeftMs?: number;
  troopSnapshot: RallyTroopSnapshot;
  busy?: boolean;
  onClose: () => void;
  onConfirmStart?: (payload: {
    target: RallyTargetDTO;
    troops: RallyTroopsDTO;
    heroIds: string[];
    heroNames: string[];
    gatherDurationMs: number;
  }) => ConfirmResult;
  onConfirmAttack?: (payload: { target: RallyTargetDTO; troops: RallyTroopsDTO; heroIds: string[]; heroNames: string[] }) => ConfirmResult;
  onConfirmJoin?: (payload: {
    rally: RallyDTO;
    troops: RallyTroopsDTO;
    heroIds: string[];
    heroNames: string[];
  }) => ConfirmResult;
}

export const RallyTroopModal: React.FC<RallyTroopModalProps> = ({
  open,
  mode,
  reinforce = false,
  target,
  rally,
  travelMs,
  gatherLeftMs = 0,
  troopSnapshot,
  busy: busyOutside = false,
  onClose,
  onConfirmStart,
  onConfirmJoin,
  onConfirmAttack,
}) => {
  const { t, lang } = useI18n();
  const [troops, setTroops] = useState<RallyTroopsDTO>({ slinger: 0, rider: 0, clubber: 0 });
  const [gatherDurationMs, setGatherDurationMs] = useState<number>(RALLY_GATHER_PRESETS[1].durationMs);
  const [localErr, setLocalErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const busy = busyOutside || sending;
  // Der erste gewählte Held ist der Startheld
  const [heroIds, setHeroIds] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    setHeroIds(troopSnapshot.heroes.slice(0, MAX_SQUAD_HEROES).map((h) => h.id));
    setLocalErr(null);
  }, [open]);
  const toggleHero = (id: string) =>
    setHeroIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < MAX_SQUAD_HEROES ? [...prev, id] : prev));
  // Begleiter ziehen gegen Bosse und den Dodo mit, nicht gegen Vulkan, Dinonest und Höhlen
  const companionUse = target && mode !== 'attack' && !isFortress(target) ? 'rally' : null;
  const companion = useCompanion(companionUse);
  const marchLimit = withCompanionCapacity(marchCapacity(heroIds, troopSnapshot.heroState, (id) => troopSnapshot.completedTechs.includes(id)), companion?.bonus);

  const remainingCapacity = useMemo(() => {
    // Eigener Anteil nach Marschgröße; insgesamt so viel, wie die Rallye noch fasst
    const free = mode === 'join' && rally ? rally.maxTroopCapacity - rally.currentTroopCount : troopSnapshot.rallyCapacity;
    return Math.max(0, Math.min(free, marchLimit));
  }, [mode, rally, marchLimit, troopSnapshot.rallyCapacity]);

  // Sinnvolle Vorauswahl (alle freien Truppen bis zur freien Kapazität) beim Öffnen
  useEffect(() => {
    if (!open) return;
    let budget = remainingCapacity;
    const initial: RallyTroopsDTO = { slinger: 0, rider: 0, clubber: 0 };
    for (const tk of RALLY_TROOP_KEYS) {
      const avail = Math.max(0, troopSnapshot.available[tk] || 0);
      const take = Math.min(avail, budget);
      initial[tk] = take;
      budget -= take;
    }
    setTroops(initial);
  }, [open, remainingCapacity, troopSnapshot.available.slinger, troopSnapshot.available.rider, troopSnapshot.available.clubber]);

  const totalSelected = sumRallyTroops(troops);
  const totalAvailable =
    (troopSnapshot.available.slinger || 0) +
    (troopSnapshot.available.rider || 0) +
    (troopSnapshot.available.clubber || 0);

  const matchup = useMemo(() => {
    if (!target) return null;
    return computeRallyTargetMatchup(target, troops, {
      unitPower: squadUnitPower(target, troopSnapshot),
      bonusPct: squadBonusPct(target, troopSnapshot),
    });
  }, [target, troops, troopSnapshot]);

  if (!open || !target || !matchup) return null;

  const setTroopValue = (key: keyof RallyTroopsDTO, rawValue: number) => {
    setLocalErr(null);
    const avail = Math.max(0, troopSnapshot.available[key] || 0);
    const otherSum = RALLY_TROOP_KEYS.reduce(
      (sum, tk) => (tk === key ? sum : sum + (troops[tk] || 0)),
      0
    );
    const capForThis = Math.max(0, remainingCapacity - otherSum);
    const clamped = Math.max(0, Math.min(avail, capForThis, Math.floor(rawValue)));
    setTroops((prev) => ({ ...prev, [key]: clamped }));
  };

  const applyFraction = (fraction: number) => {
    setLocalErr(null);
    let budget = remainingCapacity;
    const next: RallyTroopsDTO = { slinger: 0, rider: 0, clubber: 0 };
    for (const tk of RALLY_TROOP_KEYS) {
      const avail = Math.max(0, troopSnapshot.available[tk] || 0);
      const desired = Math.floor(avail * fraction);
      const take = Math.min(avail, budget, desired);
      next[tk] = take;
      budget -= take;
    }
    setTroops(next);
  };

  const applyCounterPriority = () => {
    setLocalErr(null);
    let budget = remainingCapacity;
    const next: RallyTroopsDTO = { slinger: 0, rider: 0, clubber: 0 };
    const orderedKeys = [...RALLY_TROOP_KEYS].sort(
      (a, b) => matchup.entries[b].totalBonusPct - matchup.entries[a].totalBonusPct
    );
    for (const tk of orderedKeys) {
      const avail = Math.max(0, troopSnapshot.available[tk] || 0);
      const take = Math.min(avail, budget);
      next[tk] = take;
      budget -= take;
    }
    setTroops(next);
  };

  const handleSubmit = async () => {
    if (totalSelected <= 0) {
      setLocalErr('Bitte wähle mindestens 1 Einheit für die Rally aus.');
      return;
    }
    if (totalSelected > remainingCapacity) {
      setLocalErr('Maximale Rally-Kapazität überschritten.');
      return;
    }
    const heroNames = heroIds.map((id) => troopSnapshot.heroes.find((h) => h.id === id)?.name || id);
    setLocalErr(null);
    setSending(true);
    try {
      const problem =
        mode === 'start'
          ? await onConfirmStart?.({ target, troops, heroIds, heroNames, gatherDurationMs })
          : mode === 'attack'
          ? await onConfirmAttack?.({ target, troops, heroIds, heroNames })
          : rally && (await onConfirmJoin?.({ rally, troops, heroIds, heroNames }));
      setLocalErr(problem || null);
    } finally {
      setSending(false);
    }
  };

  const isCave = isCaveId(target.targetId);
  const attackTitle = reinforce ? 'Besatzung verstärken' : isCave ? 'Dino-Höhle angreifen' : 'Dinonest angreifen';
  // Der Server rechnet die Marschzeit einer Rallye genauso: vom eigenen Dorf zum Ziel
  const village = bridge.getWorldData().settlements.find((s) => s.uid === bridge.getSession().uid);
  const marchMs = bossMarchMs(village, target) / troopSnapshot.marchSpeed;

  // Dieselbe Rechnung wie im Kampf, mit Helden und ihren Fähigkeiten
  const own = previewSquad(target, troops, heroIds, troopSnapshot, companion?.bonus);
  const projected = projectedRally(target, mode === 'join' ? rally : null, own);
  const powerRatio = projected.power / Math.max(1, target.power);

  return createPortal(
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'attack' ? tm(attackTitle, lang) : mode === 'start' ? t('rally.startModalTitle', undefined, 'Allianz-Rally starten') : t('rally.joinModalTitle', undefined, 'Allianz-Rally beitreten')}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="ui-window w-full max-w-xl overflow-hidden rounded-2xl border border-amber-500/30 bg-[#18130f] text-stone-100 shadow-2xl">
        {/* Kopfzeile */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-800 bg-stone-950/70 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                {mode === 'attack' ? tm(attackTitle, lang) : mode === 'start' ? t('rally.startModalTitle', undefined, 'Neue Allianz-Rally') : t('rally.joinModalTitle', undefined, 'Allianz-Rally beitreten')}
              </span>
              {!isCave && <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
                {matchup.targetTypeLabel}
              </span>}
            </div>
            <h3 className="mt-0.5 text-lg font-bold text-stone-100">
              {target.targetName}{' '}
              {!isCave && <span className="font-mono text-sm font-semibold text-amber-300">
                {`St. ${target.level}`}
              </span>}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-stone-400">
              <span className="font-mono tabular-nums text-stone-300">
                {tm(`Marschgröße: ${totalSelected.toLocaleString('de-DE')} von ${remainingCapacity.toLocaleString('de-DE')} Soldaten`, lang)}
              </span>
              <span className="font-mono tabular-nums">
                X:{target.x} | Y:{target.y}
              </span>
              <span className="font-mono tabular-nums text-amber-200">
                {`KK: ${target.power.toLocaleString('de-DE')}`}
              </span>
              {mode === 'join' && rally && (
                <span className="font-mono tabular-nums text-sky-300">
                  {t('rally.marchCapacity', { cur: rally.currentTroopCount, max: rally.maxTroopCapacity }, `Freie Plätze: ${remainingCapacity.toLocaleString('de-DE')}`)}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="ui-close shrink-0 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-stone-300 transition hover:border-stone-500 hover:text-white disabled:opacity-40"
          >
            {t('battle.closeBtn', undefined, 'Schließen')}
          </button>
        </div>

        {/* Inhalt */}
        <div className="max-h-[76vh] space-y-4 overflow-y-auto px-5 py-4">
          {/* Sammelzeit-Wahl (nur beim Starten) */}
          {mode === 'start' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Sammelzeit festlegen
                </span>
                <span className="text-[11px] text-stone-500">
                  {t('boss.march')}: {formatRallyCountdown(marchMs)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {RALLY_GATHER_PRESETS.map((preset) => {
                  const selected = gatherDurationMs === preset.durationMs;
                  return (
                    <button
                      key={preset.durationMs}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setGatherDurationMs(preset.durationMs)}
                      className="text-left"
                    >
                      <div
                        className={`h-full rounded-xl border px-3 py-2 transition ${
                          selected
                            ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                            : 'border-stone-800 bg-stone-900/80 text-stone-300 hover:border-stone-600'
                        }`}
                      >
                        <div className="font-mono text-sm font-bold">{preset.label}</div>
                        <div className="text-[11px] text-stone-400">{preset.hint}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'join' && travelMs !== undefined && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs ${travelMs > gatherLeftMs ? 'border-rose-500/50 bg-rose-950/40 text-rose-200' : 'border-stone-800 bg-stone-900/80 text-stone-300'}`}
            >
              <div className="font-mono tabular-nums">
                {t('boss.joinTravel')}: {formatRallyCountdown(travelMs)} · {formatRallyCountdown(gatherLeftMs)}
              </div>
              {travelMs > gatherLeftMs && <div className="mt-0.5 font-semibold">{t('boss.tooLate')}</div>}
            </div>
          )}

          {companionUse && <CompanionRow use={companionUse} />}

          {/* Helden: bestimmen die Marschgröße, ihre Fähigkeiten helfen der Rally */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                {tm(`Helden (${heroIds.length}/${MAX_SQUAD_HEROES})`, lang)}
              </span>
              <span className="text-[11px] text-stone-500">{tm('Der zuerst gewählte Held ist der Startheld.', lang)}</span>
            </div>
            {troopSnapshot.heroes.length === 0 ? (
              <div className="text-xs text-stone-400">{tm('Keine freien Helden.', lang)}</div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {troopSnapshot.heroes.map((h) => {
                  const index = heroIds.indexOf(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      data-rally-hero={h.id}
                      aria-pressed={index >= 0}
                      onClick={() => toggleHero(h.id)}
                      className={`rounded-xl border px-3 py-2 text-left transition ${
                        index >= 0
                          ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                          : 'border-stone-800 bg-stone-900/80 text-stone-300 hover:border-stone-600'
                      }`}
                    >
                      <div className="text-sm font-bold">
                        {index === 0 ? '★ ' : index > 0 ? '✓ ' : ''}
                        {h.name}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-stone-400">
                        {`KK ${h.power.toLocaleString('de-DE')}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Schnellauswahl-Zeile */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-stone-400">
              {t('world.selectTroops', undefined, 'Truppenauswahl')} ({totalSelected.toLocaleString('de-DE')} /{' '}
              {totalAvailable.toLocaleString('de-DE')})
            </span>
            <div className="flex items-center gap-1.5">
              {target.type !== 'volcano' && <button
                type="button"
                disabled={totalAvailable <= 0}
                onClick={applyCounterPriority}
                className="whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition hover:border-emerald-400 hover:text-emerald-200 disabled:opacity-40"
                title="Priorisiert Einheiten mit dem höchsten Konter-Bonus gegen dieses Ziel"
              >
                ⚔ Konter-Fokus
              </button>}
              {[
                { label: '0%', val: 0 },
                { label: '50%', val: 0.5 },
                { label: 'Max', val: 1 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  disabled={totalAvailable <= 0}
                  onClick={() => applyFraction(btn.val)}
                  className="whitespace-nowrap rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-stone-200 transition hover:border-amber-400/60 hover:text-amber-200 disabled:opacity-40"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* Schieberegler für alle 3 Truppentypen */}
          <div className="space-y-2.5">
            {RALLY_TROOP_KEYS.map((tk) => {
              const meta = RALLY_TROOP_META[tk];
              const mEntry = matchup.entries[tk];
              const avail = Math.max(0, troopSnapshot.available[tk] || 0);
              const val = troops[tk] || 0;
              const otherSum = totalSelected - val;
              const maxAllowed = Math.min(avail, Math.max(0, remainingCapacity - otherSum));
              const isCounter = mEntry.rating === 'counter';

              return (
                <div
                  key={tk}
                  className={`rounded-xl border p-3 transition ${
                    isCounter
                      ? 'border-emerald-500/40 bg-emerald-950/15'
                      : 'border-stone-800 bg-stone-950/75'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-stone-100">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: meta.accent }}
                        />
                        <span>{meta.label}</span>
                        <span className="text-[11px] font-medium text-stone-400">
                          {meta.role}
                        </span>
                        {target.type !== 'volcano' && <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            isCounter
                              ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : mEntry.rating === 'synergy'
                              ? 'border border-amber-500/35 bg-amber-500/15 text-amber-300'
                              : 'border border-stone-700 bg-stone-800 text-stone-300'
                          }`}
                        >
                          +{mEntry.totalBonusPct}% Bonus · {mEntry.ratingLabel}
                        </span>}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-stone-400 tabular-nums">
                        {mEntry.unitBasePower.toLocaleString('de-DE')} →{' '}
                        <span className="font-semibold text-amber-200">
                          {mEntry.effectiveUnitPower.toLocaleString('de-DE')} KK/Einh.
                        </span>{' '}
                        · {avail.toLocaleString('de-DE')} verfügbar
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={maxAllowed}
                      value={val}
                      onChange={(e) => setTroopValue(tk, Number(e.target.value || 0))}
                      className="w-24 shrink-0 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1 text-right font-mono text-sm font-bold text-amber-200 tabular-nums focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, maxAllowed)}
                    step={1}
                    value={val}
                    disabled={maxAllowed <= 0}
                    onChange={(e) => setTroopValue(tk, Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-amber-500 disabled:cursor-not-allowed disabled:opacity-40"
                  />
                </div>
              );
            })}
          </div>

          {/* NEU: Taktische Vergleichs-Ansicht (Kampfboni der Truppentypen gegen das anvisierte Weltkarten-Ziel) */}
          {!isCave && <div className="rounded-xl border border-stone-700/90 bg-stone-950/90 p-3.5 shadow-inner">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <span>⚔ Kampfboni-Vergleich gegen Ziel-Typ</span>
                </div>
                <p className="mt-0.5 text-[11px] text-stone-400">
                  {matchup.targetCategoryDesc}
                </p>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                  Empfohlener Hauptkonter
                </div>
                <div className="text-xs font-bold text-emerald-300">
                  {RALLY_TROOP_META[matchup.recommendedTroopKey].label} ({matchup.primaryCounterRole})
                </div>
              </div>
            </div>

            {/* Synergie-Statusleiste für kombinierte Waffen */}
            <div
              className={`mt-2.5 flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] ${
                matchup.combinedArmsActive
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-stone-800 bg-stone-900/60 text-stone-400'
              }`}
            >
              <span>
                Kombinierte-Waffen-Synergie (alle 3 Truppentypen im Einsatz)
              </span>
              <span className="font-mono font-bold">
                {matchup.combinedArmsActive
                  ? `AKTIV (+${matchup.combinedArmsBonusPct}% auf alle)`
                  : `Inaktiv (+${target.type === 'titan' ? 8 : 5}% ab 3 Typen)`}
              </span>
            </div>

            {/* Vergleichs-Reihen pro Truppentyp */}
            <div className="mt-2.5 space-y-2">
              {RALLY_TROOP_KEYS.map((tk) => {
                const entry = matchup.entries[tk];
                const isSelected = entry.selectedCount > 0;
                const isCounter = entry.rating === 'counter';

                return (
                  <div
                    key={tk}
                    className={`rounded-lg border p-2.5 transition ${
                      isSelected
                        ? isCounter
                          ? 'border-emerald-500/35 bg-emerald-950/20'
                          : 'border-stone-700/80 bg-stone-900/80'
                        : 'border-stone-800/70 bg-stone-950/50 opacity-65'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: entry.accent }}
                        />
                        <span className="font-bold text-stone-100">{entry.label}</span>
                        <span className="text-[11px] text-stone-400">({entry.role})</span>
                        <span className="font-mono text-[11px] text-stone-300 tabular-nums">
                          ×{entry.selectedCount.toLocaleString('de-DE')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                        <span className="text-stone-400">
                          Basis {entry.selectedBasePower.toLocaleString('de-DE')}
                        </span>
                        <span className="font-bold text-emerald-400">
                          +{entry.selectedBonusPower.toLocaleString('de-DE')} Bonus-KK
                        </span>
                        <span className="rounded bg-stone-800 px-1.5 py-0.5 font-bold text-amber-200">
                          {entry.selectedTotalPower.toLocaleString('de-DE')} KK
                        </span>
                      </div>
                    </div>

                    {/* Aufschlüsselung der Einzelboni + Balken */}
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-stone-800/90 px-1.5 py-0.5 font-mono text-stone-300">
                          Ziel-Typ +{entry.targetTypeBonusPct}%
                        </span>
                        {entry.counterBonusPct > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono font-bold text-emerald-300">
                            Spezies-Konter +{entry.counterBonusPct}%
                          </span>
                        )}
                        {entry.synergyBonusPct > 0 && (
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-sky-300">
                            Synergie +{entry.synergyBonusPct}%
                          </span>
                        )}
                        {entry.vipBonusPct > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-amber-300">
                            VIP +{entry.vipBonusPct}%
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-stone-400 tabular-nums">
                        Anteil: {entry.shareOfSelectedPowerPct}%
                      </span>
                    </div>

                    {/* Visueller Kampfkraft-Anteils- und Effektivitätsbalken */}
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${Math.max(isSelected ? 6 : 0, entry.shareOfSelectedPowerPct)}%`,
                          backgroundColor: entry.accent,
                        }}
                      />
                    </div>

                    <div className="mt-1 text-[11px] text-stone-400">
                      {entry.tacticalNote}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>}

          {/* Kampfkraft-Vorschau */}
          <div className="rounded-xl border border-amber-500/25 bg-amber-950/20 p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-stone-300">
                Deine Entsendungs-Kampfkraft (inkl. +{matchup.totalSelectedBonusPower.toLocaleString('de-DE')} Bonus-KK / +{matchup.effectiveBonusPct}%)
              </span>
              <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                {own.power.toLocaleString('de-DE')} KK
              </span>
            </div>
            {!reinforce && <div className="mt-1 flex items-center justify-between gap-2 text-xs">
              <span className="text-stone-400">
                Gesamte Rally-KK vs. Ziel
                {projected.skillPct > 0 && (
                  <span className="text-emerald-300"> · {tm('Rally-Bonus', lang)} +{Math.round(projected.skillPct * 10) / 10}%</span>
                )}
              </span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  powerRatio >= 1.2
                    ? 'text-emerald-400'
                    : powerRatio >= 1.0
                    ? 'text-amber-300'
                    : 'text-rose-400'
                }`}
              >
                {projected.power.toLocaleString('de-DE')} / {target.power.toLocaleString('de-DE')} (
                {Math.round(powerRatio * 100)}%)
              </span>
            </div>}
            {/* Am Vulkan, an Nestern und Höhlen bucht der Server die Verluste anders */}
            {target.type !== 'volcano' && <div className="mt-2 text-[11px] text-stone-400">
              Verluste im Gefecht teilen sich auf: 70% Verwundete ins Krankenzelt, 30% endgültig in den Friedhof.
            </div>}
          </div>
        </div>

        {/* Außerhalb des Rollbereichs, damit man sie auch am Handy sieht */}
        {localErr && (
          <div role="alert" className="mx-5 mt-3 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-200">
            {localErr}
          </div>
        )}

        {/* Fußzeile */}
        <div className="flex items-center justify-end gap-2 border-t border-stone-800 bg-stone-950/70 px-5 py-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="whitespace-nowrap rounded-xl border border-stone-700 bg-stone-900 px-4 py-2 text-sm font-semibold text-stone-300 transition hover:border-stone-500 hover:text-white disabled:opacity-40"
          >
            {t('battle.closeBtn', undefined, 'Abbrechen')}
          </button>
          <button
            type="button"
            disabled={busy || totalSelected <= 0}
            onClick={() => void handleSubmit()}
            className="whitespace-nowrap rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-5 py-2 text-sm font-bold text-stone-950 shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy
              ? '...'
              : `${t('rally.confirmSendBtn', undefined, 'Truppen entsenden')} (${totalSelected.toLocaleString('de-DE')})`}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
