/**
 * Runden eines Kampfs gegen einen Dino, für den Kampfbericht und die Wiederholung.
 * Ausgang, Kraft und Verluste stehen vorher fest, hier entsteht daraus nur die Erzählung.
 * Dinojagd (Browser) und Erkundung (Server) benutzen beide diese Fassung.
 */
import type { DinoCombatRoundDTO } from './apiTypes.ts';

export interface HuntRoundHero { id: string; name: string; shortName: string; role: string; skillName: string }

export interface HuntRoundsInput {
  victory: boolean;
  /** Kraft des Trupps geteilt durch die Kraft des Dinos */
  ratio: number;
  squadPower: number;
  dinoPower: number;
  lostTotal: number;
  heroes: readonly HuntRoundHero[];
  counterRole: string;
  dinoName: string;
  strengths: readonly string[] | undefined;
  /** Schreibweise der Zahlen im Text */
  fmt: (n: number) => string;
}

const pct = (hp: number, max: number): number => Math.max(0, Math.round((hp / max) * 100));

export function buildHuntRounds(input: HuntRoundsInput): { rounds: DinoCombatRoundDTO[]; squadHpMax: number; dinoHpMax: number } {
  const { victory, ratio, lostTotal, heroes, counterRole, dinoName, fmt } = input;
  const strengths = input.strengths?.length ? input.strengths : ['Prankenhieb', 'Urzeit-Brüllen'];
  const squadHpMax = Math.max(400, Math.round(input.squadPower * 1.15));
  const dinoHpMax = Math.max(360, Math.round(input.dinoPower * 1.2));

  // Lebenskraft am Ende, passend zu Ausgang und Kräfteverhältnis
  const squadEndPct = victory
    ? Math.max(24, Math.min(96, Math.round(92 - Math.min(0.68, Math.max(0, 1.45 - ratio) * 0.72) * 100 - lostTotal * 2)))
    : Math.max(8, Math.min(20, 16 - Math.min(8, lostTotal)));
  const dinoEndPct = victory ? 0 : Math.max(18, Math.min(62, Math.round((1 - Math.min(0.82, ratio * 0.85)) * 100)));
  const squadFloorHp = Math.round((squadEndPct / 100) * squadHpMax);
  const dinoFloorHp = Math.round((dinoEndPct / 100) * dinoHpMax);

  // Der Trupp beginnt, dann geht es abwechselnd weiter. Bei einem Sieg gehört ihm auch die letzte Runde.
  const totalRounds = victory && ratio >= 1.45 ? 4 : 5;
  const squadTurn = (round: number): boolean => round % 2 === 1 || (victory && round === totalRounds);
  const squadTurns = Array.from({ length: totalRounds }, (_, i) => i + 1).filter(squadTurn).length;
  const dinoTurns = totalRounds - squadTurns;

  const rounds: DinoCombatRoundDTO[] = [];
  const tankHero = heroes.find((h) => h.role === 'Tank');
  let squadHp = squadHpMax;
  let dinoHp = dinoHpMax;
  let squadHits = 0;
  let dinoHits = 0;

  for (let round = 1; round <= totalRounds; round++) {
    if (squadTurn(round)) {
      squadHits++;
      const last = squadHits === squadTurns;
      const hero = heroes.length ? heroes[(squadHits - 1) % heroes.length] : null;
      const counters = hero?.role === counterRole;
      const share = last
        ? Math.max(40, dinoHp - dinoFloorHp)
        : Math.max(45, Math.round(((dinoHpMax - dinoFloorHp) / squadTurns) * (0.85 + Math.random() * 0.35)));
      const damage = Math.min(dinoHp, share);
      dinoHp -= damage;

      const isCrit = counters || (last && victory) || Math.random() < 0.34;
      const actorName = hero ? hero.name : 'Jagdtrupp';
      const actionName = hero ? (squadHits === 1 || isCrit ? hero.skillName : `${hero.role}-Vorstoß`) : 'Soldaten-Salve';
      const counterNote = counters ? ' (Konter-Bonus!)' : '';
      rounds.push({
        round,
        actorSide: 'squad',
        heroId: hero ? hero.id : null,
        actorName,
        actorRole: hero ? hero.role : 'Truppe',
        actionName,
        damage,
        isCrit,
        isShield: false,
        squadHp,
        dinoHp,
        squadHpPct: pct(squadHp, squadHpMax),
        dinoHpPct: pct(dinoHp, dinoHpMax),
        logText: last && victory
          ? `${actorName} setzt „${actionName}“ ein und bezwingt ${dinoName} mit ${fmt(damage)} Schaden!${counterNote}`
          : `${actorName} trifft mit „${actionName}“ für ${fmt(damage)} Schaden${isCrit ? ' — Kritischer Treffer!' : '.'}${counterNote}`,
      });
    } else {
      dinoHits++;
      const rawShare = dinoHits === dinoTurns
        ? Math.max(25, squadHp - squadFloorHp)
        : Math.max(30, Math.round(((squadHpMax - squadFloorHp) / dinoTurns) * (0.82 + Math.random() * 0.34)));
      const shield = tankHero && (dinoHits === 1 || Math.random() < 0.55) ? tankHero : null;
      const damage = Math.min(Math.max(15, squadHp - squadFloorHp), shield ? Math.round(rawShare * 0.82) : rawShare);
      squadHp = Math.max(squadFloorHp, squadHp - damage);

      const move = strengths[(dinoHits - 1) % strengths.length];
      const shieldText = shield ? ` ${shield.shortName} fängt den Stoß ab!` : '';
      rounds.push({
        round,
        actorSide: 'dino',
        heroId: shield ? shield.id : null,
        actorName: dinoName,
        actorRole: 'Dino',
        actionName: move,
        damage,
        isCrit: !shield && !victory,
        isShield: Boolean(shield),
        squadHp,
        dinoHp,
        squadHpPct: pct(squadHp, squadHpMax),
        dinoHpPct: pct(dinoHp, dinoHpMax),
        logText: `${dinoName} greift mit „${move}“ an (${fmt(damage)} Schaden).${shieldText}`,
      });
    }
  }
  return { rounds, squadHpMax, dinoHpMax };
}
