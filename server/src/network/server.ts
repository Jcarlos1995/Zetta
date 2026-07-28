/**
 * Ensambla el servidor sobre un http.Server: engancha el WebSocketServer (el
 * juego) y opcionalmente un manejador de peticiones HTTP (la web de registro).
 * Ambos conviven en el MISMO puerto: las peticiones normales van al manejador
 * HTTP; las de upgrade, a ws. Devuelve las piezas para que `index.ts` registre
 * los handlers de los módulos.
 */
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { WebSocketServer } from "ws";
import { ClientConnection, ConnectionRegistry } from "./connection.js";
import { MessageRouter } from "./router.js";
import { parseInbound } from "./framing.js";

export interface NetworkServer {
  registry: ConnectionRegistry;
  router: MessageRouter;
  wss: WebSocketServer;
  httpServer: Server;
}

export function createNetworkServer(
  port: number,
  onHttpRequest?: (req: IncomingMessage, res: ServerResponse) => void,
): NetworkServer {
  const registry = new ConnectionRegistry();
  const router = new MessageRouter();

  const httpServer = createServer((req, res) => {
    if (onHttpRequest) {
      onHttpRequest(req, res);
    } else {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No encontrado");
    }
  });

  const wss = new WebSocketServer({ server: httpServer });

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
      registry.remove(connection.id);
      console.log(`[network] conexion cerrada: ${connection.id} (total: ${registry.size})`);
    });

    socket.on("error", (err) => {
      console.error(`[network] error en ${connection.id}:`, err.message);
    });
  });

  httpServer.listen(port, () => {
    console.log(
      `[network] escuchando en http://localhost:${port} (web) y ws://localhost:${port} (juego)`,
    );
  });

  return { registry, router, wss, httpServer };
}
