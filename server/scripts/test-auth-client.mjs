/**
 * Cliente de prueba manual del módulo auth (no es parte del servidor).
 *
 * Requisitos: Postgres + Redis levantados (docker compose up -d) y el
 * servidor corriendo (npm run dev).
 *
 * Uso:  node scripts/test-auth-client.mjs
 *
 * Prueba: (1) register de un usuario nuevo, (2) reconecta y hace login,
 * (3) confirma que el personaje persistido coincide, (4) que un login con
 * contraseña incorrecta falla con "Credenciales inválidas".
 */
const URL = process.env.WS_URL ?? "ws://localhost:8080";
const username = "u" + (Date.now() % 1000000); // <=7 chars, cumple el regex
const password = "secreto123";

/** Abre una conexión, envía un mensaje y resuelve con la primera respuesta. */
function request(type, payload) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    const timeout = setTimeout(() => reject(new Error("timeout")), 4000);
    ws.addEventListener("open", () =>
      ws.send(JSON.stringify({ type, payload })),
    );
    ws.addEventListener("message", (event) => {
      clearTimeout(timeout);
      const msg = JSON.parse(event.data.toString());
      ws.close();
      resolve(msg);
    });
    ws.addEventListener("error", (err) => {
      clearTimeout(timeout);
      reject(new Error(err.message ?? "error de conexión"));
    });
  });
}

function assert(cond, label) {
  console.log(`${cond ? "PASS" : "FAIL"}: ${label}`);
  if (!cond) process.exitCode = 1;
}

const reg = await request("register", { username, password });
console.log("register ->", JSON.stringify(reg));
assert(reg.type === "authResult" && reg.payload.success === true, "register con éxito");
assert(reg.payload.character?.name === username, "personaje con nombre = usuario");
assert(reg.payload.character?.class === "guerrero", "clase guerrero");
assert(typeof reg.payload.sessionToken === "string", "devuelve sessionToken");

const login = await request("login", { username, password });
console.log("login ->", JSON.stringify(login));
assert(login.payload.success === true, "login con éxito");
assert(
  login.payload.character?.id === reg.payload.character?.id,
  "mismo personaje persistido (mismo id)",
);

const bad = await request("login", { username, password: "incorrecta" });
console.log("login malo ->", JSON.stringify(bad));
assert(bad.payload.success === false, "login con contraseña mala falla");
assert(bad.payload.error === "Credenciales inválidas", "error genérico (no filtra)");

console.log(process.exitCode ? "\nHUBO FALLOS" : "\nTODO OK");
