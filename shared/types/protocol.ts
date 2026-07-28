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
export type ClientMessageType =
  | "register"
  | "login"
  | "enterWorld"
  | "moveInput"
  | "attack";

/** Mensajes que el SERVIDOR envía al CLIENTE. */
export type ServerMessageType =
  | "authResult"
  | "enterWorldResult"
  | "worldSnapshot"
  | "attackResult"
  | "combatEvent";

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

// ============================================================================
// Payloads — módulo movement
// ============================================================================

/**
 * `enterWorld` (cliente -> servidor): pide aparecer (spawn) en la zona única.
 * No lleva datos; la identidad ya vive en la conexión autenticada. Se usa un
 * objeto vacío para respetar la envoltura `{ type, payload }`.
 */
export type EnterWorldPayload = Record<string, never>;

/**
 * `moveInput` (cliente -> servidor): INTENCIÓN de movimiento, no posición.
 * Cada componente en [-1, 1]; el servidor normaliza (magnitud máx. 1) e integra
 * la posición él mismo. "Último gana": solo cuenta el más reciente por tick.
 */
export interface MoveInputPayload {
  dirX: number;
  dirY: number;
}

/** Vista de un jugador dentro de un snapshot de mundo. */
export interface PlayerSnapshot {
  characterId: string;
  name: string;
  x: number;
  y: number;
}

/** Vista de un mob (enemigo) dentro de un snapshot de mundo. Solo mobs VIVOS. */
export interface MobSnapshot {
  mobId: string;
  type: string;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  level: number;
}

/**
 * `worldSnapshot` (servidor -> cliente): estado autoritativo de la zona en un
 * tick. Se envía cada tick (~15 Hz). Contiene a TODOS los jugadores y mobs
 * vivos presentes; el cliente deduce altas y bajas (entradas, muertes, respawns)
 * comparando qué `characterId` / `mobId` aparecen o desaparecen entre snapshots.
 */
export interface WorldSnapshotPayload {
  tick: number;
  players: PlayerSnapshot[];
  mobs: MobSnapshot[];
}

/**
 * `enterWorldResult` (servidor -> cliente): confirma el spawn. `you` indica
 * cuál de los personajes del snapshot es el propio (para cámara / distinguirse).
 */
export interface EnterWorldResultPayload {
  success: boolean;
  /** Motivo del fallo (solo si success = false). */
  error?: string;
  /** characterId propio (solo si success = true). */
  you?: string;
}

// ============================================================================
// Payloads — módulo combat
// ============================================================================

/**
 * `attack` (cliente -> servidor): ataque básico sobre un mob. El cliente SOLO
 * elige el objetivo; el daño, el crítico y la XP los decide el servidor
 * (regla 7: todo el RNG es del servidor).
 */
export interface AttackPayload {
  targetMobId: string;
}

/**
 * `attackResult` (servidor -> cliente): respuesta directa al atacante. En caso
 * de fallo de validación (rango, cooldown, objetivo inválido) trae el motivo.
 */
export interface AttackResultPayload {
  success: boolean;
  /** Motivo del fallo (solo si success = false). */
  error?: string;
}

/**
 * `combatEvent` (servidor -> cliente): un golpe resuelto, difundido a TODA la
 * zona para que cada cliente muestre números de daño y feedback. Los campos
 * attackerLevel/attackerExperience reflejan la progresión tras el golpe (útiles
 * sobre todo para el propio atacante).
 */
export interface CombatEventPayload {
  /** characterId del atacante. */
  attackerId: string;
  mobId: string;
  damage: number;
  crit: boolean;
  killed: boolean;
  mobHpLeft: number;
  /** XP otorgada por este golpe (0 si el mob no murió). */
  xpGained: number;
  attackerLevel: number;
  attackerExperience: number;
}
