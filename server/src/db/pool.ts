/**
 * Pool de conexiones a PostgreSQL.
 *
 * `pg` lee automáticamente PGHOST, PGPORT, PGDATABASE, PGUSER y PGPASSWORD del
 * entorno, así que no hace falta configurarlo aquí (los carga dotenv en
 * index.ts antes de importar este módulo). Un pool reutiliza conexiones en
 * vez de abrir una nueva por cada consulta.
 */
import { Pool } from "pg";

export const pool = new Pool();

// Un error en una conexión inactiva del pool no debe tumbar el proceso.
pool.on("error", (err) => {
  console.error("[db] error inesperado en el pool:", err.message);
});

/** Comprueba que la base de datos responde. Lanza si no hay conexión. */
export async function testConnection(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("SELECT 1");
  } finally {
    client.release();
  }
}
