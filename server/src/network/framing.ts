/**
 * Framing: traducción entre texto crudo del socket y mensajes tipados.
 *
 * Regla de oro (servidor autoritativo): NUNCA confiar en lo que llega. Un
 * mensaje malformado se descarta devolviendo `null`; jamás debe tumbar el
 * servidor. La validación PROFUNDA (¿esta jugada es legal?) es de cada
 * módulo, no de aquí. Aquí solo validamos que el sobre esté bien formado.
 */
import type { NetMessage } from "@shared/types/protocol.js";

/**
 * Parsea texto entrante a un NetMessage. Devuelve `null` si el JSON es
 * inválido o no cumple la envoltura mínima { type: string, payload }.
 */
export function parseInbound(raw: string): NetMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null; // JSON inválido
  }

  if (typeof data !== "object" || data === null) {
    return null; // no es un objeto
  }

  const candidate = data as { type?: unknown; payload?: unknown };
  if (typeof candidate.type !== "string" || candidate.type.length === 0) {
    return null; // falta un `type` usable
  }

  // `payload` puede no venir; normalizamos a null para no arrastrar undefined.
  return { type: candidate.type, payload: candidate.payload ?? null };
}

/** Serializa un mensaje saliente a texto para enviarlo por el socket. */
export function serialize(message: NetMessage): string {
  return JSON.stringify(message);
}
