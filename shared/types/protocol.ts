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
// Nombres de mensajes (se amplían módulo a módulo)
// ============================================================================

/** Mensajes que el CLIENTE envía al SERVIDOR. */
export type ClientMessageType = "register" | "login";

/** Mensajes que el SERVIDOR envía al CLIENTE. */
export type ServerMessageType = "authResult";

// ============================================================================
// Envoltura común: todo mensaje viaja como { type, payload }.
// ============================================================================

export interface NetMessage<T = unknown> {
  /** Discriminador: decide a qué handler va el mensaje. */
  type: string;
  /** Contenido específico del mensaje. */
  payload: T;
}

// ============================================================================
// Payloads — módulo auth
// ============================================================================

/** Credenciales compartidas por `register` y `login`. */
export interface CredentialsPayload {
  username: string;
  password: string;
}

export type RegisterPayload = CredentialsPayload;
export type LoginPayload = CredentialsPayload;

/** Vista del personaje que se envía al cliente tras autenticar. */
export interface CharacterSnapshot {
  id: string;
  name: string;
  class: string;
  level: number;
  experience: number;
  posX: number;
  posY: number;
  kripv: number;
}

/** `authResult` (servidor -> cliente): resultado de register o login. */
export interface AuthResultPayload {
  success: boolean;
  /** Motivo del fallo (solo si success = false). */
  error?: string;
  /** Token de sesión (solo si success = true). */
  sessionToken?: string;
  /** Personaje autenticado (solo si success = true). */
  character?: CharacterSnapshot;
}
