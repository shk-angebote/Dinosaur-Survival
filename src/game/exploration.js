/* eslint-disable */
/**
 * Erkundung – Oberfläche & Hilfsfunktionen (Stufen-Kampagne im Stil der WoS-Erkundung).
 *
 * Die Regeln (Gegner, Belohnungen, Idle-Beute) stehen in ../shared/explorationConfig.ts.
 * Dieses Modul baut daraus den Spielstand-Teil `state.exploration`, den Trupp und das HTML
 * für den Reiter „Erkundung“ im Wildnis-Tab. Der eigentliche Kampf (Server-Aufruf, Beute
 * gutschreiben, Speichern) läuft in gameRuntime.js.
 */
import { idleAshPerHour } from '../shared/volcanicAsh';
import { getDinoSpeciesDisplayMeta } from '../shared/i18nWorldAndCombat';
import { strikeFactor } from '../shared/heroSkills';
import { gameNow } from './gameClock';
import {
  EXPLORATION_CLOSE_RATIO,
  EXPLORATION_IDLE_CAP_HOURS,
  EXPLORATION_MAX_STAGE,
  EXPLORATION_SEASON,
  calcExplorationIdle,
  getExplorationIdleRatesPerHour,
  getExplorationStage,
} from '../shared/explorationConfig';

export function createInitialExploration(now = gameNow()) {
  return { season: EXPLORATION_SEASON, highestCleared: 0, idleSince: now, battles: 0, wins: 0 };
}

/** Macht aus gespeicherten (evtl. alten oder kaputten) Daten einen gültigen Erkundungs-Stand. */
export function normalizeExplorationState(raw, now = gameNow()) {
  const base = createInitialExploration(now);
  // Ein Stand aus einem älteren Durchgang zählt nicht mehr (wie auf dem Server)
  if (!raw || typeof raw !== 'object' || Number(raw.season) !== EXPLORATION_SEASON) return base;
  const highest = Math.max(0, Math.min(EXPLORATION_MAX_STAGE, Math.floor(Number(raw.highestCleared) || 0)));
  const since = Number(raw.idleSince);
  return {
    season: EXPLORATION_SEASON,
    highestCleared: highest,
    // Zeitstempel in der Zukunft (z. B. falsche Geräteuhr) auf „jetzt“ begrenzen
    idleSince: Number.isFinite(since) && since > 0 ? Math.min(since, now) : now,
    battles: Math.max(0, Math.floor(Number(raw.battles) || 0)),
    wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
    ashCarry: Math.max(0, Number(raw.ashCarry) || 0),
  };
}

/**
 * Stellt den Erkundungstrupp zusammen: je der stärkste freie Held pro Klasse (max. 3).
 * Soldaten kämpfen in der Erkundung nicht mit.
 */
export function buildExplorationSquad({
  state,
  heroesList,
  getHeroPower,
  deployedHeroIds,
  computeSquadPower,
  bonusParts,
  stageInfo,
}) {
  const unlocked = heroesList
    .filter((h) => state.heroes && state.heroes[h.id] && state.heroes[h.id].unlocked && !deployedHeroIds.has(h.id))
    .sort((a, b) => getHeroPower(b, state.heroes[b.id]) - getHeroPower(a, state.heroes[a.id]));
  const heroIds = [];
  const usedRoles = new Set();
  for (const h of unlocked) {
    if (heroIds.length >= 3) break;
    if (usedRoles.has(h.role)) continue;
    usedRoles.add(h.role);
    heroIds.push(h.id);
  }
  const species = stageInfo ? { id: stageInfo.speciesId, counterRole: stageInfo.counterRole } : null;
  const power = computeSquadPower(heroIds, {}, species);
  const heroes = heroIds.map((id) => heroesList.find((h) => h.id === id)).filter(Boolean);
  const heroPowers = heroes.map((h) => getHeroPower(h, state.heroes[h.id]));
  return {
    heroIds,
    heroes,
    heroPowers,
    power: power.total,
    rows: explorationPowerRows({ heroIds, heroPowers, heroes: state.heroes, speciesId: species?.id, power, parts: bonusParts }),
    counterMatched: heroes.some((h) => stageInfo && h.role === stageInfo.counterRole),
  };
}

/**
 * Woraus die Kraft des Trupps über die einzelnen Helden hinaus entsteht, in der Reihenfolge der Rechnung:
 * erst feste Kraft (`add`), dann Prozente (`pct`), die zusammengezählt auf alles gerechnet werden.
 * `parts`: VIP, Feuerfürst-Skin, Allianz und Begleiter, zusammen `power.vipPowerPct`.
 */
export function explorationPowerRows({ heroIds, heroPowers, heroes, speciesId, power, parts }) {
  const plain = heroPowers.reduce((a, p) => a + p, 0);
  const strike = Math.round(heroIds.reduce((a, id, i) => a + heroPowers[i] * strikeFactor(id, heroes, 'pve', speciesId), 0)) - plain;
  return [
    { label: 'Fähigkeit gegen diesen Gegner', add: strike },
    { label: 'Heldenforschung', add: power.heroBase - plain - strike },
    { label: 'Wildnis-Fähigkeiten', pct: power.pveBonusPct },
    { label: 'Begleiter', pct: parts.companion },
    { label: 'Allianz', pct: parts.alliance },
    { label: 'VIP', pct: parts.vip },
    { label: 'Feuerfürst-Skin', pct: parts.lord },
    { label: 'Konter-Bonus', pct: power.counterBonusPct },
  ].filter((row) => (row.add ?? row.pct) > 0);
}

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function lootChips(rewards, { resourceLabels, itemName, fmtNum }) {
  const chips = [];
  for (const [key, amt] of Object.entries(rewards.resources || {})) {
    if (amt > 0) chips.push(`${fmtNum(amt)} ${esc(resourceLabels[key] || key)}`);
  }
  for (const [key, amt] of Object.entries(rewards.items || {})) {
    if (amt > 0) chips.push(`${fmtNum(amt)} ${esc(itemName(key))}`);
  }
  return chips.map((c) => `<span class="bestiary-strength-chip">${c}</span>`).join('');
}

/** Inhalt der Idle-Beute-Box (wird auch jede Sekunde live neu gesetzt). */
export function buildExplorationIdleBodyHTML({ state, now, resourceLabels, itemName, fmtNum }) {
  const ex = state.exploration;
  const rates = getExplorationIdleRatesPerHour(ex.highestCleared);
  if (ex.highestCleared <= 0) {
    return `<p class="card-effect">Besiege Stufe 1, um Beute freizuschalten, die sich auch ansammelt, während du nicht spielst.</p>`;
  }
  const idle = calcExplorationIdle(ex.highestCleared, ex.idleSince, now, ex.ashCarry);
  const pct = Math.min(100, (idle.hours / EXPLORATION_IDLE_CAP_HOURS) * 100);
  const hh = Math.floor(idle.hours);
  const mm = Math.floor((idle.hours - hh) * 60);
  const pile = lootChips({ resources: idle.resources, items: idle.items }, { resourceLabels, itemName, fmtNum });
  const perHour = [
    `${fmtNum(Math.round(rates.resources.meat))} ${esc(resourceLabels.meat)}`,
    `${fmtNum(Math.round(rates.resources.wood))} ${esc(resourceLabels.wood)}`,
    `${fmtNum(Math.round(rates.resources.stone))} ${esc(resourceLabels.stone)}`,
    `${fmtNum(Math.round(rates.resources.fur))} ${esc(resourceLabels.fur)}`,
  ].join(' · ');
  return `
    <div class="queue-title"><span>Angesammelt: ${hh} Std. ${mm} Min.${idle.capped ? ' (Lager voll)' : ''}</span><span class="mono">max. ${EXPLORATION_IDLE_CAP_HOURS} Std.</span></div>
    <div class="prog-bar"><div class="prog-fill ${idle.capped ? 'done' : ''}" style="width:${pct.toFixed(1)}%"></div></div>
    <div class="bestiary-strength-list" style="margin-top:8px;">${pile || '<span class="bestiary-strength-chip">Noch nichts angesammelt</span>'}</div>
    <p class="card-effect" style="margin-top:6px;">Pro Stunde: ${perHour}</p>
    <p class="card-effect" style="color:#fb923c;">Vulkanasche pro Stunde: ${idleAshPerHour(ex.highestCleared).toFixed(2).replace('.', ',')}</p>
    <div style="margin-top:10px;"><button class="btn-primary" data-explore-claim="1" ${idle.hasLoot ? '' : 'disabled'}>Beute abholen</button></div>
  `;
}

function lastResultHTML(last) {
  if (!last) return '';
  const lines = (last.rounds || [])
    .map((r) => `<div class="bestiary-loot-row"><span style="color:var(--text-primary);">${esc(r.logText)}</span></div>`)
    .join('');
  return `
    <div class="game-card ${last.victory ? 'state-done' : ''}">
      <div class="card-top-row">
        <div>
          <p class="card-title">${last.victory ? 'Sieg' : 'Niederlage'} · Stufe ${last.stage}</p>
          <p class="card-effect">${esc(last.enemyName)} · Trupp ${last.squadPower.toLocaleString('de-DE')} gegen ${last.enemyPower.toLocaleString('de-DE')}${last.counterMatched ? ' · Konter-Bonus aktiv' : ''}${last.offline ? ' · lokal berechnet' : ''}</p>
        </div>
        <span class="status-text ${last.victory ? 'done' : 'locked'}">${last.victory ? 'Weiter!' : 'Nochmal'}</span>
      </div>
      <div class="bestiary-loot-grid" style="margin-top:8px;">${lines}</div>
    </div>`;
}

/** Komplettes HTML des Reiters „Erkundung“. */
export function buildExplorationTabHTML({ state, now, squad, busy, lastResult, resourceLabels, itemName, fmtNum, fmtInt }) {
  const ex = state.exploration;
  const cleared = ex.highestCleared;
  const done = cleared >= EXPLORATION_MAX_STAGE;
  const cur = done ? null : getExplorationStage(cleared + 1);
  const helpers = { resourceLabels, itemName, fmtNum };

  let html = `
    <div class="summary-strip">
      <span>Höchste Stufe: <strong class="mono">${cleared}/${EXPLORATION_MAX_STAGE}</strong></span>
      <span>${done ? 'Alle Gebiete bezwungen' : `Gebiet: <strong>${esc(cur.areaName)}</strong> (${cur.stageInArea}/10)`}</span>
    </div>`;

  if (done) {
    html += `<div class="gate-notice"><p class="gate-notice-title">Erkundung abgeschlossen</p><p class="gate-notice-desc">Du hast alle ${EXPLORATION_MAX_STAGE} Stufen besiegt. Deine Idle-Beute sammelt sich weiter an.</p></div>`;
  } else {
    const canWin = squad.power >= cur.enemyPower;
    const ratio = squad.power / Math.max(1, cur.enemyPower);
    const verdict = canWin ? 'Sieg sicher' : ratio >= EXPLORATION_CLOSE_RATIO ? 'Knapp – Sieg möglich' : 'Zu schwach';
    const verdictColor = canWin ? '#4ade80' : ratio >= EXPLORATION_CLOSE_RATIO ? '#fbbf24' : '#f87171';
    const noSquad = squad.heroIds.length === 0;
    html += `
      <div class="game-card" style="border-color:${cur.accent}66;">
        <div class="card-top-row">
          <div>
            <p class="card-title">${cur.isBoss ? 'Boss · ' : ''}${esc(cur.enemyName)}</p>
            <p class="card-effect">Stufe ${cur.stage} · ${esc(cur.tier)}</p>
          </div>
          <span class="status-text mono" style="color:${verdictColor};">${verdict}</span>
        </div>
        <div class="stat-box" style="margin-top:8px;">
          <div class="queue-title"><span>Dein Trupp</span><span class="mono">${fmtNum(squad.power)}</span></div>
          <div class="queue-title"><span>Gegner (empfohlen)</span><span class="mono">${fmtNum(cur.enemyPower)}</span></div>
          <div class="prog-bar"><div class="prog-fill ${canWin ? 'done' : ''}" style="width:${Math.min(100, ratio * 100).toFixed(1)}%"></div></div>
        </div>
        <div class="bestiary-counter-box">${esc(getDinoSpeciesDisplayMeta(cur.speciesId).weaknessTip)}</div>
        <p class="card-effect" style="margin-top:8px;">Erstbelohnung:</p>
        <div class="bestiary-strength-list">${lootChips(cur.rewards, helpers)}</div>
        <div style="margin-top:11px;">
          <button class="btn-primary" data-explore-fight="1" ${busy || noSquad ? 'disabled' : ''}>${busy ? 'Kampf läuft…' : `Stufe ${cur.stage} angreifen`}</button>
        </div>
      </div>

      <div class="stat-box">
        <div class="queue-title"><span>Erkundungstrupp</span></div>
        ${squad.heroes.length ? squad.heroes.map((h, i) => `<div class="bestiary-loot-row"><span style="color:var(--text-primary);">${esc(h.name)} (${esc(h.role)})</span><span class="mono">${fmtInt(squad.heroPowers[i])}</span></div>`).join('') : '<div class="bestiary-loot-row"><span>Kein freier Held</span></div>'}
        ${squad.heroes.length ? `
        <div class="queue-title" style="margin-top:10px;"><span>Boni für den ganzen Trupp</span></div>
        ${squad.rows.map((row) => `<div class="bestiary-loot-row"><span>${esc(row.label)}</span><span class="mono" style="color:#4ade80;">+${row.pct ? `${row.pct.toLocaleString('de-DE', { maximumFractionDigits: 1 })}%` : fmtInt(row.add)}</span></div>`).join('')}
        <div class="bestiary-loot-row" style="border-color:#f59e0b88;"><strong style="color:var(--text-primary);">Gesamtkraft</strong><strong class="mono">${fmtInt(squad.power)}</strong></div>
        <p class="card-effect" style="margin-top:6px;">Die Prozente werden zusammengezählt und erhöhen die Kraft aller Helden im Trupp.</p>` : ''}
        ${squad.counterMatched ? '' : `<p class="card-effect" style="margin-top:6px;">Mit einem ${esc(cur.counterRole)}-Helden im Trupp gibt es einen Konter-Bonus.</p>`}
        <p class="card-effect" style="margin-top:6px;">Hier kämpfen nur Helden, je Klasse dein stärkster. Fähigkeiten, Forschung und Begleiter machen den Trupp stärker. Helden auf Märschen sind nicht verfügbar.</p>
      </div>`;
  }

  html += `
    <div class="game-card state-running">
      <div class="card-top-row"><div><p class="card-title">Idle-Beute</p><p class="card-effect">Sammelt sich automatisch an, auch wenn du nicht spielst.</p></div></div>
      <div id="explIdleBody">${buildExplorationIdleBodyHTML({ state, now, resourceLabels, itemName, fmtNum })}</div>
    </div>`;

  html += lastResultHTML(lastResult);

  if (!done) {
    const upcoming = [];
    for (let s = cleared + 2; s <= Math.min(EXPLORATION_MAX_STAGE, cleared + 6); s++) upcoming.push(getExplorationStage(s));
    if (upcoming.length) {
      html += `<div class="tier-block"><div class="tier-label"><span>Nächste Stufen</span></div><div class="card-list">
        ${upcoming
          .map(
            (u) => `
          <div class="game-card state-locked">
            <div class="card-top-row">
              <div><p class="card-title">${u.isBoss ? 'Boss · ' : ''}Stufe ${u.stage} · ${esc(u.enemyName)}</p><p class="card-effect">${esc(u.areaName)}</p></div>
              <span class="status-text locked mono">${fmtNum(u.enemyPower)}</span>
            </div>
          </div>`
          )
          .join('')}
      </div></div>`;
    }
  }
  return html;
}
