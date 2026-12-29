/**
 * Stall und Begleiter im Server-Buch. Zahlen und Formeln stehen in src/shared/companionRules.ts.
 * Der Server würfelt, zahlt und prüft selbst; aus dem Browser kommt nur, was der Spieler auswählt.
 */
import type { Reservation } from './economyGather.ts';
import type { EconomyCommandRequest, EconomyLedgerDTO, RecruitResultDTO } from '../shared/apiTypes.ts';
import {
  COMPANIONS, COMPANION_ITEMS, COMPANION_MAX_LEVEL, COMPANION_MAX_STARS, COMPANION_SKINS, DUPLICATE_FRAGMENTS, EXTRA_FROM_TIER, FRAGMENT_EXCHANGE, GEAR_IMPROVE_STABLE,
  GEAR_LEVEL_CAP, GEAR_REROLL_COST, GEAR_TIER_COST, RALLY_SUPPLY, RALLY_SUPPLY_DAILY, RALLY_SUPPLY_MIN_TROOPS, RECRUIT_PITY, SKILL_COOLDOWN_MS, STABLE_ID, STAR_FRAGMENTS, SURPLUS_FRAGMENTS, UNLOCK_FRAGMENTS,
  companionBonus, companionLevelCap, companionStarCap, companionLevelCost, dailyRation, gearLevelCost, gearTierCap, isCompanionId, isCompanionSkin, isCompanionSlot,
  rollCompanion, rollExtra, sanitizeCompanions, utcDay,
  type CompanionId, type CompanionMarchDTO, type CompanionsDTO, type GearTier, type Supply,
} from '../shared/companionRules.ts';

type Refusal = { ok: false; code: string; error: string };
const no = (code: string, error: string): Refusal => ({ ok: false, code, error });

export const stableLevel = (ledger: EconomyLedgerDTO | undefined): number => ledger?.buildings[STABLE_ID]?.level ?? 0;
export const hasStable = (ledger: EconomyLedgerDTO | undefined): boolean => stableLevel(ledger) >= 1;
/** Belohnung für den Stall; wer keinen hat, bekommt nichts. */
export const stableSupply = (ledger: EconomyLedgerDTO | undefined, supply: Record<string, number>): Record<string, number> => (hasStable(ledger) ? { ...supply } : {});
export function addItems(items: Record<string, number>, more: Record<string, number>): void {
  for (const [id, n] of Object.entries(more)) items[id] = (items[id] ?? 0) + n;
}

/**
 * Beute, die ohne Zutun des Spielers ankommt (Boss-Rallye). Sie wartet beim Stallmeister: Direkt in den Rucksack gelegt,
 * hielte der nächste Abgleich sie für ausgegeben, weil der Browser sie noch nicht kennt.
 */
export function addParcel(ledger: EconomyLedgerDTO, supply: Supply): void {
  if (!hasStable(ledger)) return;
  const c = ledger.companions ?? sanitizeCompanions(undefined);
  const parcel = { ...c.parcel };
  addItems(parcel as Record<string, number>, supply as Record<string, number>);
  ledger.companions = { ...c, parcel };
}

/** Begleiter, die gerade mit einem Trupp unterwegs sind. */
export function awayCompanions(ledger: EconomyLedgerDTO, reserved?: Partial<Reservation>): Set<CompanionId> {
  const w = ledger.world;
  const jobs = [...(w?.hunts ?? []), ...(w?.gathers ?? []), ...(w?.delves ?? [])];
  return new Set([...(reserved?.companionIds ?? []), ...jobs.flatMap((j) => (j.companion ? [j.companion.id] : []))]);
}

/** Wahl für einen Trupp. Ohne `companionId` zieht keiner mit. Verbraucht wird die Spezialfähigkeit erst mit `spendSkill`. */
export function chooseCompanion(
  ledger: EconomyLedgerDTO,
  req: { companionId?: unknown; companionSkill?: unknown },
  reserved: Reservation | undefined,
  nowMs: number
): { ok: true; companion?: CompanionMarchDTO } | Refusal {
  const id = req.companionId;
  if (id === undefined || id === null || id === '') return { ok: true };
  const c = ledger.companions;
  if (!isCompanionId(id) || !c?.pets[id].unlocked) return no('invalid_companion', 'Diesen Begleiter hast du nicht.');
  if (c.guard === id) return no('companion_guard', 'Dieser Begleiter bewacht gerade dein Dorf.');
  if (awayCompanions(ledger, reserved).has(id)) return no('companion_away', 'Dieser Begleiter ist schon unterwegs.');
  const skill = req.companionSkill === true;
  if (skill && c.pets[id].skillReadyAt > nowMs) return no('skill_resting', 'Die Spezialfähigkeit ruht noch.');
  return { ok: true, companion: { id, skill, bonus: companionBonus(id, c.pets[id], skill) } };
}

/** Der Trupp ist unterwegs: Die eingesetzte Spezialfähigkeit ruht. Ersetzt `companions`, statt es zu verändern (flache Kopien des Buchs bleiben sicher). */
export function spendSkill(ledger: EconomyLedgerDTO, companion: CompanionMarchDTO | undefined, nowMs: number): void {
  const c = ledger.companions;
  if (!c || !companion?.skill) return;
  const pet = { ...c.pets[companion.id], skillReadyAt: nowMs + SKILL_COOLDOWN_MS };
  ledger.companions = { ...c, pets: { ...c.pets, [companion.id]: pet } };
}

/** Begleiter, der das Dorf bewacht. Seine Spezialfähigkeit setzt er von selbst ein, sobald sie bereit ist. */
export function guardCompanion(ledger: EconomyLedgerDTO, nowMs: number, mayUseSkill = true): CompanionMarchDTO | undefined {
  const c = ledger.companions;
  if (!c?.guard) return undefined;
  const pet = c.pets[c.guard];
  const skill = mayUseSkill && pet.skillReadyAt <= nowMs;
  return { id: c.guard, skill, bonus: companionBonus(c.guard, pet, skill) };
}

/** Beute einer gewonnenen Boss-Rallye: nur mit echtem Trupp und höchstens fünfmal am Tag. */
export function addRallyParcel(ledger: EconomyLedgerDTO, soldiers: number, nowMs: number): void {
  if (!hasStable(ledger) || soldiers < RALLY_SUPPLY_MIN_TROOPS) return;
  const day = utcDay(nowMs);
  const wins = ledger.companions?.rallyDay === day ? ledger.companions.rallyWins ?? 0 : 0;
  if (wins >= RALLY_SUPPLY_DAILY) return;
  addParcel(ledger, RALLY_SUPPLY);
  ledger.companions = { ...ledger.companions!, rallyDay: day, rallyWins: wins + 1 };
}

type Done = { ok: true; recruits?: RecruitResultDTO[]; ration?: Record<string, number> };

/** Alle Befehle des Stalls. Prüft erst alles und verändert das Buch dann. */
export function runCompanionCommand(
  ledger: EconomyLedgerDTO,
  cmd: EconomyCommandRequest,
  nowMs: number,
  rand: () => number,
  reserved?: Reservation
): Done | Refusal {
  const stable = stableLevel(ledger);
  if (stable < 1) return no('no_stable', 'Baue zuerst den Stall.');
  const inv = ledger.inventory;
  if (!inv) return no('not_synced', 'Rucksack ist noch nicht abgeglichen.');
  const c: CompanionsDTO = (ledger.companions ??= sanitizeCompanions(undefined));
  const have = (id: string) => inv[id] ?? 0;
  const pay = (cost: Record<string, number>): boolean => {
    if (Object.entries(cost).some(([id, n]) => have(id) < n)) return false;
    for (const [id, n] of Object.entries(cost)) if (n > 0) inv[id] = have(id) - n;
    return true;
  };
  const I = COMPANION_ITEMS;

  if (cmd.type === 'companion_ration') {
    const day = utcDay(nowMs);
    if (c.rationDay >= day) return no('already_claimed', 'Die Tagesration hast du heute schon geholt.');
    c.rationDay = day;
    const ration = dailyRation(stable) as Record<string, number>;
    addItems(inv, ration);
    return { ok: true, ration };
  }

  if (cmd.type === 'companion_parcel') {
    if (!c.parcel) return no('no_parcel', 'Beim Stallmeister wartet gerade nichts.');
    const ration = c.parcel as Record<string, number>;
    delete c.parcel;
    addItems(inv, ration);
    return { ok: true, ration };
  }

  if (cmd.type === 'companion_exchange') {
    if (!pay({ [I.fragment]: FRAGMENT_EXCHANGE.fragments })) return no('no_fragments', 'Nicht genug Begleiterfragmente.');
    const ration = { [I.kit]: FRAGMENT_EXCHANGE.kits };
    addItems(inv, ration);
    return { ok: true, ration };
  }

  if (cmd.type === 'companion_recruit') {
    const count = cmd.count === 10 ? 10 : 1;
    if (!pay({ [I.ticket]: count })) return no('no_ticket', 'Nicht genug Rekrutierungsscheine.');
    const recruits: RecruitResultDTO[] = [];
    for (let i = 0; i < count; i++) {
      const id = rollCompanion(c.pity, rand);
      const { rarity } = COMPANIONS[id];
      c.pity = rarity === 4 ? 0 : Math.min(RECRUIT_PITY - 1, c.pity + 1);
      const pet = c.pets[id];
      const common = pet.stars >= COMPANION_MAX_STARS;
      const fragments = common ? SURPLUS_FRAGMENTS[rarity] : pet.unlocked ? DUPLICATE_FRAGMENTS[rarity] : 0;
      if (common) inv[I.fragment] = have(I.fragment) + fragments;
      else pet.fragments += fragments;
      pet.unlocked = true;
      recruits.push({ id, fragments, ...(common ? { common } : {}) });
    }
    return { ok: true, recruits };
  }

  if (cmd.type === 'companion_guard') {
    if (!cmd.companionId) {
      delete c.guard;
      return { ok: true };
    }
    const id = cmd.companionId;
    if (!isCompanionId(id) || !c.pets[id].unlocked) return no('invalid_companion', 'Diesen Begleiter hast du nicht.');
    if (awayCompanions(ledger, reserved).has(id)) return no('companion_away', 'Dieser Begleiter ist schon unterwegs.');
    c.guard = id;
    return { ok: true };
  }

  const id = cmd.companionId;
  if (!isCompanionId(id)) return no('invalid_companion', 'Diesen Begleiter gibt es nicht.');
  const pet = c.pets[id];
  /** Zuerst die eigenen Fragmente, dann die allgemeinen. */
  const payFragments = (n: number): boolean => {
    const own = Math.min(pet.fragments, n);
    if (!pay({ [I.fragment]: n - own })) return false;
    pet.fragments -= own;
    return true;
  };

  if (cmd.type === 'companion_unlock') {
    if (pet.unlocked) return no('already_unlocked', 'Diesen Begleiter hast du schon.');
    if (!payFragments(UNLOCK_FRAGMENTS[COMPANIONS[id].rarity])) return no('no_fragments', 'Nicht genug Begleiterfragmente.');
    pet.unlocked = true;
    return { ok: true };
  }
  if (!pet.unlocked) return no('invalid_companion', 'Diesen Begleiter hast du nicht.');

  if (cmd.type === 'companion_train') {
    const cap = companionLevelCap(stable);
    if (pet.level >= COMPANION_MAX_LEVEL) return no('max_level', 'Maximale Stufe erreicht.');
    if (pet.level >= cap) return no('stable_level', 'Dafür muss der Stall eine höhere Stufe haben.');
    const steps = Math.max(1, Math.min(COMPANION_MAX_LEVEL, Math.floor(Number(cmd.count) || 1)));
    for (let i = 0; i < steps && pet.level < cap; i++) {
      const cost = companionLevelCost(pet.level);
      if (!pay({ [I.food]: cost.food, [I.kit]: cost.kit })) {
        if (i === 0) return no('no_material', 'Nicht genug Futter oder Trainingsmaterial.');
        break;
      }
      pet.level += 1;
    }
    return { ok: true };
  }

  if (cmd.type === 'companion_star') {
    if (pet.stars >= COMPANION_MAX_STARS) return no('max_stars', 'Dieser Begleiter hat schon alle Sterne.');
    if (pet.stars >= companionStarCap(stable)) return no('stable_level', 'Dafür muss der Stall eine höhere Stufe haben.');
    if (!payFragments(STAR_FRAGMENTS[pet.stars])) return no('no_fragments', 'Nicht genug Begleiterfragmente.');
    pet.stars += 1;
    if (pet.stars >= COMPANION_MAX_STARS) {
      // Eigene Fragmente nützen nun nichts mehr: zwei werden ein allgemeines
      inv[I.fragment] = have(I.fragment) + Math.floor(pet.fragments / 2);
      pet.fragments = 0;
    }
    return { ok: true };
  }

  if (cmd.type === 'companion_skin') {
    const skin = cmd.itemId;
    if (!isCompanionSkin(skin) || COMPANION_SKINS[skin].stars > pet.stars) return no('skin_locked', 'Dieses Fell ist noch nicht freigeschaltet.');
    pet.skin = skin;
    return { ok: true };
  }

  const slot = cmd.slot;
  if (!isCompanionSlot(slot)) return no('invalid_slot', 'Diesen Ausrüstungsplatz gibt es nicht.');
  const gear = pet.gear[slot];
  const materials = (m: { leather: number; stone: number; essence: number }) => ({ [I.leather]: m.leather, [I.stone]: m.stone, [I.essence]: m.essence });
  const poor = no('no_material', 'Nicht genug Material.');

  if (cmd.type === 'companion_gear_craft') {
    const tier = (gear?.tier ?? 0) + 1;
    if (tier > 5) return no('max_tier', 'Besser geht es nicht: Dieses Teil ist schon rot.');
    if (tier > gearTierCap(stable)) return no('stable_level', 'Dafür muss der Stall eine höhere Stufe haben.');
    if (!pay(materials(GEAR_TIER_COST[tier as GearTier]))) return poor;
    pet.gear[slot] = { tier: tier as GearTier, level: gear?.level ?? 0, ...(gear?.extra ? { extra: gear.extra } : tier >= EXTRA_FROM_TIER ? { extra: rollExtra(pet.gear, rand) } : {}) };
    return { ok: true };
  }
  if (!gear) return no('no_gear', 'Stelle dieses Teil zuerst her.');

  if (cmd.type === 'companion_gear_improve') {
    if (stable < GEAR_IMPROVE_STABLE) return no('stable_level', 'Dafür muss der Stall eine höhere Stufe haben.');
    if (gear.level >= GEAR_LEVEL_CAP[gear.tier]) return no('max_level', 'Werte dieses Teil zuerst zur nächsten Farbe auf.');
    if (!pay(materials(gearLevelCost(gear.level)))) return poor;
    gear.level += 1;
    return { ok: true };
  }

  if (cmd.type === 'companion_gear_reroll') {
    if (gear.tier < EXTRA_FROM_TIER) return no('no_extra', 'Einen Zusatzwert gibt es erst ab Violett.');
    if (!pay(materials(GEAR_REROLL_COST))) return poor;
    gear.extra = rollExtra(pet.gear, rand);
    return { ok: true };
  }
  return no('unknown_command', 'Unbekannter Befehl.');
}
