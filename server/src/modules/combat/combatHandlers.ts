/**
 * Handler de combate: el mensaje `attack` (ataque básico sobre un mob).
 *
 * Frontera autoritativa (regla 7): el cliente SOLO elige el objetivo. Rango,
 * cooldown, daño, crítico, variación y XP se validan/calculan aquí, contra el
 * estado del servidor (posiciones de zone/world). world guarda el HP del mob;
 * combat calcula cuánto daño entra.
 *
 * Al matar: XP por golpe final (last-hit; "mayor daño" se difiere a Fase 1),
 * subida de nivel con curva y cap, y persistencia inmediata en Postgres
 * (matar es poco frecuente; no hace falta batching).
 */
import type { ClientConnection } from "../../network/connection.js";
import type { NetworkServer } from "../../network/server.js";
import type {
  AttackResultPayload,
  CombatEventPayload,
  NetMessage,
} from "@shared/types/protocol.js";
import type { ZoneState } from "../movement/zoneState.js";
import type { WorldState } from "../world/worldState.js";
import { updateCharacterProgress } from "../auth/characterRepository.js";
import { ATTACK_COOLDOWN_MS, ATTACK_RANGE, attackForLevel } from "./constants.js";
import { applyExperience, rollDamage } from "./combatMath.js";

// --- helpers ---------------------------------------------------------------

function sendAttackResult(conn: ClientConnection, payload: AttackResultPayload): void {
  const msg: NetMessage<AttackResultPayload> = { type: "attackResult", payload };
  conn.send(msg);
}

/** Valida que el payload tenga un targetMobId string. */
function parseTarget(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const p = payload as { targetMobId?: unknown };
  return typeof p.targetMobId === "string" ? p.targetMobId : null;
}

// --- registro --------------------------------------------------------------

export function registerCombatHandlers(
  net: NetworkServer,
  zone: ZoneState,
  world: WorldState,
): void {
  /** Último ataque de cada personaje (cooldown). Propio de combat. */
  const lastAttackAt = new Map<string, number>();

  net.router.register("attack", (conn, msg) => {
    // 1. Autenticado y presente en la zona.
    if (!conn.characterId) return; // anónimo: se ignora sin respuesta
    const player = zone.get(conn.characterId);
    if (!player || player.conn !== conn) {
      sendAttackResult(conn, { success: false, error: "No estás en el mundo" });
      return;
    }

    const targetMobId = parseTarget(msg.payload);
    if (!targetMobId) {
      sendAttackResult(conn, { success: false, error: "Objetivo inválido" });
      return;
    }

    // 2. Cooldown (anti-spam): el servidor decide cuándo puedes volver a pegar.
    const now = Date.now();
    const last = lastAttackAt.get(player.characterId) ?? 0;
    if (now - last < ATTACK_COOLDOWN_MS) {
      sendAttackResult(conn, { success: false, error: "Ataque en enfriamiento" });
      return;
    }

    // 3. El mob existe y está vivo.
    const mob = world.get(targetMobId);
    if (!mob || !mob.alive) {
      sendAttackResult(conn, { success: false, error: "Objetivo no válido" });
      return;
    }

    // 4. Rango, contra las posiciones autoritativas del servidor.
    const dist = Math.hypot(player.x - mob.x, player.y - mob.y);
    if (dist > ATTACK_RANGE) {
      sendAttackResult(conn, { success: false, error: "Fuera de rango" });
      return;
    }

    // 5. Tirada de daño (RNG del servidor) y aplicación vía world.
    lastAttackAt.set(player.characterId, now);
    const roll = rollDamage(attackForLevel(player.level), mob.spawn.template.defense);
    const result = world.damageMob(targetMobId, roll.damage);
    if (!result.hit) {
      // Carrera improbable (murió entre el check y el golpe): objetivo ya no vale.
      sendAttackResult(conn, { success: false, error: "Objetivo no válido" });
      return;
    }

    // 6. XP y nivel si lo mató (last-hit), con persistencia inmediata.
    let xpGained = 0;
    if (result.killed) {
      xpGained = mob.spawn.template.xpReward;
      const progress = applyExperience(player.level, player.experience, xpGained);
      player.level = progress.level;
      player.experience = progress.experience;
      void updateCharacterProgress(
        player.characterId,
        progress.level,
        progress.experience,
      ).catch((err) =>
        console.error("[combat] error al persistir progresión:", err),
      );
      if (progress.leveledUp) {
        console.log(`[combat] ${player.name} sube a nivel ${progress.level}`);
      }
    }

    // 7. Confirmar al atacante y difundir el evento a toda la zona.
    sendAttackResult(conn, { success: true });
    const event: NetMessage<CombatEventPayload> = {
      type: "combatEvent",
      payload: {
        attackerId: player.characterId,
        mobId: targetMobId,
        damage: roll.damage,
        crit: roll.crit,
        killed: result.killed,
        mobHpLeft: result.hpLeft,
        xpGained,
        attackerLevel: player.level,
        attackerExperience: player.experience,
      },
    };
    for (const p of zone.values()) {
      p.conn.send(event);
    }
  });

  // Limpieza del cooldown al desconectar (no dejar entradas huérfanas).
  net.onDisconnect((conn) => {
    if (conn.characterId) lastAttackAt.delete(conn.characterId);
  });
}
