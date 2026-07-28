/**
 * El game loop autoritativo: el corazón del tiempo real.
 *
 * Cada tick (~15 Hz) hace dos cosas:
 *   1. INTEGRA la posición de cada jugador a partir de su última intención de
 *      input (dirección), a velocidad fija y recortando a la zona.
 *   2. DIFUNDE un `worldSnapshot` con las posiciones de todos a cada jugador.
 *
 * La integración usa el `dt` real (tiempo transcurrido desde el tick anterior),
 * no un paso fijo: si `setInterval` jitterea, la velocidad de juego no cambia.
 *
 * El servidor es la ÚNICA autoridad sobre la posición (regla 7): el input del
 * cliente es solo una dirección; aquí se convierte en movimiento acotado.
 */
import type {
  NetMessage,
  PlayerSnapshot,
  WorldSnapshotPayload,
} from "@shared/types/protocol.js";
import type { ZoneState, PlayerState } from "./zoneState.js";
import { MOVE_SPEED, TICK_MS, clampToZone } from "./constants.js";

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

/**
 * Construye el mensaje `worldSnapshot` con TODOS los jugadores presentes. Lo
 * usa el loop cada tick y también el handler de `enterWorld` para el snapshot
 * inicial que recibe quien acaba de aparecer.
 */
export function buildWorldSnapshot(
  zone: ZoneState,
  tick: number,
): NetMessage<WorldSnapshotPayload> {
  const players: PlayerSnapshot[] = [];
  for (const p of zone.values()) {
    players.push({ characterId: p.characterId, name: p.name, x: p.x, y: p.y });
  }
  return { type: "worldSnapshot", payload: { tick, players } };
}

/**
 * Arranca el game loop. Devuelve una función para detenerlo (útil en tests o
 * apagado ordenado). Se llama UNA vez desde `index.ts`.
 */
export function startGameLoop(zone: ZoneState): () => void {
  let tick = 0;
  let lastAt = Date.now();

  const timer = setInterval(() => {
    const now = Date.now();
    const dtSeconds = (now - lastAt) / 1000;
    lastAt = now;
    tick++;

    // 1. Integrar el movimiento de todos.
    for (const player of zone.values()) {
      integrate(player, dtSeconds);
    }

    // Zona vacía: el loop sigue vivo, pero no hay a quién difundir.
    if (zone.size === 0) return;

    // 2. Construir el snapshot completo una sola vez y difundirlo a todos.
    const snapshot = buildWorldSnapshot(zone, tick);
    for (const p of zone.values()) {
      p.conn.send(snapshot);
    }
  }, TICK_MS);

  // No dejes que este timer impida que el proceso Node termine si hiciera falta.
  timer.unref?.();

  return () => clearInterval(timer);
}
