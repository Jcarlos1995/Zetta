/**
 * Cliente Redis (usado para sesiones y, más adelante, estado volátil).
 * El cliente v4 hay que conectarlo explícitamente con connect().
 */
import { createClient } from "redis";

export const redis = createClient({
  url: process.env.REDIS_URL ?? "redis://localhost:6379",
});

redis.on("error", (err) => {
  console.error("[cache] error de Redis:", err.message);
});

/** Abre la conexión con Redis si aún no está abierta. */
export async function connectRedis(): Promise<void> {
  if (!redis.isOpen) {
    await redis.connect();
  }
}
