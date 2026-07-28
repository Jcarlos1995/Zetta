/**
 * Cliente de prueba manual del módulo world — PRESENCIA de mobs (caja negra).
 *
 * Requisitos: bases levantadas (docker compose up -d) y servidor corriendo
 * (npm run dev).
 *
 * Uso:  node scripts/test-world-client.mjs
 *
 * Un cliente se registra, entra al mundo y comprueba que el worldSnapshot
 * incluye los mobs esperados, vivos y con HP completo en sus posiciones.
 * (La muerte y el respawn se prueban aparte en test-world-respawn.ts, porque
 * matar mobs es tarea de `combat`, aún no implementado.)
 */
const URL = process.env.WS_URL ?? "ws://localhost:8080";
const EXPECTED_MOBS = 5; // espejo de MOB_SPAWNS (server/src/modules/world/mobTypes.ts)

function assert(cond, label) {
  console.log(`${cond ? "PASS" : "FAIL"}: ${label}`);
  if (!cond) process.exitCode = 1;
}

const ws = new WebSocket(URL);
const waiters = [];
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data.toString());
  for (const w of [...waiters]) {
    if (w.type === msg.type && (!w.pred || w.pred(msg))) {
      waiters.splice(waiters.indexOf(w), 1);
      clearTimeout(w.timer);
      w.resolve(msg);
    }
  }
});
const waitFor = (type, pred, ms = 4000) =>
  new Promise((resolve, reject) => {
    const w = { type, pred, resolve };
    w.timer = setTimeout(() => {
      waiters.splice(waiters.indexOf(w), 1);
      reject(new Error(`timeout esperando ${type}`));
    }, ms);
    waiters.push(w);
  });
const send = (type, payload = {}) => ws.send(JSON.stringify({ type, payload }));

await new Promise((res, rej) => {
  ws.addEventListener("open", res);
  ws.addEventListener("error", (e) => rej(new Error(e.message ?? "conn err")));
});

const username = "w" + Math.floor(Math.random() * 1e6).toString().padStart(6, "0");
send("register", { username, password: "secreto123" });
const reg = await waitFor("authResult");
assert(reg.payload.success === true, "registro con éxito");

send("enterWorld", {});
await waitFor("enterWorldResult", (m) => m.payload.success === true);

// El primer snapshot debe traer los mobs.
const snap = await waitFor("worldSnapshot", (m) => m.payload.mobs?.length > 0);
const mobs = snap.payload.mobs;
console.log("mobs recibidos:", JSON.stringify(mobs.map((m) => `${m.type}@${m.x},${m.y} hp${m.hp}/${m.maxHp}`)));

assert(mobs.length === EXPECTED_MOBS, `llegan ${EXPECTED_MOBS} mobs (recibidos ${mobs.length})`);
assert(mobs.every((m) => m.hp === m.maxHp), "todos los mobs con HP completo al inicio");
assert(
  mobs.every((m) => Number.isFinite(m.x) && Number.isFinite(m.y)),
  "todos los mobs con posición válida",
);
assert(mobs.some((m) => m.type === "slime"), "hay al menos un slime");
assert(mobs.some((m) => m.type === "lobo"), "hay al menos un lobo");
assert(
  new Set(mobs.map((m) => m.mobId)).size === mobs.length,
  "todos los mobId son únicos",
);

ws.close();
console.log(process.exitCode ? "\nHUBO FALLOS" : "\nTODO OK");
process.exit(process.exitCode ?? 0);
