/**
 * Sesiones en Redis. Al loguear se guarda un token -> identidad, con TTL.
 * Sirve para reconectar sin volver a introducir la contraseña.
 */
import { randomUUID } from "node:crypto";
import { redis } from "../../cache/redis.js";

const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 horas
const keyFor = (token: string): string => `session:${token}`;

export interface SessionData {
  accountId: string;
  characterId: string;
}

/** Crea una sesión y devuelve su token. */
export async function createSession(data: SessionData): Promise<string> {
  const token = randomUUID();
  await redis.set(keyFor(token), JSON.stringify(data), {
    EX: SESSION_TTL_SECONDS,
  });
  return token;
}

/** Recupera la identidad asociada a un token, o null si no existe/expiró. */
export async function getSession(token: string): Promise<SessionData | null> {
  const raw = await redis.get(keyFor(token));
  return raw ? (JSON.parse(raw) as SessionData) : null;
}

/** Elimina una sesión (logout). */
export async function deleteSession(token: string): Promise<void> {
  await redis.del(keyFor(token));
}
