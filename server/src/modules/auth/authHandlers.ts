/**
 * Handlers de autenticación: register y login. Orquestan repositorios,
 * hashing y sesiones, y responden con `authResult`.
 *
 * Frontera autoritativa (regla 7): validamos todo input aquí; nunca confiamos
 * en el cliente. En login usamos el MISMO mensaje de error para "usuario no
 * existe" y "contraseña incorrecta", para no filtrar qué usuarios existen.
 */
import type { ClientConnection } from "../../network/connection.js";
import type { MessageRouter } from "../../network/router.js";
import type {
  AuthResultPayload,
  CharacterSnapshot,
  CredentialsPayload,
  NetMessage,
} from "@shared/types/protocol.js";
import { createAccount, findAccountByUsername } from "./accountRepository.js";
import {
  createCharacter,
  findCharacterByAccountId,
  type CharacterRow,
} from "./characterRepository.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { createSession } from "./sessions.js";

const MVP_CLASS = "guerrero";
const USERNAME_RE = /^[a-zA-Z0-9_]{3,16}$/;
const MIN_PASSWORD = 6;
const MAX_PASSWORD = 100;

// --- helpers ---------------------------------------------------------------

function sendAuthResult(conn: ClientConnection, payload: AuthResultPayload): void {
  const msg: NetMessage<AuthResultPayload> = { type: "authResult", payload };
  conn.send(msg);
}

/** Valida que el payload tenga username/password como strings. */
function parseCredentials(payload: unknown): CredentialsPayload | null {
  if (typeof payload !== "object" || payload === null) return null;
  const p = payload as { username?: unknown; password?: unknown };
  if (typeof p.username !== "string" || typeof p.password !== "string") {
    return null;
  }
  return { username: p.username, password: p.password };
}

/** true si el error es una violación de índice único de PostgreSQL. */
function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "23505"
  );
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

/** Crea la sesión, pega la identidad a la conexión y responde con éxito. */
async function establishSession(
  conn: ClientConnection,
  accountId: string,
  character: CharacterRow,
): Promise<void> {
  const token = await createSession({ accountId, characterId: character.id });
  conn.accountId = accountId; // la conexión deja de ser anónima
  conn.characterId = character.id;
  sendAuthResult(conn, {
    success: true,
    sessionToken: token,
    character: toSnapshot(character),
  });
  console.log(`[auth] ${conn.id} autenticado como ${character.name}`);
}

// --- handlers --------------------------------------------------------------

async function handleRegister(
  conn: ClientConnection,
  message: NetMessage,
): Promise<void> {
  const creds = parseCredentials(message.payload);
  if (
    !creds ||
    !USERNAME_RE.test(creds.username) ||
    creds.password.length < MIN_PASSWORD ||
    creds.password.length > MAX_PASSWORD
  ) {
    sendAuthResult(conn, {
      success: false,
      error: "Usuario o contraseña con formato inválido",
    });
    return;
  }

  if (await findAccountByUsername(creds.username)) {
    sendAuthResult(conn, { success: false, error: "El usuario ya existe" });
    return;
  }

  const passwordHash = await hashPassword(creds.password);

  let accountId: string;
  try {
    const account = await createAccount(creds.username, passwordHash);
    accountId = account.id;
  } catch (err) {
    // Carrera: otro registro con el mismo usuario ganó entre el check y aquí.
    if (isUniqueViolation(err)) {
      sendAuthResult(conn, { success: false, error: "El usuario ya existe" });
      return;
    }
    throw err;
  }

  // nombre del personaje = usuario en el MVP
  const character = await createCharacter(accountId, creds.username, MVP_CLASS);
  await establishSession(conn, accountId, character);
}

async function handleLogin(
  conn: ClientConnection,
  message: NetMessage,
): Promise<void> {
  const creds = parseCredentials(message.payload);
  if (!creds) {
    sendAuthResult(conn, { success: false, error: "Credenciales inválidas" });
    return;
  }

  const account = await findAccountByUsername(creds.username);
  // Mismo error para "no existe" y "contraseña mala": no filtramos usuarios.
  if (
    !account ||
    !(await verifyPassword(creds.password, account.password_hash))
  ) {
    sendAuthResult(conn, { success: false, error: "Credenciales inválidas" });
    return;
  }

  const character = await findCharacterByAccountId(account.id);
  if (!character) {
    sendAuthResult(conn, {
      success: false,
      error: "La cuenta no tiene personaje",
    });
    return;
  }

  await establishSession(conn, account.id, character);
}

// --- registro en el router -------------------------------------------------

/**
 * Los handlers del router son síncronos; envolvemos las promesas y capturamos
 * cualquier error para no dejar promesas sin manejar ni filtrar detalles
 * internos al cliente.
 */
export function registerAuthHandlers(router: MessageRouter): void {
  router.register("register", (conn, msg) => {
    void handleRegister(conn, msg).catch((err) => {
      console.error("[auth] error en register:", err);
      sendAuthResult(conn, { success: false, error: "Error interno del servidor" });
    });
  });

  router.register("login", (conn, msg) => {
    void handleLogin(conn, msg).catch((err) => {
      console.error("[auth] error en login:", err);
      sendAuthResult(conn, { success: false, error: "Error interno del servidor" });
    });
  });
}
