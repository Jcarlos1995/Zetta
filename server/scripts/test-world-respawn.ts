/**
 * Test unitario del ciclo muerte → respawn de `world` (no usa red ni BD).
 *
 * Uso:  npx tsx scripts/test-world-respawn.ts
 *
 * Maneja el tiempo a mano (pasa un `now` futuro a tickRespawns) para no esperar
 * los segundos reales de respawn. Valida el camino que `combat` ejercitará en el
 * paso 5 cuando un jugador mate a un mob.
 */
import { WorldState } from "../src/modules/world/worldState.js";

function assert(cond: boolean, label: string): void {
  console.log(`${cond ? "PASS" : "FAIL"}: ${label}`);
  if (!cond) process.exitCode = 1;
}

const world = new WorldState();

// Estado inicial: todos vivos.
const start = world.snapshots();
assert(start.length === world.total, "al inicio todos los mobs están vivos");

const target = start[0]!;
const maxHp = target.maxHp;

// Un golpe que no mata: resta HP pero sigue vivo.
const partial = world.damageMob(target.mobId, 1);
assert(partial.hit && !partial.killed, "golpe parcial: acierta y no mata");
assert(partial.hpLeft === maxHp - 1, `HP baja correctamente (${partial.hpLeft} = ${maxHp - 1})`);

// Golpe letal: excede el HP restante.
const lethal = world.damageMob(target.mobId, 99999);
assert(lethal.hit && lethal.killed && lethal.hpLeft === 0, "golpe letal: mata y HP=0");

// Golpear un mob ya muerto no cuenta.
const again = world.damageMob(target.mobId, 10);
assert(!again.hit && !again.killed, "golpear un mob muerto no acierta");

// El mob muerto desaparece del snapshot.
const afterDeath = world.snapshots();
assert(
  !afterDeath.some((m) => m.mobId === target.mobId),
  "el mob muerto sale del snapshot",
);
assert(afterDeath.length === start.length - 1, "hay un mob vivo menos");

// Antes del tiempo de respawn no revive.
world.tickRespawns(Date.now());
assert(
  !world.snapshots().some((m) => m.mobId === target.mobId),
  "no revive antes de su tiempo de respawn",
);

// Pasado el respawn (now muy futuro), revive con HP completo en su sitio.
world.tickRespawns(Date.now() + 60_000);
const revived = world.snapshots().find((m) => m.mobId === target.mobId);
assert(!!revived, "revive tras el tiempo de respawn");
assert(revived?.hp === maxHp, `revive con HP completo (${revived?.hp} = ${maxHp})`);
assert(world.snapshots().length === start.length, "vuelve a haber todos los mobs vivos");

console.log(process.exitCode ? "\nHUBO FALLOS" : "\nTODO OK");
process.exit(process.exitCode ?? 0);
