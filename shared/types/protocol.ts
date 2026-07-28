/**
 * FUENTE DE VERDAD DEL PROTOCOLO DE RED (cliente <-> servidor).
 *
 * El servidor (TypeScript) importa estos tipos directamente. El cliente
 * (Godot / GDScript) NO puede importar TypeScript, así que debe replicar
 * manualmente este contrato. Cualquier cambio aquí obliga a actualizar el
 * lado GDScript. Mantener ambos lados sincronizados es responsabilidad
 * explícita del desarrollador (ver CLAUDE.md, regla 6).
 *
 * Todavía NO define mensajes de módulos concretos: eso se irá añadiendo a
 * medida que diseñemos cada módulo (movimiento, combate, etc.). Por ahora
 * solo fija la ENVOLTURA común de todo mensaje.
 */

/** Identificador de tipo de mensaje. Se ampliará por módulo. */
export type MessageType = "echo";

/** Envoltura común: todo mensaje viaja como { type, payload }. */
export interface NetMessage<T = unknown> {
  type: MessageType;
  payload: T;
}
