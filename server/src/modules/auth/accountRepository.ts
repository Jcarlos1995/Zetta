/**
 * Acceso a datos de la tabla `accounts`. Aquí vive TODO el SQL de cuentas;
 * el resto del módulo trabaja con estas funciones, no con consultas sueltas.
 */
import { pool } from "../../db/pool.js";

export interface AccountRow {
  id: string;
  username: string;
  password_hash: string;
}

/** Busca una cuenta por nombre de usuario (sin distinguir mayúsculas). */
export async function findAccountByUsername(
  username: string,
): Promise<AccountRow | null> {
  const res = await pool.query<AccountRow>(
    "SELECT id, username, password_hash FROM accounts WHERE lower(username) = lower($1)",
    [username],
  );
  return res.rows[0] ?? null;
}

/** Crea una cuenta y devuelve la fila insertada. */
export async function createAccount(
  username: string,
  passwordHash: string,
): Promise<AccountRow> {
  const res = await pool.query<AccountRow>(
    "INSERT INTO accounts (username, password_hash) VALUES ($1, $2) RETURNING id, username, password_hash",
    [username, passwordHash],
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error("createAccount no devolvió fila");
  }
  return row;
}
