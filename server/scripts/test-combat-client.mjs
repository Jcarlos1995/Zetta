/**
 * Cliente de prueba manual del módulo combat (no es parte del servidor).
 *
 * Requisitos: bases levantadas (docker compose up -d) y servidor corriendo
 * (npm run dev).
 *
 * Uso:  node scripts/test-combat-client.mjs
 *
 * Un cliente se registra, entra al mundo y:
 *   1. Ataca al slime-1 desde el spawn (lejos) → "Fuera de rango".
 *   2. Camina hasta él (moveInput) y ataca: dos golpes seguidos → el segundo
 *      cae en cooldown.
 *   3. Lo mata a golpes legales → combatEvent con killed, 25 XP.
 *   4. El mob sale del worldSnapshot y REAPARECE tras su respawn (5 s) con HP lleno.
 *   5. Reconecta (login) → la XP quedó persistida en el personaje.
 */
const URL = process.env.WS_URL ?? "ws://localhost:8080";

// Espejo de datos del servidor (mobTypes/constants de combat).
const SLIME_ID = "slime-1";
const SLIME_POS = { x: 300, y: 300 };
const SLIME_XP = 25;
const SLIME_MAXHP = 30;
const ATTACK_RANGE = 80;
const COOLDOWN_MS = 800;

function assert(cond, label) {
  console.log(`${cond ? "PASS" : "FAIL"}: ${label}`);
  if (!cond) process.exitCode = 1;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Client {
  constructor() {
    this.ws = null;
    this.lastSnapshot = null;
    this.waiters = [];
    // Buzón de mensajes no consumidos: si el servidor envía dos mensajes
    // espalda con espalda (attackResult + combatEvent), el segundo puede llegar
    // ANTES de que el test registre su waiter; se guarda aquí y waitFor lo
    // encuentra después. Los worldSnapshot no se guardan (llegan a 15 Hz).
    this.inbox = [];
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
            return; // consumido por un waiter: no va al buzón
          }
        }
        if (msg.type !== "worldSnapshot") this.inbox.push(msg);
      });
    });
  }
  send(type, payload = {}) {
    this.ws.send(JSON.stringify({ type, payload }));
  }
  waitFor(type, pred, ms = 8000) {
    // Primero el buzón (mensajes que llegaron antes de registrar el waiter).
    const idx = this.inbox.findIndex(
      (m) => m.type === type && (!pred || pred(m)),
    );
    if (idx >= 0) return Promise.resolve(this.inbox.splice(idx, 1)[0]);
    return new Promise((resolve, reject) => {
      const w = { type, pred, resolve };
      w.timer = setTimeout(() => {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        reject(new Error(`timeout esperando ${type}`));
      }, ms);
      this.waiters.push(w);
    });
  }
  me(charId) {
    return this.lastSnapshot?.players.find((p) => p.characterId === charId);
  }
  mob(mobId) {
    return this.lastSnapshot?.mobs.find((m) => m.mobId === mobId);
  }
  close() {
    this.ws.close();
  }
}

// --- setup: registrar y entrar al mundo -------------------------------------

const c = new Client();
await c.connect();
const username = "c" + Math.floor(Math.random() * 1e6).toString().padStart(6, "0");
const password = "secreto123";
c.send("register", { username, password });
const reg = await c.waitFor("authResult");
assert(reg.payload.success === true, "registro con éxito");
const charId = reg.payload.character.id;

c.send("enterWorld", {});
await c.waitFor("enterWorldResult", (m) => m.payload.success === true);
await c.waitFor("worldSnapshot", (m) => m.payload.mobs?.length > 0);

// --- 1. Fuera de rango desde el spawn ---------------------------------------

c.send("attack", { targetMobId: SLIME_ID });
const far = await c.waitFor("attackResult");
assert(far.payload.success === false && far.payload.error === "Fuera de rango",
  "atacar desde el spawn falla por rango");

// --- 2. Caminar hasta el slime ----------------------------------------------

c.send("moveInput", { dirX: -1, dirY: -1 });
const deadline = Date.now() + 6000;
let close = false;
while (Date.now() < deadline) {
  await sleep(100);
  const me = c.me(charId);
  if (me && Math.hypot(me.x - SLIME_POS.x, me.y - SLIME_POS.y) <= ATTACK_RANGE - 15) {
    close = true;
    break;
  }
}
c.send("moveInput", { dirX: 0, dirY: 0 });
assert(close, "el jugador llegó junto al slime");

// Dos ataques seguidos: el primero pega, el segundo cae en cooldown.
c.send("attack", { targetMobId: SLIME_ID });
const hit1 = await c.waitFor("attackResult");
assert(hit1.payload.success === true, "primer golpe en rango acierta");
const ev1 = await c.waitFor("combatEvent", (m) => m.payload.mobId === SLIME_ID);
assert(ev1.payload.damage >= 1 && ev1.payload.mobHpLeft < SLIME_MAXHP,
  `el golpe hace daño (dmg=${ev1.payload.damage}, hp=${ev1.payload.mobHpLeft})`);

c.send("attack", { targetMobId: SLIME_ID });
const spam = await c.waitFor("attackResult");
assert(spam.payload.success === false && spam.payload.error === "Ataque en enfriamiento",
  "el segundo golpe inmediato cae en cooldown");

// --- 3. Matarlo a golpes legales --------------------------------------------

let killedEvent = ev1.payload.killed ? ev1.payload : null;
for (let i = 0; i < 15 && !killedEvent; i++) {
  await sleep(COOLDOWN_MS + 80);
  c.send("attack", { targetMobId: SLIME_ID });
  const res = await c.waitFor("attackResult");
  if (!res.payload.success) continue; // p. ej. jitter de cooldown
  const ev = await c.waitFor("combatEvent", (m) => m.payload.mobId === SLIME_ID);
  if (ev.payload.killed) killedEvent = ev.payload;
}
assert(!!killedEvent, "el slime muere a golpes legales");
assert(killedEvent?.xpGained === SLIME_XP, `otorga ${SLIME_XP} XP por la muerte`);
assert(killedEvent?.attackerExperience === SLIME_XP, "la XP del atacante se actualiza");
assert(killedEvent?.attackerLevel === 1, "sigue nivel 1 (25 XP < 100)");

// --- 4. Desaparece del snapshot y respawnea ---------------------------------

await c.waitFor("worldSnapshot", (m) => !m.payload.mobs.some((x) => x.mobId === SLIME_ID));
assert(!c.mob(SLIME_ID), "el slime muerto sale del snapshot");

// Atacar al muerto: objetivo no válido.
await sleep(COOLDOWN_MS + 80);
c.send("attack", { targetMobId: SLIME_ID });
const dead = await c.waitFor("attackResult");
assert(dead.payload.success === false && dead.payload.error === "Objetivo no válido",
  "atacar a un mob muerto no vale");

// Respawn (5 s) con HP completo.
const back = await c.waitFor(
  "worldSnapshot",
  (m) => m.payload.mobs.some((x) => x.mobId === SLIME_ID),
  8000,
);
const revived = back.payload.mobs.find((x) => x.mobId === SLIME_ID);
assert(revived.hp === revived.maxHp, "el slime reaparece con HP completo");

// --- 5. Persistencia de la XP -----------------------------------------------

c.close();
await sleep(300);
const c2 = new Client();
await c2.connect();
c2.send("login", { username, password });
const login = await c2.waitFor("authResult");
assert(login.payload.success === true, "reconexión con éxito");
assert(login.payload.character.experience === SLIME_XP,
  `la XP quedó persistida (${login.payload.character.experience} = ${SLIME_XP})`);
assert(login.payload.character.level === 1, "el nivel persiste");
c2.close();

console.log(process.exitCode ? "\nHUBO FALLOS" : "\nTODO OK");
process.exit(process.exitCode ?? 0);
