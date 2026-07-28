# MVP Scope — Alcance mínimo jugable

> **Estado: PROPUESTA v0 — pendiente de confirmación del desarrollador.**
> Este documento define qué se construye PRIMERO y, sobre todo, qué se
> RECORTA del diseño completo (ver `guias_diseno.md`) para llegar cuanto
> antes a algo jugable con pocos jugadores conectados a la vez.

## Objetivo del MVP

Un **vertical slice**: la rebanada mínima de extremo a extremo que demuestra
que la arquitectura de **servidor autoritativo** funciona con **varios
jugadores reales conectados al mismo tiempo** en local.

No busca ser divertido ni completo. Busca validar lo más caro de arreglar
después: red, sincronización, persistencia y el bucle básico de juego.

## Bucle de juego objetivo (core loop)

1. El jugador se conecta y **autentica** (login simple).
2. Aparece (spawn) en **una única zona** compartida.
3. **Se mueve** y ve moverse a los demás jugadores en tiempo real.
4. **Ataca mobs**; el servidor calcula el daño y la muerte.
5. Al morir el mob, cae **Kripv (moneda)** y, a veces, un **ítem básico**.
6. El jugador **recoge** el loot y **sube de nivel** con la experiencia.
7. Puede **chatear** con los demás.
8. Al reconectar, su **personaje persiste** (posición, nivel, inventario).

Si esos 8 pasos funcionan con 2-3 clientes a la vez en local, el MVP cumplió.

---

## Qué se RECORTA para el MVP (y a qué fase se difiere)

| Sistema del diseño completo | En el MVP | Se difiere a |
| --- | --- | --- |
| **5 clases** con 2 ramas evolutivas c/u | **1 sola clase**, sin ramas | Fase 1: resto de clases · Fase 2: evoluciones |
| **Nivel máximo 70** | **Nivel máx. 10** (curva corta) | Fase 2: subir el cap |
| **Evoluciones nivel 20 / 45 / 65** (class change) | **Ninguna** | Fase 2 |
| **Árboles de habilidades** (activas, buffs, pasivas) | **1 ataque básico + 1 habilidad** | Fase 1: más skills |
| **~20 grupos de mobs** | **2 tipos de mob** | Fase 1: más mobs |
| **5 bosses** (drop garantizado) | **Ninguno** | Fase 2: bosses y su loot |
| **Zonas desbloqueables por nivel** | **1 zona fija** | Fase 2: mapas y desbloqueo |
| **6 rarezas** (Común→Absolute) | **1 rareza: Común** | Fase 1: Raro/Épico · Fase 3: resto |
| **Stats aleatorios por rareza** | **Stats fijos** por ítem | Fase 1: rangos aleatorios |
| **Penalización de drop por dif. de nivel** | **Regla binaria** (en rango: dropea; fuera: no) | Fase 1: curva gradual |
| **Clasificación de enemigos** (Normal/Elite/Boss) | **Solo Normal** | Fase 1: Elite · Fase 2: Boss |
| **Encantamiento +0 a +15** (pergaminos, protector, piedra suerte, ruptura, brillos) | **Nada** | Fase 1 (módulo aislado): versión mínima |
| **Joyería, armaduras múltiples** | **Solo 1 arma equipable** | Fase 1 |
| **Consumibles** (pociones, pergaminos, gemas) | **Solo poción de vida** | Fase 1 |
| PvP, gremios, dungeons, crafting, quests, comercio | **Nada** | Post-MVP (sin fecha) |

**Principio de recorte:** se conserva íntegro todo lo *estructural y caro de
cambiar* (red, autoridad del servidor, persistencia, sincronización). Se
recorta todo lo que es *contenido y balance* (más clases, más mobs, más
rarezas, más niveles), porque eso se añade luego sin rediseñar la base.

---

## Qué SÍ entra en el MVP (mínimos por módulo)

Mapea 1:1 con `server/src/modules/`:

- **auth** — Registro/login con usuario+contraseña. Sesión en Redis. Sin
  email, sin recuperación, sin roles.
- **movement** — Cliente envía inputs de movimiento; el servidor valida
  posición (autoritativo) y difunde a los demás a un *tick rate* fijo.
- **combat** — Selección de objetivo + ataque básico + 1 habilidad. El
  servidor calcula daño, HP y muerte. Fórmulas simples con stats fijos.
- **inventory** — Recoger loot del suelo, inventario básico, equipar 1 arma.
- **world** — Estado de la zona única: mobs vivos, su HP, respawn simple,
  loot en el suelo.
- **chat** — Un solo canal global de texto en tiempo real.

Infraestructura transversal (no son "módulos de juego" pero son parte del MVP):

- **db** — PostgreSQL: tablas `account`, `character`, `inventory_item`.
- **cache** — Redis: sesiones y, si hace falta, estado volátil de zona.
- **network** — Servidor `ws`, enrutador de mensajes, envoltura común de
  protocolo (`shared/types/protocol.ts`).

**RNG siempre en el servidor** (CLAUDE.md regla 7): la tirada de drop y de
daño la decide el servidor; el cliente solo muestra el resultado.

---

## Orden de construcción sugerido

Cada paso es un módulo pequeño con su propio doc de diseño en `docs/design/`
antes de programar (CLAUDE.md regla 3). Se construye de "abajo" (infra) hacia
"arriba" (jugabilidad):

1. **network + protocolo** — que un cliente Godot conecte y haga eco.
2. **auth + db** — login y persistencia de la cuenta/personaje.
3. **movement** — el primer sistema en tiempo real y sincronizado (el más
   delicado; conviene resolverlo temprano).
4. **world** — mobs en la zona con HP y respawn.
5. **combat** — atacar mobs y matarlos.
6. **inventory + drop** — que la muerte del mob genere loot recogible.
7. **chat** — el más simple; sirve de "postre" y de prueba de broadcast.

---

## Decisiones abiertas (necesito tu input)

1. **¿Qué clase implementamos primero?** Recomiendo **Guerrero (Blader)**:
   cuerpo a cuerpo, sin proyectiles ni curación, es el combate más simple de
   sincronizar. La Arquera (proyectiles) o la Mística (curas/AoE) añaden
   complejidad de red que conviene dejar para después.
2. **Nivel máximo del MVP:** propuse **10**. ¿Te sirve o prefieres otro?
3. **Tick rate del servidor** (frecuencia de actualización de estado):
   propongo empezar en **~10-15 ticks/segundo** para local. Se ajusta luego.
4. **¿Encantamiento mínimo dentro del MVP o ya en Fase 1?** Recomiendo
   **Fase 1**, como módulo aislado, una vez el core loop funcione.

---

## Fuera de alcance explícito (para que no haya dudas)

Sharding, múltiples servidores de zona, miles de usuarios, anti-cheat
avanzado, matchmaking, economía entre jugadores, y cualquier optimización de
escalabilidad. El objetivo declarado sigue siendo **50 jugadores en local**
(CLAUDE.md), y ni siquiera eso se optimiza aún: primero que funcione con 2-3.
