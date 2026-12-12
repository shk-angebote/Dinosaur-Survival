/**
 * Rally-Ziele legt der Server fest: Vom Browser zählt nur, welches Ziel gemeint ist. Stärke, Lebenspunkte und
 * Belohnung kommen aus der Boss-Liste oder aus dem Dino der gemeinsamen Welt. Reine Funktionen.
 */
import { DINO_SPECIES, getDinoCombatPower } from '../shared/dinoRules.ts';
import { WORLD_RALLY_TARGETS, type RallyTargetDTO } from '../shared/rallyEngine.ts';
import { BASE_DINOS } from '../shared/worldDinos.ts';
import type { DinoWorld } from './dinoWorld.ts';

/** Kennung, die der Browser für einen Dino auf der Karte bildet: map_<Dino>_lv<Stufe>. */
const MAP_TARGET = /^map_(.+)_lv\d{1,3}$/;

export function serverRallyTarget(requested: unknown, dinos: DinoWorld): RallyTargetDTO | null {
  const id = requested && typeof requested === 'object' ? (requested as { targetId?: unknown }).targetId : undefined;
  if (typeof id !== 'string') return null;
  const boss = WORLD_RALLY_TARGETS.find((t) => t.targetId === id);
  if (boss) return { ...boss, hpCurrent: boss.hpMax, rewardResources: { ...boss.rewardResources } };

  const dinoId = MAP_TARGET.exec(id)?.[1];
  const base = BASE_DINOS.find((d) => d.id === dinoId);
  if (!base || !Object.prototype.hasOwnProperty.call(dinos, base.id)) return null;
  const dino = dinos[base.id];
  const species = DINO_SPECIES.find((s) => s.id === dino.speciesId);
  if (!species) return null;
  const level = Math.max(1, Math.floor(dino.level));
  // Dieselben Formeln wie bisher im Browser (gameRuntime.js, "Rally auf Dino starten")
  const power = Math.max(250, Math.round(getDinoCombatPower(species, level) * 2.4));
  return {
    targetId: `map_${base.id}_lv${level}`,
    targetName: `${species.name} (Boss St. ${level})`,
    type: level >= 20 ? 'titan' : 'dino_boss',
    icon: species.id,
    x: Math.round((base.xPct / 100) * 1200),
    y: Math.round((base.yPct / 100) * 1200),
    level,
    power,
    hpMax: power * 5,
    hpCurrent: power * 5,
    rewardResources: { meat: 650 + level * 280, wood: 450 + level * 210, stone: 400 + level * 200, fur: 280 + level * 130 },
  };
}
