# Proyecto: MMORPG personal

## Contexto general

Este es un proyecto personal de un MMORPG desarrollado casi en su totalidad
con ayuda de Claude. El desarrollador tiene conocimientos de programación
pero no experiencia previa desarrollando MMOs, así que las explicaciones
de diseño son tan importantes como el código en sí.

## Stack

* Cliente: Godot 4 (GDScript)
* Servidor: Node.js + TypeScript, WebSockets para tiempo real
* Base de datos: PostgreSQL (datos persistentes), Redis (cache/sesiones)
* Arquitectura: servidor autoritativo (todo el estado del mundo vive en el
servidor, el cliente solo renderiza y envía inputs)

## Reglas de trabajo

1. NO generar código de un módulo sin antes explicar el diseño propuesto
y confirmar que tiene sentido. Un error de diseño en red o sincronización
es mucho más caro de arreglar después que uno de código.
2. Dividir siempre el trabajo en módulos pequeños e independientes
(ver carpeta server/src/modules/). No mezclar lógica de distintos
módulos en un mismo archivo o commit.
3. Antes de escribir código nuevo para un módulo, revisar si existe un
archivo de diseño correspondiente en docs/design/. Si no existe,
crearlo primero (aunque sea breve) antes de programar.
4. Priorizar un MVP con alcance reducido (una sola zona, pocos jugadores
simultáneos, mecánicas mínimas) antes de pensar en escalabilidad
(sharding, múltiples servidores, miles de usuarios).
5. Explicar el código generado, no solo entregarlo. El desarrollador debe
quedar en condiciones de depurar el sistema por su cuenta cuando algo
falle en producción.
6. Mantener sincronizados los tipos compartidos en shared/types/ entre
cliente y servidor para evitar inconsistencias.
7. Toda la validación de probabilidades, drops y encantamiento (RNG) debe
ejecutarse SIEMPRE en el servidor, nunca en el cliente — el cliente
solo debe mostrar el resultado que el servidor determina.

## Alcance general

* Jugadores simultáneos objetivo (fase inicial): 50. Se escalará más adelante,
pero NO diseñar aún para eso (sin sharding, sin múltiples servidores de zona).
* Entorno de desarrollo: local, en la computadora personal del desarrollador,
hasta que el juego esté listo para pasar a beta testers.

## Dónde encontrar el diseño detallado

Todas las guías oficiales de diseño (clases y habilidades, sistema de drop,
sistema de encantamiento/refinamiento, escala de brillo, progresión y
niveles, mobs/bosses/zonas) están en docs/design/guias\_diseno.md.
Consultar ese archivo antes de programar cualquier módulo relacionado.

## Estado actual del proyecto

(Actualizar esta sección a medida que avance el desarrollo)

* Fase: desarrollo del MVP. Estructura del proyecto creada (client/ Godot 4,
server/ Node+TS, shared/, docs/). MVP scope confirmado en
docs/design/mvp_scope.md (1 clase: Guerrero, nivel máx. 10, 1 zona, sin
encantamiento en el MVP). Pendientes: valores numéricos de balance.
* Módulo completado: network (transporte WebSocket + enrutado). Handshake
hello/welcome verificado. Ver docs/design/modulo_red.md.
* Módulo COMPLETADO y VERIFICADO end-to-end (2026-07-28, en la laptop):
auth + db (registro/login, persistencia de cuenta/personaje en PostgreSQL,
sesión en Redis). Ver docs/design/modulo_auth.md. Verificación runtime OK:
typecheck limpio, hashing scrypt, y test-auth-client.mjs pasa todo (registro,
persistencia del personaje tras reconexión, login correcto, y contraseña mala
rechazada con error genérico que no filtra existencia de usuario).
* Cómo verificar auth (pasos exactos): (1) en la raíz, `docker compose up -d`
(levanta Postgres 16 + Redis 7); (2) copiar server/.env.example a server/.env;
(3) `cd server && npm install && npm run dev`; (4) en otra terminal,
`node scripts/test-auth-client.mjs`. Debe registrar, reconectar, loguear,
confirmar persistencia del personaje y que una contraseña mala falla.
* Arquitectura de pruebas (decisión 2026-07-28): la LAPTOP hace de SERVIDOR
(corre el server Node + Docker con Postgres/Redis); el PC de escritorio hará
de CLIENTE (Godot) conectándose a ws://<IP-de-la-laptop>:8080. Motivo: el
Docker del PC de escritorio quedó inservible por un bug de sockets AF_UNIX en
Windows (cascada de sockets huérfanos indeleteables). En la laptop la
virtualización funciona y Docker arranca limpio. Abrir el puerto 8080 en el
Firewall de la laptop para el cliente; Postgres/Redis quedan internos.
* Módulo COMPLETADO y VERIFICADO end-to-end (2026-07-28, en la laptop):
movement — primer sistema en tiempo real; aquí nace el game loop (~15 Hz).
Modelo: cliente envía INTENCIÓN (moveInput {dirX,dirY} en [-1,1]), el servidor
integra la posición (velocidad fija 200 u/s, zona 0..1000, dt real) y difunde
un worldSnapshot completo cada tick. Spawn explícito con enterWorld; posición
viva en memoria (ZoneState), persistida a Postgres solo al desconectar. Ver
docs/design/modulo_movement.md. Verificación runtime OK: typecheck limpio y
test-movement-client.mjs pasa todo (2 clientes se ven, movimiento acotado por
MOVE_SPEED y por la zona, quieto sin input, y posición persistida al reconectar).
* Cómo verificar movement: con las bases y el server arriba (ver pasos de auth),
`node scripts/test-movement-client.mjs`.
* Módulo COMPLETADO y VERIFICADO end-to-end (2026-07-28, en la laptop):
world — mobs en la zona única (2 tipos: slime/lobo, 5 spawns fijos), con HP,
muerte y respawn simple por temporizador. Estado volátil en memoria (WorldState),
NO en BD. Expone damageMob(id,n) para que combat aplique daño (regla 7: world
guarda HP, combat calcula daño). Ver docs/design/modulo_world.md. DECISIÓN
ARQUITECTÓNICA: el game loop subió de movement a world/zoneSimulation.ts (ahora
simula toda la zona: integra jugadores + respawnea mobs + difunde un snapshot
combinado players+mobs cada tick). movement quedó con funciones puras en
playerSimulation.ts (gameLoop.ts eliminado). Verificación OK: typecheck limpio,
test-world-client.mjs (presencia de 5 mobs) y test-world-respawn.ts (ciclo
daño→muerte→respawn con tsx) pasan; auth y movement siguen verdes tras el refactor.
* Cómo verificar world: `node scripts/test-world-client.mjs` y
`npx tsx scripts/test-world-respawn.ts`.
* Web de registro (subida desde el escritorio, verificada en la laptop): el mismo
servidor sirve HTTP (GET /register, POST /api/register) y WS en el puerto 8080;
authService.ts es el núcleo compartido web+juego. Ver docs/design/modulo_web_registro.md.
* Módulo COMPLETADO y VERIFICADO end-to-end (2026-07-28, en la laptop):
combat — ataque básico sobre mobs (paso 5). El cliente solo envía
attack{targetMobId}; el servidor valida (autenticado, cooldown 800ms, mob vivo,
rango 80u) y calcula el daño con RNG propio: D = max(1, (ATK−def)) × M_crit × V,
con ATK = 10+nivel×3, crit 10% ×1.5, V ±5% (versión MVP de la spec completa de
combate Zetta; misma forma de ecuación, piezas recortadas documentadas). XP por
last-hit (slime 25, lobo 60), curva xpToNext = nivel×100, cap nivel 10,
persistencia inmediata de nivel/exp al matar. Mensajes nuevos: attack,
attackResult, combatEvent (difundido a la zona). Ver docs/design/modulo_combat.md.
Verificación OK: test-combat-math.ts (fórmula con RNG forzado, XP/cap) y
test-combat-client.mjs (rango, cooldown, muerte, XP, respawn, persistencia);
regresión de auth/movement/world en verde.
* Cómo verificar combat: `npx tsx scripts/test-combat-math.ts` y
`node scripts/test-combat-client.mjs`.
* Cliente Godot mínimo COMPLETADO y VERIFICADO end-to-end (2026-07-28, en el
ESCRITORIO con Godot 4.7.1, contra el servidor de la laptop por LAN).
Login/registro, movimiento WASD, ataque por clic, daño flotante y HUD
funcionando. BUG ENCONTRADO Y CORREGIDO en la verificación: el suelo de la
zona es un ColorRect (nodo Control) de 1000x1000; con el mouse_filter por
defecto (STOP) se tragaba TODOS los clics en la fase GUI y _unhandled_input
nunca se ejecutaba, así que el ataque por clic no hacía nada (el teclado sí
funcionaba porque WASD se lee por polling, no por eventos). Fix: asignar
ground.mouse_filter = Control.MOUSE_FILTER_IGNORE. LECCIÓN: cualquier Control
que se use como fondo/decorado en el mundo debe llevar MOUSE_FILTER_IGNORE.
El servidor NO tenía ningún fallo: test-combat-client.mjs pasó los 16 chequeos
contra la laptop antes de tocar el cliente. Login/registro, mundo con
reconciliación de worldSnapshot
(jugadores + mobs, interpolación), WASD libre → moveInput, clic sobre mob →
attack, daño flotante y HUD nivel/XP. UI construida por código; escenas
mínimas. Ver docs/design/modulo_cliente.md. La URL del servidor está en
client/scripts/networking/network_client.gd (SERVER_URL): ws://192.168.1.13:8080
(IP LAN de la laptop; usar ws://localhost:8080 si el server corre local).
* Cómo verificar el cliente (en el escritorio): (1) en la laptop, crear la regla
de firewall (PowerShell admin): New-NetFirewallRule -DisplayName "Zetta MMORPG
8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow -Profile
Private; (2) en el escritorio, git pull y abrir client/ con Godot 4.3+; (3) F5:
login con una cuenta (o crearla), moverse con WASD, matar un slime a clics
(daño flotante, respawn 5 s, XP en el HUD). Con 2 clientes: verse mutuamente.
* Próximo paso: verificar el cliente en el escritorio; luego módulo inventory +
drop (paso 6: Kripv e ítems al morir el mob, recogida) y chat (paso 7).

