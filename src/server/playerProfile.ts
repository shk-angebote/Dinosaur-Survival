/**
 * Profil eines Spielers, wie es jeder sehen darf. Vom Begleiter nur Art und Fell: Stufe, Sterne und
 * Ausrüstung erfährt man nur durch Spähen oder im Kampfbericht.
 */
import type { AvatarDTO, EconomyLedgerDTO, PlayerProfileDTO } from '../shared/apiTypes.ts';
import { heroPower } from '../shared/combatPower.ts';
import { HERO_ROSTER } from '../shared/heroRules.ts';
import { playerPower } from '../shared/powerRules.ts';

/** Gewählter Profilheld. Ohne Wahl der stärkste, ohne freigeschalteten Helden keiner. */
export function profileHeroOf(ledger: Pick<EconomyLedgerDTO, 'heroes' | 'gear' | 'profileHero'>): string | null {
  const unlocked = Object.keys(HERO_ROSTER).filter((id) => ledger.heroes?.[id]?.unlocked);
  if (ledger.profileHero && unlocked.includes(ledger.profileHero)) return ledger.profileHero;
  let best: string | null = null;
  let bestPower = -1;
  for (const id of unlocked) {
    const power = heroPower(id, ledger.heroes?.[id], ledger.gear);
    if (power > bestPower) [best, bestPower] = [id, power];
  }
  return best;
}

export function buildPlayerProfile(input: {
  uid: string;
  name: string;
  /** Angezeigte Werte, falls es noch kein Wirtschaftsbuch gibt. */
  fallback: { power: number; bonfireLevel: number };
  ledger?: EconomyLedgerDTO;
  avatar?: AvatarDTO;
  alliance?: { tag: string; name: string } | null;
  world: string;
}): PlayerProfileDTO {
  const { ledger, alliance } = input;
  const active = ledger?.companions?.active;
  const pet = active ? ledger?.companions?.pets[active] : undefined;
  const stable = Number(ledger?.buildings?.stable?.level) || 0;
  return {
    uid: input.uid,
    name: input.name,
    power: ledger ? playerPower(ledger).total : input.fallback.power,
    bonfireLevel: ledger ? Math.max(1, Math.floor(Number(ledger.buildings?.bonfire?.level) || 1)) : input.fallback.bonfireLevel,
    alliance: alliance ? { tag: alliance.tag, name: alliance.name } : null,
    avatar: input.avatar ?? null,
    heroId: ledger ? profileHeroOf(ledger) : null,
    companion: active && pet?.unlocked && stable >= 1 ? { id: active, skin: pet.skin } : null,
    world: input.world,
  };
}
