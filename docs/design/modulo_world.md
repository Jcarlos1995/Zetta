# Módulo de mundo (`world`) — Diseño

> Estado: **CONFIRMADO (2026-07-28), en implementación.** Decisión clave
> cerrada: el game loop sube de `movement` a una simulación de zona en `world`.
> Paso 4 del orden de construcción (`mvp_scope.md`). Introduce los **mobs** en
> la zona única: existencia, HP, muerte y respawn. Se apoya en el game loop que
> nació en `movement` (ver `modulo_movement.md`) y prepara el terreno para
> `combat` (paso 5), que es quien realmente los matará.

## Responsabilidad

Mantener, de forma **autoritativa**, qué mobs hay vivos en la zona, dónde están
y cuánta vida les queda; y hacerlos **reaparecer** un tiempo después de morir.

Su trabajo:

1. Definir los **tipos de mob** del MVP (datos: nombre, nivel, HP máximo).
2. Hacer **spawn** de un conjunto fijo de mobs en posiciones fijas de la zona.
3. Guardar el **estado vivo** de cada mob (HP actual, vivo/muerto).
4. Exponer una operación para **aplicar daño** a un mob (la usará `combat`).
5. **Respawnear** un mob X segundos después de morir, con HP completo.
6. Aportar los mobs al **snapshot** que ya difunde el game loop.

**No es su trabajo:** calcular daño (eso es `combat`, regla 7), IA/persecución
o movimiento de mobs (los mobs están quietos en el MVP), ni drops/loot (eso es
`inventory`). `world` solo sabe *que un mob existe, dónde, con cuánta vida, y
cuándo revive*.

## Alcance del MVP (qué se recorta)

Según `mvp_scope.md`:

- **2 tipos de mob**, clasificación **Normal** (sin Elite ni Boss).
- **HP fijo** por tipo (sin stats aleatorios).
- **Posiciones fijas**, mobs **quietos** (sin IA ni movimiento — eso vendrá con
  `combat`/IA en Fase 1). En el MVP el jugador se acerca y ataca; el mob no huye
  ni persigue todavía.
- **Respawn simple**: temporizador fijo tras la muerte, reaparece en su sitio.
- **Sin drops todavía** (los añade `inventory` en el paso 6). Aquí un mob que
  muere solo desaparece y luego revive.

## Decisiones (a confirmar)

1. **`world` posee el estado vivo de los mobs; `combat` calculará el daño.**
   Frontera limpia (regla 7): `combat` decide *cuánto* daño hace un golpe (con
   su RNG), y llama a `world.damageMob(mobId, cantidad)`; `world` resta el HP,
   decide si murió y programa el respawn. El HP nunca lo toca el cliente.

2. **Los mobs son estado VOLÁTIL en memoria: no van a Postgres ni a Redis.**
   Con una sola instancia de servidor en el MVP, el estado de la zona vive en
   RAM. Si el servidor reinicia, los mobs simplemente vuelven a spawnear en su
   estado inicial. (Redis para estado de zona queda para cuando haya varias
   instancias; fuera del MVP.)

3. **El snapshot pasa a incluir mobs.** `WorldSnapshotPayload` gana un campo
   `mobs: MobSnapshot[]` junto al `players` que ya tenía. Solo se envían los
   mobs **vivos**; el cliente deduce muerte/respawn viendo qué `mobId` aparecen
   o desaparecen (mismo criterio que con los jugadores). Cambio de protocolo ⇒
   el cliente GDScript debe reflejarlo (regla 6).

4. **DECISIÓN CLAVE — el game loop sube de `movement` a una "simulación de zona"
   en `world`.** Hasta ahora el loop (15 Hz) vivía en `movement/gameLoop.ts` y
   solo movía jugadores. Ahora el tick debe: (a) integrar jugadores, (b)
   actualizar mobs (respawn), (c) construir un snapshot combinado (jugadores +
   mobs) y difundirlo. Ese loop ya no es "de movimiento": simula **toda la
   zona**. Propuesta: extraerlo a `world/zoneSimulation.ts` como orquestador;
   `movement` aporta funciones **puras** (`integratePlayers`, armado del trozo de
   jugadores), y `world` es el dueño del tick. Así, cuando llegue `combat`/IA,
   se engancha en el mismo tick sin volver a mover el loop.
   *Alternativa considerada y descartada:* dejar el loop en `movement` y que
   `world` se enganche por un hook `onTick`. Funciona, pero deja el loop del
   mundo "escondido" dentro de `movement`, lo cual confunde a medida que crezca.

## Modelo de estado (en memoria)

**Plantilla de mob** (datos estáticos; `combat`/`inventory` la extenderán luego
con daño, XP y tabla de drops):

```
MobTemplate {
  type: string     // "slime" | "lobo" (identificador del tipo)
  name: string     // nombre visible
  level: number
  maxHp: number
  respawnMs: number // cuánto tarda en revivir tras morir
}
```

**Punto de spawn** (una plantilla + una posición fija):

```
MobSpawn { spawnId: string, template: MobTemplate, x: number, y: number }
```

**Estado vivo** (uno por spawn; el mob "instancia" de ese punto):

```
MobState {
  mobId: string    // id estable de esta instancia (lo que ve el cliente)
  spawn: MobSpawn  // de dónde salió (para revivir en el mismo sitio)
  x, y: number
  hp: number
  alive: boolean
  respawnAt: number | null // epoch ms en que debe revivir (si está muerto)
}
```

Almacén `WorldState`: `Map<mobId, MobState>`, poblado al arrancar a partir de
una lista fija de `MobSpawn`. Los mobs muertos **siguen en el mapa** (para poder
revivirlos), pero se marcan `alive = false` y se **omiten del snapshot**.

## El tick de la simulación de zona (15 Hz)

```
cada tick:
  dt = ahora - último_tick
  1. movement.integratePlayers(zoneState, dt)      // jugadores
  2. para cada mob muerto con respawnAt <= ahora:   // respawn
       hp = maxHp; alive = true; respawnAt = null
  3. snapshot = { tick, players:[...], mobs:[...vivos...] }
  4. difundir snapshot a todos los jugadores presentes
```

`combat` (futuro) llamará a `world.damageMob(mobId, n)` fuera del tick, en
respuesta a un ataque; eso puede marcar un mob como muerto y fijar su
`respawnAt = ahora + respawnMs`. El respawn en sí ocurre en el tick (paso 2).

## API que `world` expone (para `combat`)

```
damageMob(mobId, amount) -> { hit: boolean, killed: boolean, hpLeft: number }
```

- Ignora mobs inexistentes o ya muertos (`hit: false`).
- Resta HP (mínimo 0). Si llega a 0: `alive = false`, `respawnAt = ahora +
  respawnMs`, `killed: true`. `combat` usará `killed` para dar XP/soltar loot.

## Protocolo — cambio (`shared/types/protocol.ts`)

Se añade el tipo `MobSnapshot` y el campo `mobs` al snapshot existente:

```
MobSnapshot { mobId: string, type: string, name: string,
              x: number, y: number, hp: number, maxHp: number, level: number }

WorldSnapshotPayload {
  tick: number,
  players: PlayerSnapshot[],
  mobs: MobSnapshot[]        // <-- nuevo
}
```

No hay mensajes nuevos cliente→servidor en este módulo (atacar es de `combat`).

## Frontera autoritativa (regla 7)

- El HP, la muerte y el respawn los decide **solo** el servidor. El cliente
  jamás envía "maté a este mob" ni su HP; solo renderiza lo que llega en el
  snapshot.
- `world` no confía en nadie para el daño: expone `damageMob`, pero la *cantidad*
  la calcula `combat` en el servidor (nunca el cliente).

## Componentes (`server/src/modules/world/`)

| Archivo | Responsabilidad |
|---|---|
| `mobTypes.ts` | Las 2 plantillas de mob del MVP y la lista fija de `MobSpawn` de la zona (datos/balance, tuneable). |
| `worldState.ts` | Almacén de mobs vivos: poblar al inicio, `damageMob`, respawn, y volcado a `MobSnapshot[]`. |
| `zoneSimulation.ts` | El tick a 15 Hz: orquesta integración de jugadores + respawn de mobs + snapshot combinado + broadcast. **Sustituye** al actual `movement/gameLoop.ts` como dueño del loop. |

Refactor asociado en `movement`: `gameLoop.ts` se reduce a funciones **puras**
reutilizables (`integratePlayers(zone, dt)` y el armado del trozo de jugadores
del snapshot); el `setInterval`/broadcast se va a `zoneSimulation`. `index.ts`
crea `WorldState`, registra los handlers de movimiento y arranca la simulación.

## Qué se difiere (fuera de este módulo)

- IA de mobs: persecución, aggro, huida, movimiento (Fase 1, con `combat`).
- Daño de mob a jugador (lo aplica `combat`).
- Drops/loot al morir (`inventory`, paso 6).
- Elite/Boss, ~20 grupos de mobs, zonas múltiples (Fases 1–2).
- Persistencia del estado de zona en Redis (multi-instancia; fuera del MVP).

## Milestone de prueba (cómo validaremos, en local)

1. **Presencia (WS, caja negra):** un cliente hace `enterWorld` y comprueba que
   el `worldSnapshot` incluye los N mobs esperados, cada uno con `hp == maxHp`
   en su posición de spawn.
2. **Muerte y respawn (unit, con tsx):** un test que importa `worldState`
   directamente: `damageMob` hasta matar un mob → deja de estar vivo (fuera del
   snapshot) → tras `respawnMs` y un tick de simulación, vuelve con HP completo.
   (El camino real "un jugador lo mata" se probará con `combat`, paso 5.)
