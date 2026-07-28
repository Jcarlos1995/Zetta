/**
 * Punto de entrada del servidor autoritativo.
 *
 * Este archivo solo ENSAMBLA: crea el servidor de red, registra los handlers
 * de cada módulo y arranca. No debe contener lógica de juego.
 *
 * IMPORTANTE (arquitectura): el servidor es la única autoridad sobre el estado
 * del mundo. El cliente solo envía inputs y renderiza lo que el servidor
 * responde. Todo el RNG (drops, encantamiento, daño) se calcula aquí.
 */
import "dotenv/config";
import { createNetworkServer } from "./network/server.js";
import type {
  HelloPayload,
  NetMessage,
  WelcomePayload,
} from "@shared/types/protocol.js";

const PORT = Number(process.env.PORT ?? 8080);

const net = createNetworkServer(PORT);

// --------------------------------------------------------------------------
// Handler TEMPORAL del handshake (milestone 1 del módulo network).
// Valida el circuito completo de transporte sin lógica de juego. Se retirará
// cuando existan los módulos reales (auth registrará su propio handler).
// --------------------------------------------------------------------------
net.router.register("hello", (connection, message) => {
  const payload = message.payload as HelloPayload;
  console.log(
    `[hello] ${connection.id} clientVersion=${payload?.clientVersion ?? "?"}`,
  );

  const welcome: NetMessage<WelcomePayload> = {
    type: "welcome",
    payload: {
      connectionId: connection.id,
      serverTime: Date.now(),
    },
  };
  connection.send(welcome);
});
