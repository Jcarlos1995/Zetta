/**
 * FUENTE DE VERDAD DEL PROTOCOLO DE RED (cliente <-> servidor).
 *
 * Este archivo contiene SOLO TIPOS (interfaces y uniones de literales). No
 * exporta ningún valor de runtime, así que cuando el servidor lo importa con
 * `import type { ... }`, la importación DESAPARECE al compilar: en ejecución
 * no hay ninguna resolución de la carpeta shared/. Por eso el alias @shared/*
 * es seguro (solo lo usa el chequeo de tipos de TypeScript).
 *
 * El cliente (Godot / GDScript) NO puede importar TypeScript: debe replicar
 * manualmente este contrato. Cualquier cambio aquí obliga a actualizar el
 * lado GDScript (CLAUDE.md, regla 6).
 */

// ============================================================================
// Nombres de mensajes
// Se amplían módulo a módulo. Añadir aquí cada nuevo `type` para tener typo
// safety en el resto del código.
// ============================================================================

/** Mensajes que el CLIENTE envía al SERVIDOR. */
export type ClientMessageType = "hello";

/** Mensajes que el SERVIDOR envía al CLIENTE. */
export type ServerMessageType = "welcome";

// ============================================================================
// Envoltura común
// Todo mensaje, en ambos sentidos, viaja como { type, payload }.
// ============================================================================

export interface NetMessage<T = unknown> {
  /** Discriminador: decide a qué handler va el mensaje. */
  type: string;
  /** Contenido específico del mensaje. */
  payload: T;
}

// ============================================================================
// Payloads por mensaje
// ============================================================================

/** `hello` (cliente -> servidor): saludo inicial tras conectar. */
export interface HelloPayload {
  /** Versión del cliente, para futuros chequeos de compatibilidad. */
  clientVersion: string;
}

/** `welcome` (servidor -> cliente): confirmación del handshake. */
export interface WelcomePayload {
  /** Id que el servidor asignó a esta conexión. */
  connectionId: string;
  /** Hora del servidor en epoch ms (útil luego para sincronización). */
  serverTime: number;
}
