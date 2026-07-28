/**
 * Handlers de autenticación por WebSocket (la "puerta" del juego).
 *
 * Envoltorio fino: delega la lógica en authService (compartido con la web), y
 * añade lo que es propio de una conexión de juego: crear la sesión en Redis y
 * pegar la identidad a la ClientConnection. Responde con `authResult`.
 */
import type { ClientConnection } from "../../network/connection.js";
import type { MessageRouter } from "../../network/router.js";
import type {
  AuthResultPayload,
  CharacterSnapshot,
  NetMessage,
} from "@shared/types/protocol.js";
import { authenticate, registerAccount, type AuthResult } from "./authService.js";
import type { CharacterRow } from "./characterRepository.js";
import { createSession } from "./sessions.js";

function sendAuthResult(conn: ClientConnection, payload: AuthResultPayload): void {
  const msg: NetMessage<AuthResultPayload> = { type: "authResult", payload };
  conn.send(msg);
}

function toSnapshot(c: CharacterRow): CharacterSnapshot {
  return {
    id: c.id,
    name: c.name,
    class: c.class,
    level: c.level,
    experience: Number(c.experience),
    posX: c.pos_x,
    posY: c.pos_y,
    kripv: Number(c.kripv),
  };
}

/** Convierte el resultado del servicio en respuesta WS, creando sesión si ok. */
async function respond(conn: ClientConnection, result: AuthResult): Promise<void> {
  if (!result.ok) {
    sendAuthResult(conn, { success: false, error: result.error });
    return;
  }
  const token = await createSession({
    accountId: result.accountId,
    characterId: result.character.id,
  });
  conn.accountId = result.accountId; // la conexión deja de ser anónima
  conn.characterId = result.character.id;
  sendAuthResult(conn, {
    success: true,
    sessionToken: token,
    character: toSnapshot(result.character),
  });
  console.log(`[auth] ${conn.id} autenticado como ${result.character.name}`);
}

/** Extrae username/password (sin validar formato: eso lo hace authService). */
function creds(message: NetMessage): { username: unknown; password: unknown } {
  const p = message.payload as { username?: unknown; password?: unknown } | null;
  return { username: p?.username, password: p?.password };
}

export function registerAuthHandlers(router: MessageRouter): void {
  router.register("register", (conn, msg) => {
    const { username, password } = creds(msg);
    void registerAccount(username, password)
      .then((result) => respond(conn, result))
      .catch((err) => {
        console.error("[auth] error en register:", err);
        sendAuthResult(conn, { success: false, error: "Error interno del servidor" });
      });
  });

  router.register("login", (conn, msg) => {
    const { username, password } = creds(msg);
    void authenticate(username, password)
      .then((result) => respond(conn, result))
      .catch((err) => {
        console.error("[auth] error en login:", err);
        sendAuthResult(conn, { success: false, error: "Error interno del servidor" });
      });
  });
}
