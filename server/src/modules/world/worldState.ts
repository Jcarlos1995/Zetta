/**
 * Estado autoritativo y VOLÁTIL de los mobs de la zona (en memoria, no en BD).
 *
 * Guarda el HP y la vida/muerte de cada mob. `combat` (futuro) llamará a
 * `damageMob` para aplicarle daño; aquí se decide muerte y se programa el
 * respawn. El respawn efectivo lo dispara el tick de la simulación de zona
 * llamando a `tickRespawns`. El cliente solo renderiza lo que llega en el
 * snapshot: nunca decide HP ni muerte (regla 7).
 *
 * Los mobs muertos SIGUEN en el mapa (para poder revivirlos) pero se marcan
 * `alive = false` y se omiten del snapshot.
 */
import type { MobSnapshot } from "@shared/types/protocol.js";
import { MOB_SPAWNS, type MobSpawn } from "./mobTypes.js";

export interface MobState {
  /** Id estable de esta instancia (= spawnId; 1 mob por punto de spawn). */
  mobId: string;
  spawn: MobSpawn;
  x: number;
  y: number;
  hp: number;
  alive: boolean;
  /** Epoch ms en que debe revivir (solo si está muerto). */
  respawnAt: number | null;
}

/** Resultado de aplicar daño a un mob. */
export interface DamageResult {
  /** false si el mob no existe o ya estaba muerto (el golpe no cuenta). */
  hit: boolean;
  /** true si este golpe lo mató. */
  killed: boolean;
  hpLeft: number;
}

export class WorldState {
  private readonly mobs = new Map<string, MobState>();

  /** Puebla la zona con un mob vivo por cada punto de spawn. */
  constructor(spawns: MobSpawn[] = MOB_SPAWNS) {
    for (const spawn of spawns) {
      this.mobs.set(spawn.spawnId, {
        mobId: spawn.spawnId,
        spawn,
        x: spawn.x,
        y: spawn.y,
        hp: spawn.template.maxHp,
        alive: true,
        respawnAt: null,
      });
    }
  }

  /**
   * Lectura del estado de un mob (posición, plantilla, vida). La usa `combat`
   * para validar rango y leer defensa/XP. NO modificar el estado devuelto desde
   * fuera: el daño entra solo por `damageMob`.
   */
  get(mobId: string): MobState | undefined {
    return this.mobs.get(mobId);
  }

  /**
   * Aplica `amount` de daño a un mob. Lo llamará `combat` con la cantidad ya
   * calculada en el servidor. Si el HP llega a 0, marca muerte y agenda respawn.
   */
  damageMob(mobId: string, amount: number): DamageResult {
    const mob = this.mobs.get(mobId);
    if (!mob || !mob.alive) return { hit: false, killed: false, hpLeft: 0 };

    mob.hp = Math.max(0, mob.hp - amount);
    if (mob.hp === 0) {
      mob.alive = false;
      mob.respawnAt = Date.now() + mob.spawn.template.respawnMs;
      return { hit: true, killed: true, hpLeft: 0 };
    }
    return { hit: true, killed: false, hpLeft: mob.hp };
  }

  /** Revive los mobs muertos cuyo tiempo de respawn ya pasó. Lo llama el tick. */
  tickRespawns(now: number): void {
    for (const mob of this.mobs.values()) {
      if (!mob.alive && mob.respawnAt !== null && now >= mob.respawnAt) {
        mob.hp = mob.spawn.template.maxHp;
        mob.alive = true;
        mob.respawnAt = null;
      }
    }
  }

  /** Snapshot de los mobs VIVOS (para difundir a los clientes). */
  snapshots(): MobSnapshot[] {
    const out: MobSnapshot[] = [];
    for (const mob of this.mobs.values()) {
      if (!mob.alive) continue;
      out.push({
        mobId: mob.mobId,
        type: mob.spawn.template.type,
        name: mob.spawn.template.name,
        x: mob.x,
        y: mob.y,
        hp: mob.hp,
        maxHp: mob.spawn.template.maxHp,
        level: mob.spawn.template.level,
      });
    }
    return out;
  }

  /** Número total de mobs (vivos o muertos). Útil para logs/tests. */
  get total(): number {
    return this.mobs.size;
  }
}
