/** Bausteine für Tests am Server-Buch. */
import type { EconomyLedgerDTO, HuntJobDTO, TroopKey } from '../../src/shared/apiTypes.ts';

/** Buch mit einem laufenden Jagdtrupp: Diese Helden und Soldaten sind gerade unterwegs. */
export function withHunt(ledger: EconomyLedgerDTO, nowMs: number, troops: Partial<Record<TroopKey, number>>, heroIds: string[] = []): EconomyLedgerDTO {
  const none = { slinger: 0, clubman: 0, dinorider: 0 };
  const hunt: HuntJobDTO = {
    id: 'march_test', dinoId: 'dino_1', speciesId: 'compys', dinoLevel: 1, heroIds, troops: { ...none, ...troops }, squadPower: 1, dinoPower: 1, victory: false,
    losses: none, resources: {}, items: {}, xp: 0, startedAt: nowMs, arriveAt: nowMs + 60_000, returnAt: nowMs + 120_000,
  };
  return { ...ledger, world: { stamina: 0, staminaAt: nowMs, supplySlot: 0, gathers: [], ...ledger.world, hunts: [hunt] } as EconomyLedgerDTO['world'] };
}
