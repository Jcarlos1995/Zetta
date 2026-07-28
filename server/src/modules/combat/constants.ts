/**
 * Parámetros del combate MVP. Todos son BALANCE PROVISIONAL (placeholders
 * tuneables). La versión completa (armas, encantamiento, precisión/evasión,
 * índice de crítico por stats) los sustituirá en Fase 1 sin cambiar la forma
 * de la fórmula (ver docs/design/modulo_combat.md).
 */

/** Alcance del ataque básico cuerpo a cuerpo, en unidades de mundo. */
export const ATTACK_RANGE = 80;

/** Tiempo mínimo entre ataques de un mismo jugador (anti-spam). */
export const ATTACK_COOLDOWN_MS = 800;

/** Probabilidad de golpe crítico (MVP: fija; luego dependerá de stats). */
export const CRIT_CHANCE = 0.1;

/** Multiplicador de daño en crítico (M_crit). */
export const CRIT_MULT = 1.5;

/** Variación aleatoria del daño: ±5% → V en [0.95, 1.05]. */
export const DAMAGE_VARIANCE = 0.05;

/** Cap de nivel del MVP (mvp_scope.md). Al llegar, la XP deja de acumularse. */
export const MAX_LEVEL = 10;

/**
 * Ataque físico del jugador en función del nivel. En el MVP no hay armas ni
 * stats: el ataque se deriva del nivel con una fórmula fija (nivel 1 → 13).
 */
export function attackForLevel(level: number): number {
  return 10 + level * 3;
}

/** XP necesaria para pasar del nivel `level` al siguiente (curva placeholder). */
export function xpToNext(level: number): number {
  return level * 100;
}
