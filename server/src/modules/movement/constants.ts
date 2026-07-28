/**
 * Parámetros de la zona y el movimiento. Todos son TUNEABLES: valores iniciales
 * para desarrollo local, se ajustarán con medición. Centralizados aquí para no
 * esparcir "números mágicos" por el loop y los handlers.
 */

/** Ticks por segundo del game loop (mvp_scope: ~15 Hz). */
export const TICK_HZ = 15;

/** Intervalo entre ticks en milisegundos (~66 ms). */
export const TICK_MS = 1000 / TICK_HZ;

/** Límites de la zona cuadrada (unidades de mundo, coordenadas continuas). */
export const ZONE_MIN = 0;
export const ZONE_MAX = 1000;

/** Velocidad de movimiento en unidades/segundo (igual para todos en el MVP). */
export const MOVE_SPEED = 200;

/** Punto de aparición para personajes nuevos (los que aún no se han movido). */
export const SPAWN_X = 500;
export const SPAWN_Y = 500;

/** Recorta un valor al rango [ZONE_MIN, ZONE_MAX]. */
export function clampToZone(value: number): number {
  if (value < ZONE_MIN) return ZONE_MIN;
  if (value > ZONE_MAX) return ZONE_MAX;
  return value;
}
