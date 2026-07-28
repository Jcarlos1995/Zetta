/**
 * Lógica PURA de simulación de jugadores (sin timers ni red). La usa el tick de
 * la simulación de zona (`world/zoneSimulation.ts`), que es quien posee el game
 * loop y difunde el snapshot combinado.
 *
 * Antes esto vivía en `movement/gameLoop.ts` junto al `setInterval`. Se separó
 * al construir `world`: el loop ya no es "de movimiento" sino de toda la zona
 * (jugadores + mobs), así que subió a `world` y aquí quedan solo las funciones.
 *
 * El servidor es la ÚNICA autoridad sobre la posición (regla 7): el input del
 * cliente es solo una dirección; aquí se convierte en movimiento acotado.
 */
import type { PlayerSnapshot } from "@shared/types/protocol.js";
import type { ZoneState, PlayerState } from "./zoneState.js";
import { MOVE_SPEED, clampToZone } from "./constants.js";

/**
 * Normaliza la intención de input a magnitud máx. 1. Así, pida lo que pida el
 * cliente (incluso valores enormes), nunca se mueve más rápido que MOVE_SPEED.
 * Devuelve (0,0) si no hay input.
 */
function normalizedInput(player: PlayerState): { x: number; y: number } {
  const { inputX, inputY } = player;
  const mag = Math.hypot(inputX, inputY);
  if (mag === 0) return { x: 0, y: 0 };
  // Si la magnitud supera 1, la recortamos a 1 (dirección diagonal no da bonus).
  const scale = mag > 1 ? 1 / mag : 1;
  return { x: inputX * scale, y: inputY * scale };
}

/** Avanza la posición de un jugador un paso de `dtSeconds`. */
function integrate(player: PlayerState, dtSeconds: number): void {
  const dir = normalizedInput(player);
  if (dir.x === 0 && dir.y === 0) return; // quieto: nada que hacer
  player.x = clampToZone(player.x + dir.x * MOVE_SPEED * dtSeconds);
  player.y = clampToZone(player.y + dir.y * MOVE_SPEED * dtSeconds);
}

/** Integra la posición de TODOS los jugadores presentes en la zona. */
export function integratePlayers(zone: ZoneState, dtSeconds: number): void {
  for (const player of zone.values()) {
    integrate(player, dtSeconds);
  }
}

/** Vuelca a todos los jugadores presentes como PlayerSnapshot[] (para el snapshot). */
export function collectPlayerSnapshots(zone: ZoneState): PlayerSnapshot[] {
  const players: PlayerSnapshot[] = [];
  for (const p of zone.values()) {
    players.push({ characterId: p.characterId, name: p.name, x: p.x, y: p.y });
  }
  return players;
}
