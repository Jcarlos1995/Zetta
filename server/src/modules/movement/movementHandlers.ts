/**
 * Handlers de movimiento: `enterWorld` (spawn) y `moveInput` (intención), más
 * la limpieza al desconectar (persistir posición y quitar la entidad).
 *
 * Frontera autoritativa (regla 7): el input del cliente es SOLO una dirección;
 * nunca una posición. Se ignoran los mensajes de conexiones no autenticadas.
 * La posición viva está en memoria (`ZoneState`); solo se escribe en la BD al
 * salir.
 */
import type { ClientConnection } from "../../network/connection.js";
import type { NetworkServer } from "../../network/server.js";
import type {
  EnterWorldResultPayload,
  MoveInputPayload,
  NetMessage,
} from "@shared/types/protocol.js";
import { findCharacterByAccountId, updateCharacterPosition }
  from "../auth/characterRepository.js";
import type { ZoneState } from "./zoneState.js";
import { SPAWN_X, SPAWN_Y } from "./constants.js";

// --- helpers ---------------------------------------------------------------

function sendEnterWorldResult(
  conn: ClientConnection,
  payload: EnterWorldResultPayload,
): void {
  const msg: NetMessage<EnterWorldResultPayload> = {
    type: "enterWorldResult",
    payload,
  };
  conn.send(msg);
}

/** Extrae un número finito de un valor desconocido; si no lo es, devuelve 0. */
function finiteOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Valida y normaliza el payload de moveInput a componentes numéricos. */
function parseMoveInput(payload: unknown): MoveInputPayload | null {
  if (typeof payload !== "object" || payload === null) return null;
  const p = payload as { dirX?: unknown; dirY?: unknown };
  return { dirX: finiteOrZero(p.dirX), dirY: finiteOrZero(p.dirY) };
}

// --- handlers --------------------------------------------------------------

async function handleEnterWorld(
  conn: ClientConnection,
  zone: ZoneState,
): Promise<void> {
  // Requiere conexión autenticada (auth ya pegó la identidad tras el login).
  if (!conn.accountId || !conn.characterId) {
    sendEnterWorldResult(conn, { success: false, error: "No autenticado" });
    return;
  }

  const character = await findCharacterByAccountId(conn.accountId);
  if (!character) {
    sendEnterWorldResult(conn, { success: false, error: "Sin personaje" });
    return;
  }

  // Personaje nuevo (nunca se movió): aparece en el punto de spawn. Si ya tiene
  // una posición guardada, retoma justo donde lo dejó.
  const isFreshCharacter = character.pos_x === 0 && character.pos_y === 0;
  const x = isFreshCharacter ? SPAWN_X : character.pos_x;
  const y = isFreshCharacter ? SPAWN_Y : character.pos_y;

  // `add` reemplaza si el characterId ya estaba (doble login: gana el nuevo).
  zone.add({
    characterId: character.id,
    name: character.name,
    conn,
    x,
    y,
    inputX: 0,
    inputY: 0,
    level: character.level,
    experience: Number(character.experience),
  });

  sendEnterWorldResult(conn, { success: true, you: character.id });
  // El primer worldSnapshot (con jugadores y mobs) llega en el próximo tick de
  // la simulación de zona (≤66 ms); no lo construimos aquí para no acoplar
  // `movement` al armado del snapshot combinado, que ahora vive en `world`.
  console.log(`[movement] ${character.name} entró a la zona (total: ${zone.size})`);
}

function handleMoveInput(
  conn: ClientConnection,
  message: NetMessage,
  zone: ZoneState,
): void {
  if (!conn.characterId) return; // no autenticado: se ignora
  const player = zone.get(conn.characterId);
  if (!player) return; // aún no hizo enterWorld: se ignora

  const input = parseMoveInput(message.payload);
  if (!input) return;
  player.inputX = input.dirX;
  player.inputY = input.dirY;
}

/**
 * Al cerrarse la conexión: persistir la posición y sacar al jugador de la zona.
 * Solo si el jugador presente pertenece a ESTA conexión (si fue reemplazado por
 * un login más nuevo, no tocamos al reemplazante).
 */
function handleDisconnect(conn: ClientConnection, zone: ZoneState): void {
  if (!conn.characterId) return;
  const player = zone.get(conn.characterId);
  if (!player || player.conn !== conn) return;

  zone.remove(conn.characterId);
  void updateCharacterPosition(player.characterId, player.x, player.y).catch(
    (err) => console.error("[movement] error al persistir posición:", err),
  );
  console.log(`[movement] ${player.name} salió de la zona (total: ${zone.size})`);
}

// --- registro --------------------------------------------------------------

export function registerMovementHandlers(net: NetworkServer, zone: ZoneState): void {
  net.router.register("enterWorld", (conn) => {
    void handleEnterWorld(conn, zone).catch((err) => {
      console.error("[movement] error en enterWorld:", err);
      sendEnterWorldResult(conn, { success: false, error: "Error interno" });
    });
  });

  net.router.register("moveInput", (conn, msg) => {
    handleMoveInput(conn, msg, zone);
  });

  net.onDisconnect((conn) => handleDisconnect(conn, zone));
}
