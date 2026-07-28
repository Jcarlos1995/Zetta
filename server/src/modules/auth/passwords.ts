/**
 * Hash y verificación de contraseñas con scrypt (nativo de Node, sin
 * dependencias). Las contraseñas NUNCA se guardan en texto plano.
 *
 * Formato almacenado: `scrypt$<saltHex>$<hashHex>`. Cada contraseña usa un
 * salt aleatorio propio, así dos usuarios con la misma contraseña producen
 * hashes distintos.
 */
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

/** Genera el hash almacenable de una contraseña. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

/** Comprueba una contraseña contra su hash almacenado. */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) {
    return false; // formato desconocido
  }

  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");
  const derived = (await scryptAsync(password, salt, expected.length)) as Buffer;

  // Comparación en tiempo constante: no revela cuántos bytes coinciden.
  return (
    expected.length === derived.length && timingSafeEqual(expected, derived)
  );
}
