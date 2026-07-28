/**
 * Creación del esquema. Para el MVP usamos CREATE TABLE IF NOT EXISTS al
 * arrancar, en vez de un sistema de migraciones formal (eso queda para más
 * adelante). Solo las tablas que necesita `auth`: accounts y characters.
 *
 * Tablas en plural para evitar `character`, que es palabra reservada en SQL.
 */
import { pool } from "./pool.js";

const DDL = `
CREATE TABLE IF NOT EXISTS accounts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      text NOT NULL,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS accounts_username_lower_idx
  ON accounts (lower(username));

CREATE TABLE IF NOT EXISTS characters (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name        text NOT NULL,
  class       text NOT NULL,
  level       int NOT NULL DEFAULT 1,
  experience  bigint NOT NULL DEFAULT 0,
  pos_x       real NOT NULL DEFAULT 0,
  pos_y       real NOT NULL DEFAULT 0,
  kripv       bigint NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS characters_name_lower_idx
  ON characters (lower(name));
`;

/** Crea las tablas si no existen. Idempotente: seguro llamarlo en cada arranque. */
export async function initSchema(): Promise<void> {
  await pool.query(DDL);
  console.log("[db] esquema verificado (accounts, characters)");
}
