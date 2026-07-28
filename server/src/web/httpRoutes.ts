/**
 * Rutas HTTP (la "puerta" web). Sirve la página de registro estática y el
 * endpoint POST /api/register, que reutiliza el MISMO authService que el juego.
 *
 * No es lógica de auth: solo traduce HTTP <-> authService. Toda la validación
 * ocurre en authService (servidor).
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { registerAccount } from "../modules/auth/authService.js";

// server/src/web -> ../../public = server/public
const publicDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "public",
);
const MAX_BODY_BYTES = 10_000; // límite anti-abuso

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function serveRegisterPage(res: ServerResponse): Promise<void> {
  try {
    const html = await readFile(path.join(publicDir, "register.html"));
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
  } catch {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("No se pudo cargar la página");
  }
}

/** Acumula el body con un límite de tamaño. */
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    let aborted = false;
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > MAX_BODY_BYTES) {
        aborted = true;
        req.destroy();
      }
    });
    req.on("end", () =>
      aborted ? reject(new Error("body demasiado grande")) : resolve(data),
    );
    req.on("error", reject);
  });
}

async function handleRegisterApi(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  let payload: unknown;
  try {
    payload = JSON.parse(await readBody(req));
  } catch {
    sendJson(res, 400, { success: false, error: "JSON inválido" });
    return;
  }

  const p = payload as { username?: unknown; password?: unknown } | null;
  const result = await registerAccount(p?.username, p?.password);

  if (result.ok) {
    sendJson(res, 201, {
      success: true,
      character: { name: result.character.name, class: result.character.class },
    });
  } else {
    sendJson(res, 400, { success: false, error: result.error });
  }
}

/** Devuelve el manejador de peticiones HTTP para inyectar en el servidor. */
export function createHttpHandler(): (
  req: IncomingMessage,
  res: ServerResponse,
) => void {
  return (req, res) => {
    const urlPath = (req.url ?? "").split("?")[0] ?? "";

    if (req.method === "GET" && (urlPath === "/" || urlPath === "/register")) {
      void serveRegisterPage(res);
    } else if (req.method === "POST" && urlPath === "/api/register") {
      void handleRegisterApi(req, res).catch((err) => {
        console.error("[web] error en /api/register:", err);
        sendJson(res, 500, { success: false, error: "Error interno del servidor" });
      });
    } else {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No encontrado");
    }
  };
}
