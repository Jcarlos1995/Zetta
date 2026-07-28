# Web de registro (HTTP) — Diseño

> Estado: **implementado**. Fecha: 2026-07-28. Añade una web simple de creación
> de cuentas servida por el MISMO servidor Node. Ver `CLAUDE.md` (reglas 1, 2,
> 6, 7) y `modulo_auth.md`.

## Objetivo

Una página web mínima para **crear usuarios** (registro), sin necesidad de
abrir el juego. Se sirve desde el mismo servidor Node que ya existe; Docker
sigue hospedando solo Postgres + Redis (no hay contenedor nuevo).

## Decisión central: una sola lógica de auth, dos "puertas"

Para no duplicar la lógica de registro (reglas 2 y 6), se extrae el núcleo a un
servicio **independiente del transporte**:

```
modules/auth/authService.ts
  registerAccount(username, password) -> AuthResult   (crea cuenta + personaje)
  authenticate(username, password)    -> AuthResult   (verifica credenciales)
```

`AuthResult` es un resultado plano (`{ ok: true, accountId, character }` o
`{ ok: false, error }`). NO crea sesión ni sabe de WebSocket ni de HTTP. Toda
la validación (regex de usuario, longitud de contraseña) y el RNG viven aquí,
en el servidor (regla 7).

Dos puertas lo consumen:
- **authHandlers.ts (WebSocket, el juego)**: llama a `authService`, y ADEMÁS
  crea la sesión en Redis y pega la identidad a la conexión.
- **web/httpRoutes.ts (HTTP, la web)**: llama a `registerAccount` y responde
  JSON. La web NO crea sesión de juego (el navegador no es el cliente).

## Cómo se sirve (mismo puerto, mismo servidor)

`ws` se engancha a un servidor HTTP de Node (`http.createServer`). En el mismo
puerto (8080):

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/` o `/register` | sirve `server/public/register.html` (estática) |
| POST | `/api/register` | JSON `{username, password}` -> `registerAccount` -> JSON |
| (upgrade) | cualquiera | conexión WebSocket del juego (igual que antes) |

Página y API salen del **mismo origen** → sin CORS. Se usa el módulo `http`
nativo (sin Express) para mantener dependencias mínimas.

### Contrato HTTP de `/api/register`

- Petición: `POST /api/register`, body JSON `{ "username": string, "password": string }`.
- Respuesta OK: `201` `{ "success": true, "character": { "name", "class" } }`.
- Respuesta error: `400` `{ "success": false, "error": string }`.
- Límite de body (~10 KB) para evitar abuso.

## Cambio en el módulo network

`createNetworkServer(port, onHttpRequest?)` ahora crea un `http.Server` (con el
manejador HTTP inyectado desde `index.ts`) y engancha el `WebSocketServer` a él.
Las peticiones HTTP normales van al manejador web; las de upgrade, a `ws`.
Conviven en un solo puerto.

## Seguridad

- Contraseñas por HTTP plano: aceptable en LAN/desarrollo; producción requiere
  **HTTPS**. El JS del navegador solo mejora la UX; **toda** validación real
  ocurre en `authService` (servidor).
- Mensajes de error genéricos donde aplica (no filtrar qué usuarios existen ya
  se maneja en `authenticate`; en registro sí se informa "El usuario ya existe"
  porque es necesario para la UX de creación).

## Docker

No lleva contenedor propio. El servidor Node (con la web incluida) corre con
`npm run dev`; Docker mantiene Postgres + Redis. Para desplegar en el futuro se
podrá contenerizar el servidor completo (Dockerfile + servicio en
docker-compose), pero eso es fuera del alcance actual.

## Archivos

```
server/src/modules/auth/authService.ts   núcleo compartido (register/login)
server/src/modules/auth/authHandlers.ts   (refactor) envoltorio WS fino
server/src/web/httpRoutes.ts               rutas HTTP (estática + /api/register)
server/src/network/server.ts               (mod) crea http.Server + engancha ws
server/src/index.ts                        (mod) inyecta el manejador HTTP
server/public/register.html                página de registro estática
```

## Verificación

- `npm run typecheck` limpio.
- Runtime (en la laptop-servidor): abrir `http://<IP-laptop>:8080/register`,
  crear un usuario, y comprobar que luego se puede loguear en el juego con esas
  credenciales (mismo `authService`).
