/**
 * Ensambla el servidor WebSocket con el registro y el enrutador, y conecta el
 * ciclo de vida de cada conexión. Devuelve las piezas para que `index.ts`
 * registre los handlers de los módulos.
 */
import { WebSocketServer } from "ws";
import { ClientConnection, ConnectionRegistry } from "./connection.js";
import { MessageRouter } from "./router.js";
import { parseInbound } from "./framing.js";

/** Callback invocado cuando una conexión se cierra (antes de quitarla del registro). */
export type DisconnectHandler = (connection: ClientConnection) => void;

export interface NetworkServer {
  registry: ConnectionRegistry;
  router: MessageRouter;
  wss: WebSocketServer;
  /**
   * Registra un callback de desconexión. Los módulos de juego (p. ej.
   * `movement`) lo usan para limpiar su estado (quitar la entidad, persistir).
   * La capa de red no sabe qué hace el callback: solo lo dispara.
   */
  onDisconnect(handler: DisconnectHandler): void;
}

export function createNetworkServer(port: number): NetworkServer {
  const registry = new ConnectionRegistry();
  const router = new MessageRouter();
  const wss = new WebSocketServer({ port });
  const disconnectHandlers: DisconnectHandler[] = [];

  wss.on("listening", () => {
    console.log(`[network] WebSocket escuchando en ws://localhost:${port}`);
  });

  wss.on("connection", (socket) => {
    const connection = new ClientConnection(socket);
    registry.add(connection);
    console.log(`[network] conexion abierta: ${connection.id} (total: ${registry.size})`);

    socket.on("message", (raw) => {
      const message = parseInbound(raw.toString());
      if (!message) {
        console.warn(`[network] mensaje malformado de ${connection.id} (descartado)`);
        return;
      }
      router.dispatch(connection, message);
    });

    socket.on("close", () => {
      // Primero avisamos a los módulos (para que persistan/limpien mientras la
      // conexión aún tiene su identidad), luego la quitamos del registro.
      for (const handler of disconnectHandlers) {
        try {
          handler(connection);
        } catch (err) {
          console.error(`[network] error en handler de desconexión:`, err);
        }
      }
      registry.remove(connection.id);
      console.log(`[network] conexion cerrada: ${connection.id} (total: ${registry.size})`);
    });

    socket.on("error", (err) => {
      console.error(`[network] error en ${connection.id}:`, err.message);
    });
  });

  return {
    registry,
    router,
    wss,
    onDisconnect(handler: DisconnectHandler): void {
      disconnectHandlers.push(handler);
    },
  };
}
