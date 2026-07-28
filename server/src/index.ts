/**
 * Punto de entrada del servidor autoritativo.
 *
 * Solo ENSAMBLA: conecta la infraestructura (PostgreSQL, Redis), crea el
 * servidor de red y registra los handlers de cada módulo. Nada de lógica de
 * juego aquí.
 *
 * IMPORTANTE (arquitectura): el servidor es la única autoridad sobre el estado
 * del mundo. El cliente solo envía inputs y renderiza lo que el servidor
 * responde. Todo el RNG (drops, encantamiento, daño) se calcula aquí.
 */
import "dotenv/config";
import { createNetworkServer } from "./network/server.js";
import { testConnection } from "./db/pool.js";
import { initSchema } from "./db/schema.js";
import { connectRedis } from "./cache/redis.js";
import { registerAuthHandlers } from "./modules/auth/authHandlers.js";
import { createHttpHandler } from "./web/httpRoutes.js";
import { ZoneState } from "./modules/movement/zoneState.js";
import { registerMovementHandlers } from "./modules/movement/movementHandlers.js";
import { startGameLoop } from "./modules/movement/gameLoop.js";

const PORT = Number(process.env.PORT ?? 8080);

async function main(): Promise<void> {
  // 1. Infraestructura: debe estar lista antes de aceptar jugadas.
  await testConnection();
  console.log("[db] conectado a PostgreSQL");
  await initSchema();

  await connectRedis();
  console.log("[cache] conectado a Redis");

  // 2. Red + módulos. El servidor sirve la web de registro (HTTP) y el juego
  // (WebSocket) en el mismo puerto.
  const net = createNetworkServer(PORT, createHttpHandler());
  registerAuthHandlers(net.router);

  // 3. Mundo en tiempo real: estado de la zona + handlers + game loop.
  const zone = new ZoneState();
  registerMovementHandlers(net, zone);
  startGameLoop(zone);
  console.log("[movement] game loop iniciado");
}

main().catch((err) => {
  console.error("[server] fallo al arrancar:", err);
  process.exit(1);
});
