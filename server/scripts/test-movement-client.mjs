/**
 * Cliente de prueba manual del módulo movement (no es parte del servidor).
 *
 * Requisitos: Postgres + Redis levantados (docker compose up -d) y el servidor
 * corriendo (npm run dev).
 *
 * Uso:  node scripts/test-movement-client.mjs
 *
 * Abre DOS clientes con conexión persistente y comprueba:
 *   1. Ambos aparecen en el worldSnapshot del otro tras enterWorld.
 *   2. El que envía moveInput se mueve de forma coherente: en la dirección
 *      pedida, sin superar MOVE_SPEED, y sin salir de la zona [0, ZONE_MAX].
 *   3. El que NO envía input permanece quieto.
 *   4. Al desconectar, su posición se persiste: reconecta con login + enterWorld
 *      y reaparece donde estaba (no en el spawn).
 */
const URL = process.env.WS_URL ?? "ws://localhost:8080";

// Espejo de las constantes del servidor (server/src/modules/movement/constants.ts).
const MOVE_SPEED = 200;
const ZONE_MAX = 1000;
const SPAWN_X = 500;
const SPAWN_Y = 500;

function assert(cond, label) {
  console.log(`${cond ? "PASS" : "FAIL"}: ${label}`);
  if (!cond) process.exitCode = 1;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Conexión persistente que acumula el último snapshot y permite esperar mensajes. */
class Client {
  constructor() {
    this.ws = null;
    this.lastSnapshot = null;
    this.waiters = [];
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(URL);
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (e) =>
        reject(new Error(e.message ?? "error de conexión")),
      );
      this.ws.addEventListener("message", (ev) => {
        const msg = JSON.parse(ev.data.toString());
        if (msg.type === "worldSnapshot") this.lastSnapshot = msg.payload;
        for (const w of [...this.waiters]) {
          if (w.type === msg.type && (!w.pred || w.pred(msg))) {
            this.waiters.splice(this.waiters.indexOf(w), 1);
            clearTimeout(w.timer);
            w.resolve(msg);
          }
        }
      });
    });
  }

  send(type, payload = {}) {
    this.ws.send(JSON.stringify({ type, payload }));
  }

  /** Resuelve con el próximo mensaje de `type` que cumpla `pred`. */
  waitFor(type, pred, ms = 4000) {
    return new Promise((resolve, reject) => {
      const w = { type, pred, resolve };
      w.timer = setTimeout(() => {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        reject(new Error(`timeout esperando ${type}`));
      }, ms);
      this.waiters.push(w);
    });
  }

  posOf(characterId) {
    const p = this.lastSnapshot?.players.find((p) => p.characterId === characterId);
    return p ? { x: p.x, y: p.y } : null;
  }

  close() {
    this.ws.close();
  }
}

/** Registra un cliente nuevo sobre una conexión persistente; devuelve su characterId. */
async function registerClient() {
  const c = new Client();
  await c.connect();
  const username = "m" + Math.floor(Math.random() * 1e7).toString().padStart(7, "0").slice(0, 6);
  const password = "secreto123";
  c.send("register", { username, password });
  const res = await c.waitFor("authResult");
  if (!res.payload.success) throw new Error("register falló: " + res.payload.error);
  return { client: c, username, password, charId: res.payload.character.id };
}

// --- 1. Dos clientes entran al mundo ---------------------------------------

const A = await registerClient();
const B = await registerClient();

A.client.send("enterWorld", {});
const ewA = await A.client.waitFor("enterWorldResult");
assert(ewA.payload.success === true, "A enterWorld con éxito");
assert(ewA.payload.you === A.charId, "enterWorldResult.you = characterId de A");

B.client.send("enterWorld", {});
const ewB = await B.client.waitFor("enterWorldResult");
assert(ewB.payload.success === true, "B enterWorld con éxito");

// Tras un par de ticks, cada uno debe ver a ambos en el snapshot.
const both = (m) =>
  m.payload.players.some((p) => p.characterId === A.charId) &&
  m.payload.players.some((p) => p.characterId === B.charId);
await A.client.waitFor("worldSnapshot", both);
await B.client.waitFor("worldSnapshot", both);
assert(!!A.client.posOf(B.charId), "A ve a B en su snapshot");
assert(!!B.client.posOf(A.charId), "B ve a A en su snapshot");

// Ambos nuevos aparecen en el punto de spawn.
const startA = A.client.posOf(A.charId);
assert(
  Math.abs(startA.x - SPAWN_X) < 0.001 && Math.abs(startA.y - SPAWN_Y) < 0.001,
  `A aparece en el spawn (${SPAWN_X},${SPAWN_Y})`,
);

// --- 2 y 3. A se mueve a la derecha; B se queda quieto ----------------------

const bStart = B.client.posOf(B.charId);
const t0 = Date.now();
A.client.send("moveInput", { dirX: 1, dirY: 0 }); // "último gana": basta enviarlo una vez
await sleep(1000);
A.client.send("moveInput", { dirX: 0, dirY: 0 }); // parar
await sleep(150); // dejar que el próximo tick refleje la parada
const elapsed = (Date.now() - t0) / 1000;

const endA = A.client.posOf(A.charId);
const dx = endA.x - startA.x;
assert(dx > 50, `A se movió a la derecha (dx=${dx.toFixed(1)})`);
assert(Math.abs(endA.y - startA.y) < 0.001, "A no se movió en Y (solo pidió X)");

// No puede ir más rápido que MOVE_SPEED (con margen por el tiempo de parada).
const displacement = Math.hypot(endA.x - startA.x, endA.y - startA.y);
const maxAllowed = MOVE_SPEED * elapsed * 1.2;
assert(
  displacement <= maxAllowed,
  `A no superó MOVE_SPEED (recorrió ${displacement.toFixed(1)} <= ${maxAllowed.toFixed(1)})`,
);
assert(endA.x <= ZONE_MAX, `A dentro de la zona (x=${endA.x.toFixed(1)} <= ${ZONE_MAX})`);

const bEnd = B.client.posOf(B.charId);
assert(
  Math.abs(bEnd.x - bStart.x) < 0.001 && Math.abs(bEnd.y - bStart.y) < 0.001,
  "B permaneció quieto (no envió input)",
);

// --- 4. Persistencia: A desconecta y reaparece donde estaba -----------------

const persistedX = endA.x;
const persistedY = endA.y;
A.client.close();

// B debe dejar de ver a A en el snapshot.
await B.client.waitFor(
  "worldSnapshot",
  (m) => !m.payload.players.some((p) => p.characterId === A.charId),
);
assert(!B.client.posOf(A.charId), "A desaparece del snapshot de B al desconectar");

await sleep(300); // margen para la escritura asíncrona en Postgres

// A reconecta (login) y vuelve a entrar al mundo.
const A2 = new Client();
await A2.connect();
A2.send("login", { username: A.username, password: A.password });
const loginA = await A2.waitFor("authResult");
assert(loginA.payload.success === true, "A reconecta (login) con éxito");
A2.send("enterWorld", {});
await A2.waitFor("enterWorldResult");
await A2.waitFor("worldSnapshot", (m) =>
  m.payload.players.some((p) => p.characterId === A.charId),
);
const repos = A2.posOf(A.charId);
assert(
  Math.abs(repos.x - persistedX) < 1 && Math.abs(repos.y - persistedY) < 1,
  `A reaparece en su posición persistida (${repos.x.toFixed(1)},${repos.y.toFixed(1)} ≈ ${persistedX.toFixed(1)},${persistedY.toFixed(1)})`,
);
assert(
  Math.abs(repos.x - SPAWN_X) > 1,
  "A NO reaparece en el spawn (retomó su posición guardada)",
);

// --- cierre -----------------------------------------------------------------

B.client.close();
A2.close();
console.log(process.exitCode ? "\nHUBO FALLOS" : "\nTODO OK");
process.exit(process.exitCode ?? 0);
