/**
 * Weltboss auf dem Server: Fenster, Angriffe, Ankunft, Heimkehr und Abrechnung. Die Zahlen stehen in worldBossRules.ts.
 * Stärke, Schaden, Verwundete und Belohnung rechnet der Server aus seinen eigenen Büchern.
 */
import type { EconomyLedgerDTO, PendingGiftDTO, WorldBossViewDTO } from '../shared/apiTypes.ts';
import {
  WORLD_BOSS, addWorldBossAttack, attackDamage, damageLeftForAccount, newWorldBoss, productionReward, woundedCount, worldBossRanking,
  worldBossRewards, worldBossWindow, type WorldBossReward, type WorldBossState, type WorldBossWindow,
} from '../shared/worldBossRules.ts';
import { bestSquadHeroIds, huntSquadPower, type TroopCounts } from '../shared/combatPower.ts';
import { DINO_SPECIES } from '../shared/dinoRules.ts';
import { calcInfirmaryCapacity } from '../shared/healRules.ts';
import { marchCapacity } from '../shared/marchSize.ts';
import { troopBonusPct } from '../shared/powerRules.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { queueCasualties } from './economyTroops.ts';
import { COMPANION_ITEM_NAMES, companionAttackPct, companionLossFactor, withCompanionCapacity, worldBossSupply, type CompanionBonus, type CompanionId, type CompanionItem, type CompanionMarchDTO } from '../shared/companionRules.ts';
import { chooseCompanion, spendSkill, stableSupply } from './economyCompanions.ts';
import { homeTroops } from './economyCombat.ts';
import { awayHeroes, freeTroops } from './economyGather.ts';
import { pickSquad, type PvpContext } from './pvpAttacks.ts';

export interface WorldBossAttack {
  id: string;
  uid: string;
  /** Beginn des Fensters, gegen dessen Boss der Trupp zieht. */
  boss: number;
  heroIds: string[];
  troops: TroopCounts;
  companion?: CompanionMarchDTO;
  strength: number;
  startedAt: number;
  arrivesAt: number;
  returnsAt: number;
  status: 'outbound' | 'returning';
  damage?: number;
  wounded?: TroopCounts;
}

export interface WorldBossStore {
  state?: WorldBossState;
  attacks: Record<string, WorldBossAttack>;
}

export interface WorldBossContext {
  store: WorldBossStore;
  ledger: (uid: string) => EconomyLedgerDTO | undefined;
  putLedger: (uid: string, ledger: EconomyLedgerDTO) => void;
  reserved: PvpContext['reserved'];
  allianceId: (uid: string) => string | undefined;
  /** Kennungen der Spieler, die in letzter Zeit online waren (ohne Test-Bots). */
  actives: (nowMs: number) => string[];
  bedsPct: (uid: string) => number;
  hourly: (ledger: EconomyLedgerDTO) => { meat: number; wood: number; stone: number; fur: number };
  gift: (uid: string, gift: PendingGiftDTO) => void;
  /** Meldung an alle. */
  announce: (text: string, nowMs: number) => void;
  name: (uid: string) => string;
  /** Laufendes oder nächstes Fenster; null = Weltboss ist abgeschaltet. */
  window: (nowMs: number) => WorldBossWindow | null;
  marchMs: number;
  rand: () => number;
}

/** Test- und Abschalter. `WORLD_BOSS=off` schaltet ab, `now` oder `now:5` (Minuten) startet außerhalb des Betriebs sofort. */
export function worldBossSwitch(value: string | undefined, isProd: boolean, serverStartedAt: number) {
  if (value === 'off') return { window: () => null, marchMs: WORLD_BOSS.marchMs, test: false };
  const test = !isProd && /^now(:\d+)?$/.test(value ?? '');
  if (!test) return { window: (nowMs: number): WorldBossWindow | null => worldBossWindow(nowMs), marchMs: WORLD_BOSS.marchMs, test: false };
  const minutes = Number(value!.split(':')[1]);
  const endsAt = serverStartedAt + (minutes > 0 ? minutes * 60_000 : WORLD_BOSS.lengthMs);
  return {
    window: (nowMs: number): WorldBossWindow | null => (nowMs < endsAt ? { open: true, startsAt: serverStartedAt, endsAt } : worldBossWindow(nowMs)),
    marchMs: 10_000,
    test: true,
  };
}

const bonfire = (l: EconomyLedgerDTO) => l.buildings.bonfire?.level ?? 0;
const trex = DINO_SPECIES.find((s) => s.id === WORLD_BOSS.speciesId)!;
const zero = (): TroopCounts => ({ slinger: 0, clubman: 0, dinorider: 0 });
const sum = (t: TroopCounts) => TROOP_TYPES.reduce((a, k) => a + t[k], 0);

export function squadStrength(ledger: EconomyLedgerDTO, heroIds: string[], troops: TroopCounts, companion?: CompanionMarchDTO): number {
  return huntSquadPower(heroIds, troops, trex, ledger.heroes ?? {}, ledger.gear, troopBonusPct(ledger) + companionAttackPct(companion?.bonus, 'dinos'), ledger.inputs?.completedTechs, ledger.troops?.tiers).total;
}

/** Stärke für die Lebenspunkte: beste 3 Helden und die stärksten eigenen Soldaten bis zur Marschgröße, auch unterwegs. */
export function fullStrength(ledger: EconomyLedgerDTO): number {
  const heroIds = bestSquadHeroIds(ledger.heroes ?? {}, ledger.gear);
  let room = marchCapacity(heroIds, ledger.heroes ?? {}, (id) => Boolean(ledger.inputs?.completedTechs?.includes(id)));
  const owned = homeTroops(ledger);
  const troops = zero();
  for (const t of ['dinorider', 'clubman', 'slinger'] as const) {
    troops[t] = Math.min(room, owned[t]);
    room -= troops[t];
  }
  return squadStrength(ledger, heroIds, troops);
}

/** Der stärkste freie Trupp: beste 3 freie Helden und die stärksten freien Soldaten bis zur Marschgröße. */
export function autoSquad(ledger: EconomyLedgerDTO, reserved: ReturnType<PvpContext['reserved']>, companion?: CompanionBonus): { heroIds: string[]; troops: TroopCounts } {
  const heroIds = bestSquadHeroIds(ledger.heroes ?? {}, ledger.gear, awayHeroes(ledger, reserved));
  const free = freeTroops(ledger, reserved);
  let room = withCompanionCapacity(marchCapacity(heroIds, ledger.heroes ?? {}, (id) => Boolean(ledger.inputs?.completedTechs?.includes(id))), companion);
  const troops = zero();
  for (const t of ['dinorider', 'clubman', 'slinger'] as const) {
    troops[t] = Math.min(room, free[t]);
    room -= troops[t];
  }
  return { heroIds, troops };
}

/** Helden und Soldaten, die am Weltboss gebunden sind. */
export function worldBossReservation(store: WorldBossStore, uid: string) {
  const troops = zero();
  const heroIds: string[] = [];
  const companionIds: CompanionId[] = [];
  let marches = 0;
  for (const a of Object.values(store.attacks)) {
    if (a.uid !== uid) continue;
    marches++;
    heroIds.push(...a.heroIds);
    if (a.companion) companionIds.push(a.companion.id);
    // Verwundete zählt nach der Ankunft schon das Buch mit
    for (const t of TROOP_TYPES) troops[t] += a.troops[t] - (a.wounded?.[t] ?? 0);
  }
  return { heroIds, troops, marches, ...(companionIds.length ? { companionIds } : {}) };
}

function attacksUsed(store: WorldBossStore, uid: string, boss: number): number {
  const onTheWay = Object.values(store.attacks).filter((a) => a.uid === uid && a.boss === boss && a.status === 'outbound').length;
  return (store.state?.startsAt === boss ? store.state.fighters[uid]?.attacks ?? 0 : 0) + onTheWay;
}

export type StartWorldBossResult = { ok: true; attack: WorldBossAttack } | { ok: false; code: string; error: string };

export function startWorldBossAttack(ctx: WorldBossContext, req: { uid: string; heroIds?: unknown; troops?: unknown; companionId?: unknown; companionSkill?: unknown }, nowMs: number): StartWorldBossResult {
  const no = (code: string, error: string): StartWorldBossResult => ({ ok: false, code, error });
  tickWorldBoss(ctx, nowMs);
  const window = ctx.window(nowMs);
  const state = ctx.store.state;
  if (!window?.open || !state || state.settled || state.startsAt !== window.startsAt) return no('closed', 'Der Weltboss ist gerade nicht da.');
  const ledger = ctx.ledger(req.uid);
  if (!ledger) return no('no_ledger', 'Wirtschaft noch nicht abgeglichen.');
  if (bonfire(ledger) < WORLD_BOSS.minBonfire) return no('bonfire', `Dein Signalfeuer muss mindestens Stufe ${WORLD_BOSS.minBonfire} sein.`);
  if (attacksUsed(ctx.store, req.uid, state.startsAt) >= WORLD_BOSS.attacksPerPlayer) return no('no_attacks', 'Du hast alle deine Angriffe auf den Weltboss genutzt.');
  if (nowMs + ctx.marchMs > state.endsAt) return no('too_late', 'Zu spät: Dein Trupp käme erst nach dem Ende an.');
  const chosen = chooseCompanion(ledger, req, ctx.reserved(req.uid), nowMs);
  if (!chosen.ok) return chosen;
  const wanted = req.heroIds === undefined && req.troops === undefined ? autoSquad(ledger, ctx.reserved(req.uid), chosen.companion?.bonus) : req;
  const picked = pickSquad(ctx, req.uid, ledger, { heroIds: wanted.heroIds, troops: wanted.troops, companionId: req.companionId, companionSkill: req.companionSkill }, nowMs);
  if (!picked.ok) return picked;
  let id = `wb_${nowMs}_${Math.floor(ctx.rand() * 1e9)}`;
  while (ctx.store.attacks[id]) id += 'x';
  const attack: WorldBossAttack = {
    id,
    uid: req.uid,
    boss: state.startsAt,
    heroIds: picked.heroIds,
    troops: picked.troops,
    strength: squadStrength(ledger, picked.heroIds, picked.troops, picked.companion),
    ...(picked.companion ? { companion: picked.companion } : {}),
    startedAt: nowMs,
    arrivesAt: nowMs + ctx.marchMs,
    returnsAt: nowMs + ctx.marchMs * 2,
    status: 'outbound',
  };
  ctx.store.attacks[attack.id] = attack;
  if (attack.companion?.skill) {
    const paid = { ...ledger };
    spendSkill(paid, attack.companion, nowMs);
    ctx.putLedger(req.uid, paid);
  }
  return { ok: true, attack };
}

/** Verwundete eines Angriffs, anteilig auf die Truppenarten verteilt. */
function wound(ctx: WorldBossContext, attack: WorldBossAttack): void {
  const ledger = ctx.ledger(attack.uid);
  const sent = sum(attack.troops);
  if (!ledger?.troops || sent <= 0) return;
  const beds = calcInfirmaryCapacity(ledger.buildings.infirmary?.level ?? 0, ledger.inputs?.completedTechs, ctx.bedsPct(attack.uid));
  let rest = Math.round(woundedCount(sent, beds, beds) * companionLossFactor(attack.companion?.bonus));
  if (rest <= 0) return;
  const total = rest;
  const wounded = zero();
  for (const t of TROOP_TYPES) wounded[t] = Math.floor((total * attack.troops[t]) / sent);
  rest -= sum(wounded);
  for (const t of TROOP_TYPES) {
    const more = Math.min(rest, attack.troops[t] - wounded[t]);
    wounded[t] += more;
    rest -= more;
  }
  const next = structuredClone(ledger);
  queueCasualties(next, { id: `wb:${attack.id}`, mode: 'infirmary', troops: wounded });
  ctx.putLedger(attack.uid, next);
  attack.wounded = wounded;
}

function arrive(ctx: WorldBossContext, attack: WorldBossAttack): void {
  attack.status = 'returning';
  const state = ctx.store.state;
  if (!state || state.settled || state.startsAt !== attack.boss) return;
  const damage = attackDamage(attack.strength, state.cap, ctx.rand());
  const before = state.defeatedAt;
  attack.damage = addWorldBossAttack(state, { uid: attack.uid, damage, strength: attack.strength, allianceId: ctx.allianceId(attack.uid), atMs: attack.arrivesAt });
  wound(ctx, attack);
  if (!before && state.defeatedAt) ctx.announce('Der Weltboss ist besiegt! Der Kampf um die Schadensliste läuft weiter.', attack.arrivesAt);
}

const giftItems = (r: WorldBossReward, supply: Record<string, number>) =>
  [
    ...Object.entries(supply).map(([id, quantity]) => ({ id, label: COMPANION_ITEM_NAMES[id as CompanionItem], quantity })),
    { id: 'goldenBones', label: 'Goldene Knochen', quantity: r.goldenBones },
    { id: 'speedup_general_1h', label: 'Allgemein-Beschleuniger (1 Std.)', quantity: r.speedups },
  ].filter((it) => it.quantity > 0);

function settle(ctx: WorldBossContext, state: WorldBossState, nowMs: number): void {
  // Zuerst als abgerechnet markieren, damit nichts doppelt gezahlt wird, auch wenn unten etwas schiefgeht
  state.settled = true;
  for (const [uid, r] of Object.entries(worldBossRewards(state))) {
    const ledger = ctx.ledger(uid);
    if (!ledger) continue;
    const resources = productionReward(ctx.hourly(ledger), r.minutes, r.minEach);
    const items = giftItems(r, stableSupply(ledger, worldBossSupply(r.tier, r.defeatBonus) as Record<string, number>));
    if (!r.minutes && !r.sapphires && !items.length) continue;
    ctx.gift(uid, {
      code: `WELTBOSS-${state.startsAt.toString(36)}`.toUpperCase(),
      title: 'Weltboss: Belohnung',
      summary: `Du hast ${r.damage} Schaden gemacht.`,
      body: r.place > 0 ? `Du hast ${r.damage} Schaden gemacht und Platz ${r.place} erreicht.` : `Du hast ${r.damage} Schaden gemacht.`,
      sender: 'Weltboss',
      rewards: { resources, sapphires: r.sapphires, items },
      grantedAt: nowMs,
    });
  }
  const top = worldBossRanking(state).slice(0, 3).map((e, i) => `${i + 1}. ${ctx.name(e.uid)}`);
  ctx.announce(top.length ? `Der Weltboss ist fort. Die Besten: ${top.join(', ')}` : 'Der Weltboss ist fort. Niemand hat ihn angegriffen.', nowMs);
}

export interface WorldBossTick {
  changed: boolean;
  /** Gerade angekommene Trupps: Ihr Heimweg wird auf der Karte gezeigt. */
  arrived: WorldBossAttack[];
}

export function tickWorldBoss(ctx: WorldBossContext, nowMs: number): WorldBossTick {
  const out: WorldBossTick = { changed: false, arrived: [] };
  for (const a of Object.values(ctx.store.attacks).sort((x, y) => x.arrivesAt - y.arrivesAt)) {
    if (a.status === 'outbound' && a.arrivesAt <= nowMs) {
      arrive(ctx, a);
      out.arrived.push(a);
      out.changed = true;
    }
    if (a.status === 'returning' && a.returnsAt <= nowMs) {
      delete ctx.store.attacks[a.id];
      out.changed = true;
    }
  }
  let state = ctx.store.state;
  const window = ctx.window(nowMs);
  // Vorbei ist ein Boss auch, wenn schon ein anderes Fenster läuft
  if (state && !state.settled && (nowMs >= state.endsAt || (window?.open && window.startsAt !== state.startsAt))) {
    settle(ctx, state, nowMs);
    out.changed = true;
  }
  if (window?.open && (!state || (state.settled && state.startsAt !== window.startsAt))) {
    const strengths = ctx
      .actives(nowMs)
      .map((uid) => ctx.ledger(uid))
      .filter((l): l is EconomyLedgerDTO => !!l && bonfire(l) >= WORLD_BOSS.minBonfire)
      .map(fullStrength);
    ctx.store.state = state = newWorldBoss(window.startsAt, strengths, window.endsAt);
    ctx.announce('Der Weltboss ist erschienen! Greift ihn an, solange er da ist.', nowMs);
    out.changed = true;
  }
  return out;
}

export function worldBossView(ctx: WorldBossContext, uid: string, nowMs: number): Omit<WorldBossViewDTO, 'ok' | 'serverTimeMs'> {
  const window = ctx.window(nowMs);
  const state = ctx.store.state;
  const ledger = ctx.ledger(uid);
  const open = Boolean(window?.open && state && !state.settled && state.startsAt === window.startsAt);
  return {
    enabled: window !== null,
    open,
    startsAt: window?.startsAt ?? 0,
    endsAt: window?.endsAt ?? 0,
    minBonfire: WORLD_BOSS.minBonfire,
    unlocked: Boolean(ledger && bonfire(ledger) >= WORLD_BOSS.minBonfire),
    attacksLeft: open ? Math.max(0, WORLD_BOSS.attacksPerPlayer - attacksUsed(ctx.store, uid, state!.startsAt)) : WORLD_BOSS.attacksPerPlayer,
    marchMs: ctx.marchMs,
    squad: ledger ? autoSquad(ledger, ctx.reserved(uid)) : null,
    boss: state
      ? {
          startsAt: state.startsAt,
          hp: state.hp,
          total: state.total,
          defeated: Boolean(state.defeatedAt),
          damageLeft: Math.min(state.hp * 100, damageLeftForAccount(state, uid)),
          own: state.fighters[uid]?.damage ?? 0,
          ranking: worldBossRanking(state).map((e, i) => ({ place: i + 1, name: ctx.name(e.uid), damage: e.damage, own: e.uid === uid })),
        }
      : null,
    marches: Object.values(ctx.store.attacks)
      .filter((a) => a.uid === uid)
      .map(({ id, arrivesAt, returnsAt, status, damage }) => ({ id, arrivesAt, returnsAt, status, damage })),
  };
}

/** Gespeicherten Stand wieder einlesen; Kaputtes wird verworfen. */
export function loadWorldBoss(raw: unknown): WorldBossStore {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<WorldBossStore>;
  const s = r.state;
  const valid = s && typeof s === 'object' && Number.isFinite(s.startsAt) && Number.isFinite(s.endsAt) && s.hp > 0 && s.cap >= 0 && s.fighters && typeof s.fighters === 'object';
  const attacks = Object.fromEntries(
    Object.entries(r.attacks ?? {}).filter(([, a]) => a && typeof a.uid === 'string' && Array.isArray(a.heroIds) && a.troops && Number.isFinite(a.returnsAt))
  );
  return { ...(valid ? { state: s } : {}), attacks };
}
