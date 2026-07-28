/**
 * Funciones PURAS del combate: la fórmula de daño y la progresión de XP.
 * Sin red, sin estado, sin timers. El RNG se inyecta para poder forzar
 * críticos/variación en los tests; en producción se usa Math.random.
 *
 * Fórmula MVP (misma forma que la spec completa de Zetta):
 *   base   = max(1, ataque - defensa)         // mitigación, daño mínimo 1
 *   M_crit = (rand < CRIT_CHANCE) ? CRIT_MULT : 1.0
 *   V      = uniforme en [1-DAMAGE_VARIANCE, 1+DAMAGE_VARIANCE]
 *   D      = max(1, round(base * M_crit * V))
 */
import {
  CRIT_CHANCE,
  CRIT_MULT,
  DAMAGE_VARIANCE,
  MAX_LEVEL,
  xpToNext,
} from "./constants.js";

/** Fuente de aleatoriedad: devuelve un flotante en [0, 1). */
export type Rng = () => number;

export interface DamageRoll {
  damage: number;
  crit: boolean;
}

/** Tira el daño de un golpe. TODO el RNG ocurre aquí, en el servidor (regla 7). */
export function rollDamage(
  attack: number,
  defense: number,
  rng: Rng = Math.random,
): DamageRoll {
  const base = Math.max(1, attack - defense);
  const crit = rng() < CRIT_CHANCE;
  const mCrit = crit ? CRIT_MULT : 1.0;
  const v = 1 - DAMAGE_VARIANCE + rng() * (2 * DAMAGE_VARIANCE);
  const damage = Math.max(1, Math.round(base * mCrit * v));
  return { damage, crit };
}

export interface ProgressResult {
  level: number;
  experience: number;
  leveledUp: boolean;
}

/**
 * Aplica XP ganada a (nivel, experiencia) y resuelve subidas de nivel con la
 * curva xpToNext, respetando el cap. En el cap la XP deja de acumularse.
 */
export function applyExperience(
  level: number,
  experience: number,
  gained: number,
): ProgressResult {
  if (level >= MAX_LEVEL) {
    return { level, experience, leveledUp: false };
  }

  let newLevel = level;
  let exp = experience + gained;
  let leveledUp = false;

  while (newLevel < MAX_LEVEL && exp >= xpToNext(newLevel)) {
    exp -= xpToNext(newLevel);
    newLevel++;
    leveledUp = true;
  }

  // En el cap se congela la barra (no seguimos acumulando resto).
  if (newLevel >= MAX_LEVEL) exp = 0;

  return { level: newLevel, experience: exp, leveledUp };
}
