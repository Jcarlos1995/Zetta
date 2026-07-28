/**
 * Estado en memoria de la zona única del MVP: quién está dentro y dónde.
 *
 * Este es el PRIMER "mundo vivo" del servidor. La posición autoritativa vive
 * aquí, en RAM (no en la BD): se carga al hacer spawn y se persiste al salir.
 * Cuando se construya el módulo `world` (mobs, loot), extenderá o absorberá
 * este almacén; por ahora solo jugadores.
 *
 * Se indexa por `characterId` (id estable y persistido, lo que ve el cliente),
 * no por id de conexión (que cambia en cada reconexión).
 */
import type { ClientConnection } from "../../network/connection.js";

export interface PlayerState {
  /** Id estable del personaje (lo que ve el cliente y lo que se persiste). */
  characterId: string;
  /** Nombre a mostrar sobre el personaje. */
  name: string;
  /** Conexión a la que enviarle su copia de cada snapshot. */
  conn: ClientConnection;
  /** Posición autoritativa actual. */
  x: number;
  y: number;
  /** Última intención de movimiento recibida (se aplica en cada tick). */
  inputX: number;
  inputY: number;
  /** Progresión en vivo (la actualiza `combat` al matar; se persiste al matar). */
  level: number;
  experience: number;
}

/** Jugadores actualmente presentes en la zona. */
export class ZoneState {
  private readonly players = new Map<string, PlayerState>();

  /** Añade (o reemplaza) un jugador. Si el characterId ya estaba, gana el nuevo. */
  add(player: PlayerState): void {
    this.players.set(player.characterId, player);
  }

  remove(characterId: string): void {
    this.players.delete(characterId);
  }

  get(characterId: string): PlayerState | undefined {
    return this.players.get(characterId);
  }

  has(characterId: string): boolean {
    return this.players.has(characterId);
  }

  /** Todos los jugadores presentes (para integrar y difundir). */
  values(): IterableIterator<PlayerState> {
    return this.players.values();
  }

  get size(): number {
    return this.players.size;
  }
}
