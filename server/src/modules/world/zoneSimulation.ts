/**
 * Simulación de la zona: el game loop autoritativo (15 Hz) de TODA la zona.
 *
 * Sustituye al antiguo `movement/gameLoop.ts`. Cada tick orquesta a los módulos
 * que viven en la zona y difunde un único snapshot combinado:
 *   1. Integra la posición de los jugadores (lógica pura de `movement`).
 *   2. Revive los mobs cuyo respawn ya venció (`world`).
 *   3. Construye el snapshot { jugadores + mobs vivos } y lo envía a todos.
 *
 * Usa el `dt` real (tiempo desde el tick anterior), no un paso fijo: si
 * `setInterval` jitterea, la velocidad de juego no cambia. Cuando llegue
 * `combat`/IA, se engancha aquí, en el mismo tick, sin mover el loop.
 */
import type { NetMessage, WorldSnapshotPayload } from "@shared/types/protocol.js";
import type { ZoneState } from "../movement/zoneState.js";
import {
  integratePlayers,
  collectPlayerSnapshots,
} from "../movement/playerSimulation.js";
import { TICK_MS } from "../movement/constants.js";
import type { WorldState } from "./worldState.js";

/**
 * Arranca la simulación de zona. Devuelve una función para detenerla (útil en
 * tests o apagado ordenado). Se llama UNA vez desde `index.ts`.
 */
export function startZoneSimulation(zone: ZoneState, world: WorldState): () => void {
  let tick = 0;
  let lastAt = Date.now();

  const timer = setInterval(() => {
    const now = Date.now();
    const dtSeconds = (now - lastAt) / 1000;
    lastAt = now;
    tick++;

    // 1. Jugadores.  2. Mobs (respawn).
    integratePlayers(zone, dtSeconds);
    world.tickRespawns(now);

    // Zona sin jugadores: el loop sigue vivo, pero no hay a quién difundir.
    if (zone.size === 0) return;

    // 3. Snapshot combinado, una sola vez, y a cada jugador presente.
    const snapshot: NetMessage<WorldSnapshotPayload> = {
      type: "worldSnapshot",
      payload: {
        tick,
        players: collectPlayerSnapshots(zone),
        mobs: world.snapshots(),
      },
    };
    for (const p of zone.values()) {
      p.conn.send(snapshot);
    }
  }, TICK_MS);

  // No dejes que este timer impida que el proceso Node termine si hiciera falta.
  timer.unref?.();

  return () => clearInterval(timer);
}
