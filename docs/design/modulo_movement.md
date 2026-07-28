# Módulo de movimiento (`movement`) — Diseño

> Estado: **CONFIRMADO (2026-07-28), en implementación.** Decisiones cerradas:
> input por dirección/WASD (click-to-move se difiere al cliente), snapshot
> completo cada tick (sin eventos join/left).
> Primer sistema en **tiempo real** del proyecto: aquí nace el **game loop**
> autoritativo. Ver `CLAUDE.md` (reglas 1, 2, 7), `mvp_scope.md` (paso 3 del
> orden de construcción) y `modulo_red.md` (transporte sobre el que se apoya).

## Responsabilidad

Mantener, de forma **autoritativa**, dónde está cada jugador dentro de la zona
única del MVP, y sincronizar esa posición con todos los clientes conectados a
un ritmo fijo (*tick rate*).

Su trabajo:

1. Recibir **inputs de movimiento** del cliente (dirección deseada, NO posición).
2. Integrar la posición de cada jugador en el servidor, tick a tick, aplicando
   límites de velocidad y de zona.
3. Difundir el estado (posiciones de todos) a los clientes cada tick.
4. Gestionar entrada (spawn) y salida (despawn) de jugadores en la zona.
5. Cargar la posición persistida al entrar y guardarla al salir.

**No es su trabajo:** combate, HP, mobs, colisiones contra geometría del mapa
(no hay mapa con obstáculos en el MVP), ni pathfinding. Solo *dónde está cada
jugador y cómo se mueve*.

## El problema central: por qué el servidor es autoritativo aquí

En un juego de un jugador, la tecla "derecha" mueve al personaje en el acto en
la propia máquina. En un MMO con servidor autoritativo **el cliente no tiene
permiso de decidir su propia posición**: si lo tuviera, un cliente modificado
podría teletransportarse, atravesar paredes o moverse a velocidad infinita
(regla 7).

El modelo que usamos:

- El cliente envía **solo su intención**: "estoy pulsando hacia esta
  dirección" (un vector `dirX, dirY`). Nunca envía coordenadas.
- El **servidor** guarda la última intención de cada jugador y, en cada tick,
  calcula la nueva posición: `pos += dirección_normalizada * velocidad * dt`,
  recortando a los límites de la zona.
- El servidor difunde las posiciones resultantes. El cliente **renderiza lo que
  el servidor dice**, interpolando entre snapshots para que se vea fluido pese a
  recibir ~15 actualizaciones por segundo.

Así, lo peor que puede hacer un cliente tramposo es "mantener una dirección
pulsada": no puede ir más rápido que `velocidad`, ni salirse de la zona, ni
aparecer en otro punto. La autoridad vive entera en el servidor.

## Decisiones (a confirmar)

1. **Modelo de input: por intención/dirección** (no click-to-move, no envío de
   posición). El cliente manda `moveInput { dirX, dirY }` con cada componente en
   `[-1, 1]`; el servidor la normaliza (magnitud máx. 1) e integra. Motivo:
   encaja con "el cliente envía inputs" del `mvp_scope`, es el más difícil de
   trampear, y es el más simple de sincronizar para combate cuerpo a cuerpo.
   *Alternativa descartada para el MVP:* click-to-move (servidor mueve hacia un
   destino). Se puede añadir después sin rediseñar la base.

2. **Coordenadas continuas, no casillas.** `pos_x/pos_y` ya son `real` (float)
   en la BD. Zona = cuadrado de `0..1000` unidades en cada eje (arena plana sin
   obstáculos en el MVP). Valores *tuneables*.

3. **Velocidad fija:** `MOVE_SPEED = 200` unidades/segundo (≈13 u/tick a 15 Hz;
   cruzar la zona toma ~5 s). Igual para todos en el MVP (la clase Guerrero no
   tiene aún modificadores de velocidad). Tuneable.

4. **Integración por tiempo real (`dt`), no por tick fijo.** Cada tick calcula
   `dt = ahora - último_tick` y lo usa en la integración. Así, si el intervalo
   jitterea (setInterval no es exacto), la velocidad real de juego no cambia.

5. **Snapshot completo cada tick** (no deltas, no eventos join/left separados).
   Con ≤50 jugadores en local, difundir la lista completa de posiciones cada
   ~66 ms es trivial y elimina toda una clase de bugs de sincronización. El
   cliente detecta altas/bajas comparando qué `characterId` aparecen/desaparecen
   entre snapshots. *Optimización diferida* (deltas, "interest management",
   enviar solo si hubo cambio): fuera del MVP.

6. **Posición viva en memoria; se persiste al entrar y al salir**, NO cada tick.
   Escribir en Postgres a 15 Hz sería absurdo. La verdad en caliente vive en
   RAM; se carga de la BD al hacer spawn y se guarda al desconectar (más un
   autosave periódico opcional cada ~30 s como red de seguridad).

7. **Spawn explícito con `enterWorld`.** Tras autenticar, el cliente manda
   `enterWorld` para pedir aparecer en la zona. Motivo: mantiene `auth` y
   `movement` **desacoplados** (regla 2) — `auth` no necesita saber que existe
   el mundo. Solo se acepta si la conexión ya está autenticada
   (`conn.characterId != null`).

## Modelo de estado (en memoria)

Una única zona ⇒ un único almacén. `movement` introduce el primer estado de
mundo vivo; cuando se construya el módulo `world` (paso 4) lo extenderá/absorberá
(mobs, loot en el suelo). Por ahora, mínimo:

```
PlayerState {
  characterId: string     // id estable (persistido); lo que ve el cliente
  name: string            // para mostrar sobre el personaje
  conn: ClientConnection  // a quién enviarle su copia del snapshot
  x, y: number            // posición autoritativa actual
  inputX, inputY: number  // última intención recibida (se aplica cada tick)
}
```

Almacén: `Map<characterId, PlayerState>` (los jugadores actualmente en la zona).

## El game loop (corazón del tiempo real)

Un `setInterval` a 15 Hz (`1000/15 ≈ 66 ms`). Cada tick:

```
1. dt = ahora - último_tick
2. para cada jugador en la zona:
     dir = normalizar(inputX, inputY)        // magnitud <= 1
     x += dir.x * MOVE_SPEED * dt
     y += dir.y * MOVE_SPEED * dt
     clamp(x, y) a [0, 1000]
3. construir snapshot = { tick, players: [{characterId, name, x, y}, ...] }
4. difundir el snapshot a todos los jugadores de la zona
```

Si la zona está vacía, el tick no difunde nada (pero el loop sigue vivo).
El loop se arranca una sola vez desde `index.ts`, junto al resto del ensamblaje.

## Protocolo — mensajes nuevos (`shared/types/protocol.ts`)

Fuente de verdad; el cliente GDScript debe replicarlos a mano (regla 6).

**Cliente → Servidor**
- `enterWorld` → payload vacío `{}`. Pide spawnear en la zona (requiere estar
  autenticado).
- `moveInput` → `{ dirX: number, dirY: number }`. Dirección deseada; cada
  componente en `[-1, 1]`. "Último gana": el servidor solo guarda la más
  reciente y la aplica cada tick (inundar mensajes no da ventaja).

**Servidor → Cliente**
- `worldSnapshot` → `{ tick: number, players: PlayerSnapshot[] }`. El latido del
  mundo, cada tick, y también inmediatamente al hacer spawn (para no esperar
  hasta 66 ms).
- `enterWorldResult` → `{ success: boolean, error?: string, you?: characterId }`.
  Confirma el spawn e indica al cliente cuál de los personajes del snapshot es
  el suyo (para centrar la cámara / distinguirse).

```
PlayerSnapshot { characterId: string, name: string, x: number, y: number }
```

Se añaden `enterWorld` y `moveInput` a `ClientMessageType`, y `worldSnapshot` y
`enterWorldResult` a `ServerMessageType`.

## Ciclo de vida del jugador en la zona

```
enterWorld (autenticado) → cargar pos de la BD → si es (0,0) [personaje nuevo],
    usar SPAWN_POINT → crear PlayerState → responder enterWorldResult(ok) +
    enviarle un worldSnapshot inicial. Aparecerá para los demás en el próximo tick.

moveInput → guardar (inputX, inputY) en su PlayerState. (El movimiento real
    ocurre en el tick, no aquí.)

desconexión → persistir su (x, y) en Postgres → quitarlo del almacén.
    Desaparecerá para los demás en el próximo snapshot.
```

Caso borde: si llega `enterWorld` para un `characterId` que ya está en la zona
(p. ej. doble login), la nueva conexión **reemplaza** a la antigua (gana la más
reciente) para no dejar un "fantasma".

## Persistencia (BD)

Se añade a `characterRepository.ts` una consulta de actualización:

```
updateCharacterPosition(characterId, x, y)  →  UPDATE characters SET pos_x, pos_y
```

Se llama al desconectar (y en el autosave opcional). La lectura al hacer spawn
reutiliza el personaje ya cargado por `auth` en el login si está disponible; si
no, se relee.

## Cambio necesario en la capa de red (`network`)

Hoy el cierre de conexión en `server.ts` solo hace `registry.remove`. `movement`
necesita enterarse para persistir la posición y quitar la entidad. Propuesta
**mínima y genérica** (no acopla la red al juego): añadir a `NetworkServer` un
registro de callbacks `onDisconnect(handler)`, que el `close` del socket invoca
antes de `registry.remove`. `movement` registra ahí su limpieza. Esto cumple la
nota ya escrita en `modulo_red.md`: *"cierra → registry.remove (más tarde: world
quita su entidad)"*.

## Frontera autoritativa (regla 7)

- El cliente **nunca** envía posición; solo dirección. El servidor la normaliza
  (no se puede pedir magnitud > 1), la integra a velocidad fija y la recorta a
  la zona. ⇒ Imposible teletransporte, speed-hack o salir del mapa.
- `enterWorld`/`moveInput` de una conexión **no autenticada** se ignoran.
- El servidor es la única fuente de la posición; el cliente solo la renderiza.

## Componentes (`server/src/modules/movement/`)

| Archivo | Responsabilidad |
|---|---|
| `zoneState.ts` | Almacén en memoria (`Map<characterId, PlayerState>`): add/remove/get/values. El "mundo vivo" mínimo. |
| `gameLoop.ts` | El tick a 15 Hz: integra posiciones y difunde `worldSnapshot`. `startGameLoop(...)`. |
| `movementHandlers.ts` | Handlers de `enterWorld` y `moveInput`; validación de input y de que la conexión esté autenticada. `registerMovementHandlers(router, ...)`. |

`index.ts` ensambla: registra los handlers y arranca el game loop.

## Qué se recorta / difiere (fuera de este módulo)

- Colisiones contra geometría, obstáculos, paredes (zona plana en el MVP).
- Deltas / compresión / "interest management" (snapshot completo por ahora).
- Reconciliación y predicción del lado cliente (el cliente interpola; la
  predicción con `seq` de input se puede añadir luego sin tocar el servidor).
- `facing`/orientación explícita (el cliente la deduce de la dirección; se
  formalizará cuando combate la necesite).
- Múltiples zonas (una sola en el MVP).

## Milestone de prueba (cómo validaremos, en local)

Análogo al `test-auth-client.mjs`: un script que abre **dos** clientes,
registra/loguea a ambos, cada uno hace `enterWorld`, uno envía `moveInput` un
rato, y se comprueba que:

1. Ambos aparecen en el `worldSnapshot` del otro.
2. La `x/y` del que se mueve cambia de forma coherente con la velocidad
   (ni más rápido que `MOVE_SPEED`, ni fuera de `[0,1000]`).
3. El que no envía input permanece quieto.
4. Al desconectar uno, desaparece del snapshot del otro y su posición queda
   persistida en Postgres (reconectar + `enterWorld` lo recupera donde estaba).
