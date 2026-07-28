/**
 * Test unitario de la matemática de combate (sin red ni BD).
 *
 * Uso:  npx tsx scripts/test-combat-math.ts
 *
 * Fuerza el RNG para verificar la fórmula en sus extremos: daño mínimo 1,
 * crítico sí/no, variación en los bordes, y la progresión de XP con subidas
 * de nivel y cap.
 */
import { applyExperience, rollDamage } from "../src/modules/combat/combatMath.js";
import {
  CRIT_MULT,
  MAX_LEVEL,
  xpToNext,
} from "../src/modules/combat/constants.js";

function assert(cond: boolean, label: string): void {
  console.log(`${cond ? "PASS" : "FAIL"}: ${label}`);
  if (!cond) process.exitCode = 1;
}

/** RNG de secuencia fija: devuelve los valores dados, en orden. */
function seq(...values: number[]): () => number {
  let i = 0;
  return () => values[i++] ?? 0;
}

// --- rollDamage -------------------------------------------------------------

// Sin crítico (rand=0.99 >= 0.10), variación neutra (rand=0.5 → V=1.0).
const normal = rollDamage(13, 3, seq(0.99, 0.5));
assert(!normal.crit, "sin crítico cuando rand >= CRIT_CHANCE");
assert(normal.damage === 10, `daño neutro exacto: 13-3=10 (salió ${normal.damage})`);

// Con crítico (rand=0.0 < 0.10), variación neutra: 10 * 1.5 = 15.
const crit = rollDamage(13, 3, seq(0.0, 0.5));
assert(crit.crit, "crítico cuando rand < CRIT_CHANCE");
assert(crit.damage === 10 * CRIT_MULT, `daño crítico: 10*${CRIT_MULT}=15 (salió ${crit.damage})`);

// Defensa superior al ataque: daño mínimo 1 (regla de la spec).
const chip = rollDamage(5, 200, seq(0.99, 0.5));
assert(chip.damage === 1, `defensa > ataque ⇒ daño mínimo 1 (salió ${chip.damage})`);

// Bordes de la variación: V=0.95 y V=1.05 sobre base 100.
const low = rollDamage(103, 3, seq(0.99, 0.0));
const high = rollDamage(103, 3, seq(0.99, 0.9999999));
assert(low.damage === 95, `variación mínima -5%: 100→95 (salió ${low.damage})`);
assert(high.damage === 105, `variación máxima +5%: 100→105 (salió ${high.damage})`);

// Con RNG real: mil tiradas siempre dentro de [95, 158] para base 100.
let inRange = true;
for (let i = 0; i < 1000; i++) {
  const r = rollDamage(103, 3);
  const max = Math.round(100 * CRIT_MULT * 1.05);
  if (r.damage < 95 || r.damage > max) inRange = false;
}
assert(inRange, "1000 tiradas reales dentro de los límites teóricos");

// --- applyExperience --------------------------------------------------------

// Acumula sin subir.
const p1 = applyExperience(1, 0, 50);
assert(p1.level === 1 && p1.experience === 50 && !p1.leveledUp, "50 XP a nivel 1: no sube");

// Sube exactamente al llegar a la curva (nivel 1 necesita 100).
const p2 = applyExperience(1, 75, 25);
assert(p2.level === 2 && p2.experience === 0 && p2.leveledUp, "100 XP exacta: sube a 2 con resto 0");

// Doble subida de golpe: 1→3 (100 + 200 = 300 XP, con 10 de resto).
const p3 = applyExperience(1, 0, xpToNext(1) + xpToNext(2) + 10);
assert(p3.level === 3 && p3.experience === 10, `subida múltiple 1→3 con resto 10 (nivel ${p3.level}, resto ${p3.experience})`);

// Cap de nivel: en MAX_LEVEL no se acumula más.
const cap = applyExperience(MAX_LEVEL, 0, 99999);
assert(cap.level === MAX_LEVEL && cap.experience === 0 && !cap.leveledUp, `en el cap (${MAX_LEVEL}) la XP se congela`);

// Llegar al cap descarta el resto.
const toCap = applyExperience(MAX_LEVEL - 1, 0, xpToNext(MAX_LEVEL - 1) + 500);
assert(toCap.level === MAX_LEVEL && toCap.experience === 0, "al alcanzar el cap se descarta el sobrante");

console.log(process.exitCode ? "\nHUBO FALLOS" : "\nTODO OK");
process.exit(process.exitCode ?? 0);
