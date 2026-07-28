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
* Módulo en desarrollo: ninguno (siguiente: auth + db).
* Próximo paso: diseñar e implementar el módulo auth + db (login y
persistencia de cuenta/personaje en PostgreSQL, sesión en Redis).

