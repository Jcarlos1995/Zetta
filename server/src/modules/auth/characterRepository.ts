/**
 * Acceso a datos de la tabla `characters`. Por ahora solo lo que auth
 * necesita (crear al registrarse, cargar al loguear). Módulos futuros
 * (movement, combat) añadirán aquí sus consultas de actualización.
 *
 * Nota: `experience` y `kripv` son bigint; el driver pg los devuelve como
 * string para no perder precisión. La conversión a number se hace al armar
 * el snapshot (ver authHandlers), no aquí.
 */
import { pool } from "../../db/pool.js";

export interface CharacterRow {
  id: string;
  account_id: string;
  name: string;
  class: string;
  level: number;
  experience: string;
  pos_x: number;
  pos_y: number;
  kripv: string;
}

const COLUMNS =
  "id, account_id, name, class, level, experience, pos_x, pos_y, kripv";

/** Crea un personaje para una cuenta y devuelve la fila insertada. */
export async function createCharacter(
  accountId: string,
  name: string,
  characterClass: string,
): Promise<CharacterRow> {
  const res = await pool.query<CharacterRow>(
    `INSERT INTO characters (account_id, name, class) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
    [accountId, name, characterClass],
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error("createCharacter no devolvió fila");
  }
  return row;
}

/** Carga el personaje de una cuenta (1 por cuenta en el MVP). */
export async function findCharacterByAccountId(
  accountId: string,
): Promise<CharacterRow | null> {
  const res = await pool.query<CharacterRow>(
    `SELECT ${COLUMNS} FROM characters WHERE account_id = $1`,
    [accountId],
  );
  return res.rows[0] ?? null;
}

/**
 * Guarda nivel y experiencia. La usa `combat` cada vez que el jugador mata un
 * mob (evento poco frecuente: escritura directa, sin batching en el MVP).
 */
export async function updateCharacterProgress(
  characterId: string,
  level: number,
  experience: number,
): Promise<void> {
  await pool.query(
    `UPDATE characters SET level = $2, experience = $3 WHERE id = $1`,
    [characterId, level, experience],
  );
}

/**
 * Guarda la posición de un personaje. La usa `movement` al desconectar (y en
 * el autosave), NO cada tick: la posición viva está en memoria en el servidor.
 */
export async function updateCharacterPosition(
  characterId: string,
  x: number,
  y: number,
): Promise<void> {
  await pool.query(
    `UPDATE characters SET pos_x = $2, pos_y = $3 WHERE id = $1`,
    [characterId, x, y],
  );
}
