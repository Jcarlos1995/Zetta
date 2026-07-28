/**
 * Modelo de una conexión y el registro de todas las conexiones activas.
 *
 * ClientConnection envuelve un socket `ws` y le da identidad. Antes del login
 * la conexión es ANÓNIMA (solo `id`); el módulo `auth` rellenará luego
 * `accountId` / `characterId`. La capa de red no gestiona identidad, solo la
 * transporta.
 */
import { randomUUID } from "node:crypto";
import { WebSocket } from "ws";
import type { NetMessage } from "@shared/types/protocol.js";
import { serialize } from "./framing.js";

export class ClientConnection {
  /** Id único de esta conexión (estable mientras dure la conexión). */
  readonly id: string;
  private readonly socket: WebSocket;

  /** Identidad, rellenada por `auth` tras el login. `null` = anónima. */
  accountId: string | null = null;
  characterId: string | null = null;

  constructor(socket: WebSocket) {
    this.id = randomUUID();
    this.socket = socket;
  }

  /** Envía un mensaje a este cliente (si el socket sigue abierto). */
  send(message: NetMessage): void {
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(serialize(message));
    }
  }
}

/** Registro central de conexiones activas. Una sola instancia por servidor. */
export class ConnectionRegistry {
  private readonly connections = new Map<string, ClientConnection>();

  add(connection: ClientConnection): void {
    this.connections.set(connection.id, connection);
  }

  remove(id: string): void {
    this.connections.delete(id);
  }

  get(id: string): ClientConnection | undefined {
    return this.connections.get(id);
  }

  /** Número de conexiones activas. */
  get size(): number {
    return this.connections.size;
  }

  /** Difunde un mensaje a TODAS las conexiones activas. */
  broadcast(message: NetMessage): void {
    for (const connection of this.connections.values()) {
      connection.send(message);
    }
  }
}
