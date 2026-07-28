# Módulo de combate (`combat`) — Diseño

> Estado: **CONFIRMADO (2026-07-28), en implementación.** Paso 5 del orden de
> construcción (`mvp_scope.md`). Versión MVP de la spec completa "Sistema de
> combate y cálculo de daño a mobs — Zetta" (aportada por el desarrollador;
> resumida abajo). Se apoya en `world.damageMob` (ver `modulo_world.md`).

## Responsabilidad

Resolver, de forma **autoritativa**, el ataque básico de un jugador sobre un
mob: validar la jugada, calcular el daño (RNG en el servidor, regla 7),
aplicarlo vía `world.damageMob`, y otorgar XP/niveles al matar.

**No es su trabajo:** drops/loot y recogida (módulo `inventory`, paso 6), el HP
de los mobs (lo guarda `world`), ni animaciones (cliente).

## Relación con la spec completa

La fórmula general del juego completo es:

```
D_final = (((Ataque + Bonif_Arma) - Def_Mob) * M_crit) * V
```

con validación de rango, Precisión vs Evasión, crítico, variación ±5%, XP al
mayor daño, tabla de drops y respawn. El MVP conserva **la misma forma de la
ecuación** y recorta las piezas que dependen de sistemas aún no construidos:

| Pieza | Juego completo | MVP | Se difiere a |
|---|---|---|---|
| Ataque del jugador | Stats + arma + encantamiento | **Fórmula por nivel**: `ATK = 10 + nivel*3` | Fase 1 (armas/stats) |
| Defensa del mob | Def física + res mágica | **`defense` fijo por plantilla** | — |
| Daño mágico | Sí | **No** (Guerrero = físico) | Fase 1 (otras clases) |
| Precisión vs Evasión | Sí | **No: siempre golpea** | Fase 1 |
| Crítico | Índice por stats | **10% fijo, x1.5** | Fase 1 |
| Variación V | ±5% | **±5% (igual)** | — |
| XP | Al mayor daño (grupo) | **Al golpe final (last-hit)** | Fase 1 |
| Drops | Tabla de drop, Kripv, ítems | **Nada** (solo muerte) | `inventory` (paso 6) |
| Muerte/respawn | Igual | Ya lo hace `world` | — |

## La fórmula del MVP (RNG SIEMPRE en el servidor)

```
base   = max(1, ATK_jugador - defense_mob)      // mitigación, mínimo 1
M_crit = (rand < 0.10) ? 1.5 : 1.0              // crítico 10%, x1.5
V      = uniforme en [0.95, 1.05]               // variación ±5%
D      = max(1, round(base * M_crit * V))
```

`ATK_jugador = 10 + nivel*3` (nivel 1 → 13). Placeholders tuneables, todos en
`combat/constants.ts`.

## Flujo del ataque (validaciones en orden)

```
cliente envía attack { targetMobId }
  1. ¿Conexión autenticada y jugador en la zona?      si no → ignorar/error
  2. ¿Cooldown de ataque cumplido? (800 ms)           si no → "en enfriamiento"
  3. ¿El mob existe y está vivo?                      si no → "objetivo no válido"
  4. ¿En rango? dist(jugador, mob) <= 80 unidades     si no → "fuera de rango"
  5. rollDamage() → world.damageMob(mobId, D)
  6. si killed: XP (xpReward del mob) → applyExperience (curva, cap nivel 10)
     → persistir exp/nivel en Postgres (por muerte, no por tick)
  7. responder attackResult al atacante y difundir combatEvent a la zona
```

El cooldown vive en un `Map<characterId, epoch>` propio de combat (se limpia en
`onDisconnect`); no contamina el `PlayerState` de movement.

## Progresión (mínima, placeholder)

- `xpToNext(nivel) = nivel * 100` (nivel 1→2 con 100 XP = 4 slimes).
- Cap **nivel 10** (`mvp_scope`); al llegar, la XP deja de acumularse.
- XP de mobs: slime 25, lobo 60 (nuevo campo `xpReward` en la plantilla).
- Se añade `defense` a la plantilla del mob: slime 3, lobo 6.
- `level`/`experience` se añaden al `PlayerState` en memoria (cargados en
  `enterWorld`) y se persisten con `updateCharacterProgress` al matar.

## Protocolo — mensajes nuevos (`shared/types/protocol.ts`)

**Cliente → Servidor**
- `attack` → `{ targetMobId: string }` (la "selección de objetivo" es el id).

**Servidor → Cliente**
- `attackResult` → `{ success, error? }`: respuesta directa al atacante
  (fallos de validación incluidos).
- `combatEvent` → `{ attackerId, mobId, damage, crit, killed, mobHpLeft,
  xpGained, attackerLevel, attackerExperience }`: difundido a TODA la zona
  (para números de daño flotantes y feedback en todos los clientes).

El HP bajando y el mob desapareciendo ya viajan en `worldSnapshot` (world).

## Cambios en otros módulos

- `world/mobTypes.ts`: campos `defense` y `xpReward` en `MobTemplate`.
- `world/worldState.ts`: accesor de lectura `get(mobId)` (combat necesita la
  posición del mob para el rango).
- `movement/zoneState.ts`: `level` y `experience` en `PlayerState`.
- `movement/movementHandlers.ts`: `enterWorld` los carga del personaje.
- `auth/characterRepository.ts`: `updateCharacterProgress(id, level, exp)`.

## Componentes (`server/src/modules/combat/`)

| Archivo | Responsabilidad |
|---|---|
| `constants.ts` | Placeholders tuneables: rango, cooldown, crit, variación, fórmulas de ATK y curva de XP, cap de nivel. |
| `combatMath.ts` | Funciones **puras**: `rollDamage(atk, def, rng)` y `applyExperience(nivel, exp, ganada)`. RNG inyectable para tests. |
| `combatHandlers.ts` | Handler de `attack`: validaciones en orden, aplicar daño, XP, persistir, responder/difundir. |

## Frontera autoritativa (regla 7)

- El cliente solo envía `attack {targetMobId}`: **nunca** daño, crítico ni XP.
- Todas las tiradas (crit, variación) son `Math.random` **del servidor**.
- Rango y cooldown se validan contra el estado del servidor (posiciones de
  `zone`/`world`), no contra lo que diga el cliente.

## Milestone de prueba

1. **Unit (tsx)**: `rollDamage` respeta mínimo 1, rangos con RNG forzado
  (crit sí/no, V extremos); `applyExperience` sube nivel, respeta el cap.
2. **E2E (WS)**: un cliente entra, ataca fuera de rango (falla), camina hasta
  el slime, spamea (cooldown rechaza), lo mata a golpes legales, gana 25 XP,
  el mob sale del snapshot y **reaparece** tras su respawn; al reconectar, la
  XP quedó persistida.
