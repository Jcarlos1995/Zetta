/**
 * Núcleo de autenticación, INDEPENDIENTE DEL TRANSPORTE.
 *
 * Aquí vive TODA la lógica y validación de registro/login (regla 7: en el
 * servidor). Lo consumen dos "puertas": el handler WebSocket del juego
 * (authHandlers.ts) y las rutas HTTP de la web (web/httpRoutes.ts). Así no se
 * duplica la lógica (reglas 2 y 6).
 *
 * NO crea sesión ni sabe de WebSocket/HTTP: devuelve un resultado plano. La
 * sesión (Redis) es responsabilidad de quien establece una conexión de juego.
 */
import { createAccount, findAccountByUsername } from "./accountRepository.js";
import {
  createCharacter,
  findCharacterByAccountId,
  type CharacterRow,
} from "./characterRepository.js";
import { hashPassword, verifyPassword } from "./passwords.js";

const MVP_CLASS = "guerrero";
const USERNAME_RE = /^[a-zA-Z0-9_]{3,16}$/;
const MIN_PASSWORD = 6;
const MAX_PASSWORD = 100;

export interface AuthOk {
  ok: true;
  accountId: string;
  character: CharacterRow;
}
export interface AuthErr {
  ok: false;
  error: string;
}
export type AuthResult = AuthOk | AuthErr;

/** Valida que usuario/contraseña sean strings. Devuelve null si no. */
function parseCredentials(
  username: unknown,
  password: unknown,
): { username: string; password: string } | null {
  if (typeof username !== "string" || typeof password !== "string") return null;
  return { username, password };
}

/** true si el error es una violación de índice único de PostgreSQL. */
function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "23505"
  );
}

/** Crea una cuenta nueva y su personaje Guerrero. */
export async function registerAccount(
  username: unknown,
  password: unknown,
): Promise<AuthResult> {
  const creds = parseCredentials(username, password);
  if (
    !creds ||
    !USERNAME_RE.test(creds.username) ||
    creds.password.length < MIN_PASSWORD ||
    creds.password.length > MAX_PASSWORD
  ) {
    return { ok: false, error: "Usuario o contraseña con formato inválido" };
  }

  if (await findAccountByUsername(creds.username)) {
    return { ok: false, error: "El usuario ya existe" };
  }

  const passwordHash = await hashPassword(creds.password);

  let accountId: string;
  try {
    const account = await createAccount(creds.username, passwordHash);
    accountId = account.id;
  } catch (err) {
    // Carrera: otro registro con el mismo usuario ganó entre el check y aquí.
    if (isUniqueViolation(err)) {
      return { ok: false, error: "El usuario ya existe" };
    }
    throw err;
  }

  // nombre del personaje = usuario en el MVP
  const character = await createCharacter(accountId, creds.username, MVP_CLASS);
  return { ok: true, accountId, character };
}

/** Verifica credenciales y carga el personaje. No crea sesión. */
export async function authenticate(
  username: unknown,
  password: unknown,
): Promise<AuthResult> {
  const creds = parseCredentials(username, password);
  if (!creds) {
    return { ok: false, error: "Credenciales inválidas" };
  }

  const account = await findAccountByUsername(creds.username);
  // Mismo error para "no existe" y "contraseña mala": no filtramos usuarios.
  if (
    !account ||
    !(await verifyPassword(creds.password, account.password_hash))
  ) {
    return { ok: false, error: "Credenciales inválidas" };
  }

  const character = await findCharacterByAccountId(account.id);
  if (!character) {
    return { ok: false, error: "La cuenta no tiene personaje" };
  }

  return { ok: true, accountId: account.id, character };
}
