/**
 * Datos (no lógica) de los mobs del MVP: las plantillas de tipo y la lista fija
 * de puntos de spawn de la zona única.
 *
 * TODOS los números son BALANCE PROVISIONAL (placeholders tuneables). El MVP usa
 * 2 tipos, clasificación Normal, HP fijo, posiciones fijas y respawn por tiempo
 * (ver mvp_scope.md y docs/design/modulo_world.md). Cuando lleguen `combat` e
 * `inventory`, la plantilla se extenderá con daño/XP/tabla de drops.
 */

export interface MobTemplate {
  /** Identificador del tipo (lo usa el cliente para elegir el sprite). */
  type: string;
  /** Nombre visible. */
  name: string;
  level: number;
  /** Vida máxima (y con la que reaparece). */
  maxHp: number;
  /** Defensa física: se resta del ataque antes de aplicar daño (mínimo 1). */
  defense: number;
  /** XP que otorga al morir (la reparte `combat`). */
  xpReward: number;
  /** Milisegundos que tarda en revivir tras morir. */
  respawnMs: number;
}

/** Un punto fijo de la zona donde vive un mob de cierto tipo. */
export interface MobSpawn {
  /** Id estable del punto de spawn; se usa también como id del mob (1 por punto). */
  spawnId: string;
  template: MobTemplate;
  x: number;
  y: number;
}

// --- Plantillas de tipo (2 en el MVP) --------------------------------------

const SLIME: MobTemplate = {
  type: "slime",
  name: "Slime",
  level: 1,
  maxHp: 30,
  defense: 3,
  xpReward: 25,
  respawnMs: 5_000,
};

const LOBO: MobTemplate = {
  type: "lobo",
  name: "Lobo",
  level: 3,
  maxHp: 60,
  defense: 6,
  xpReward: 60,
  respawnMs: 8_000,
};

// --- Puntos de spawn de la zona (coordenadas dentro de 0..1000) ------------
// Repartidos lejos del punto de aparición del jugador (500,500) para que haya
// que caminar hasta ellos.

export const MOB_SPAWNS: MobSpawn[] = [
  { spawnId: "slime-1", template: SLIME, x: 300, y: 300 },
  { spawnId: "slime-2", template: SLIME, x: 700, y: 300 },
  { spawnId: "slime-3", template: SLIME, x: 300, y: 700 },
  { spawnId: "lobo-1", template: LOBO, x: 700, y: 700 },
  { spawnId: "lobo-2", template: LOBO, x: 500, y: 820 },
];
