/**
 * Enrutador de mensajes: mapea `type` -> handler.
 *
 * Los módulos de juego registran sus handlers aquí; el router no sabe nada de
 * combate, movimiento, etc. Esto mantiene los módulos desacoplados (regla 2):
 * el módulo `chat` no conoce al módulo `combat`, ambos solo conocen al router.
 */
import type { ClientConnection } from "./connection.js";
import type { NetMessage } from "@shared/types/protocol.js";

/** Un handler recibe la conexión de origen y el mensaje ya parseado. */
export type MessageHandler = (
  connection: ClientConnection,
  message: NetMessage,
) => void;

export class MessageRouter {
  private readonly handlers = new Map<string, MessageHandler>();

  /**
   * Registra el handler para un tipo de mensaje. Lanza si ya había uno, para
   * detectar temprano dos módulos peleándose por el mismo `type`.
   */
  register(type: string, handler: MessageHandler): void {
    if (this.handlers.has(type)) {
      throw new Error(`Ya existe un handler para el tipo de mensaje "${type}"`);
    }
    this.handlers.set(type, handler);
  }

  /** Despacha un mensaje entrante a su handler. Si no hay, lo ignora. */
  dispatch(connection: ClientConnection, message: NetMessage): void {
    const handler = this.handlers.get(message.type);
    if (!handler) {
      console.warn(`[router] mensaje sin handler: "${message.type}" (ignorado)`);
      return;
    }
    handler(connection, message);
  }
}
