# Módulo de red (`network`) — Diseño

> Estado: **implementado (milestone 1: handshake)**. Fecha: 2026-07-28.
> Capa de transporte del servidor autoritativo. Ver `CLAUDE.md` (reglas 1, 2, 7)
> y `mvp_scope.md` (orden de construcción: este es el paso 1).

## Responsabilidad

Es **solo transporte y enrutado**. Su trabajo:

1. Aceptar y mantener conexiones WebSocket (`ws`).
2. Traducir bytes ↔ mensajes (framing JSON).
3. Enrutar cada mensaje entrante al handler del módulo correspondiente.
4. Enviar mensajes de vuelta a un cliente o difundir a varios.

**No es su trabajo:** lógica de juego (combate, movimiento, inventario),
validar si una jugada es legal, ni gestionar identidad. Eso vive en
`modules/`. Así, cambiar de JSON a binario o de `ws` a otra librería no toca
la lógica de juego.

## Decisiones

- **Formato: JSON de texto.** Godot lo parsea nativo, es legible al depurar,
  y con ~50 jugadores en local el overhead es irrelevante. Migrable después
  porque `shared/types/protocol.ts` es la fuente de verdad.
- **Envoltura común:** todo mensaje es `{ "type": string, "payload": object }`.
  `type` decide el handler; `payload` es el contenido.
- **`protocol.ts` es solo tipos.** No exporta valores en runtime. El servidor
  lo importa con `import type`, que **desaparece al compilar**: en ejecución no
  hay ninguna resolución de la carpeta `shared/`. Por eso el alias `@shared/*`
  es seguro (solo lo usa el chequeo de tipos). El cliente GDScript debe
  replicar este contrato a mano.
- **Game loop diferido** al módulo `movement` (primero que lo necesita).

## Componentes (`server/src/network/`)

| Archivo | Responsabilidad |
|---|---|
| `framing.ts` | `parseInbound(raw)`: parseo JSON seguro (try/catch) + validación de que hay un `type` string. Devuelve `null` si es inválido. `serialize(msg)`. |
| `connection.ts` | `ClientConnection` (una conexión: `id`, socket, y `accountId`/`characterId` que rellenará `auth` tras login). `ConnectionRegistry` (add/remove/get/size/broadcast). |
| `router.ts` | `MessageRouter`: `register(type, handler)` y `dispatch(conn, msg)`. Los módulos registran handlers; el router no sabe de juego. |
| `server.ts` | `createNetworkServer(port)`: crea el `WebSocketServer` y conecta el ciclo de vida (conexión→registro→router; cierre→limpieza; error→log). |

`index.ts` es el **ensamblador**: crea el servidor, registra handlers y arranca.

## Ciclo de vida de una conexión

```
conecta → ClientConnection (id único) → registry.add
mensaje → framing.parseInbound → router.dispatch → handler → conn.send / registry.broadcast
malformado → se descarta (no tumba el servidor)
cierra → registry.remove   (más tarde: world quita su entidad)
```

Antes del login la conexión es **anónima** (solo `id`). `auth` le añadirá
identidad después.

## Frontera autoritativa (regla 7)

- **Borde de red (este módulo):** ¿JSON válido? ¿`type` presente? Si no → se ignora.
- **Cada módulo:** ¿la jugada es legal? Esa validación NO es de la capa de red.

## Milestone 1: handshake (prueba del circuito)

Sin lógica de juego, para validar transporte:

- Cliente → `{"type":"hello","payload":{"clientVersion":"0.0.1"}}`
- Servidor → `{"type":"welcome","payload":{"connectionId":"...","serverTime":<epoch ms>}}`

Demuestra: conectar → registrar → parsear → enrutar → responder. El handler
de `hello` es temporal (vive en `index.ts`) y se retirará cuando existan
módulos reales.

## Protocolo (mensajes definidos hasta ahora)

Fuente de verdad: `shared/types/protocol.ts`. El cliente GDScript debe reflejar:

- **Cliente→Servidor** `hello` → `{ clientVersion: string }`
- **Servidor→Cliente** `welcome` → `{ connectionId: string, serverTime: number }`

Se ampliará módulo a módulo.
