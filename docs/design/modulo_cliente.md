# Cliente Godot mínimo (`client`) — Diseño

> Estado: **CONFIRMADO (2026-07-28), en implementación.** Primer cliente
> visual: login, mundo, movimiento WASD y ataque con clic. Regla 6: este
> cliente REPLICA a mano el protocolo de `shared/types/protocol.ts`; cualquier
> cambio allí obliga a actualizar aquí.

## Objetivo

Ver y jugar lo que el servidor ya valida por tests: entrar con una cuenta,
aparecer en la zona, moverse con WASD viendo a los demás en tiempo real, y
atacar mobs con clic (daño flotante, muerte, respawn). Sin arte: formas
geométricas (círculos con nombre y barra de vida).

## Decisiones

1. **WASD libre en 8 direcciones** (vista cenital). El esquema completo de la
   guía (6.2: A/D girar, point&click, saltar, sentarse, correr) se DIFIERE:
   es reinterpretación de input del cliente y no toca el protocolo.
2. **El cliente es tonto (regla 7):** envía intención (`moveInput`) y objetivo
   (`attack`); NUNCA posición, daño ni XP. Renderiza lo que dice el
   `worldSnapshot` interpolando entre ticks (~15 Hz → suave a 60 fps).
3. **UI construida por código** (sin .tscn complejos): las escenas son un nodo
   raíz + script. Menos fricción para editar/revisar en texto.
4. **Zona 0..1000 mapeada 1:1 a píxeles**; cámara sigue al personaje propio.
5. **Selección de objetivo = clic sobre el mob** (guía 6.1): se envía
   `attack { targetMobId }` del mob más cercano al clic (radio de tolerancia).
6. **URL del servidor** en una constante de `network_client.gd`:
   `ws://192.168.1.13:8080` (IP LAN de la laptop-servidor). Para probar en la
   propia laptop se cambia a `ws://localhost:8080`.

## Estructura (carpeta `client/`)

| Archivo | Responsabilidad |
|---|---|
| `scripts/networking/network_client.gd` | **Autoload** (singleton). Envuelve `WebSocketPeer`, habla `{type,payload}` JSON y re-emite cada mensaje como señal Godot (`auth_result`, `enter_world_result`, `world_snapshot`, `attack_result`, `combat_event`). Espejo GDScript del protocolo. |
| `scenes/ui/login.tscn` + `scripts/ui/login.gd` | Formulario usuario/contraseña con botones Entrar y Registrar. Éxito → cambia a la escena del mundo. |
| `scenes/world/world.tscn` + `scripts/world/world.gd` | Escena principal: reconcilia el snapshot (crear/mover/borrar entidades por id), input WASD → `moveInput` (solo al cambiar), clic → `attack`, daño flotante en `combat_event`, HUD con nivel/XP. |
| `scripts/world/entity.gd` | Nodo visual genérico (jugador o mob): círculo + nombre + barra de HP (mobs), con interpolación hacia la posición del servidor. |

## Flujo

```
login.tscn: conectar → login/register → authResult(ok) → guardar personaje
  → cambiar a world.tscn
world.tscn: enterWorld → enterWorldResult(you) → cada worldSnapshot:
  reconciliar jugadores y mobs (aparecen/desaparecen por id)
input: WASD → dir (-1..1) → moveInput SOLO si cambió desde el último envío
clic izq: mob más cercano al punto (≤ 30 px) → attack {targetMobId}
combatEvent: texto flotante de daño sobre el mob (amarillo normal, rojo crít);
  si killed y attackerId es el propio → actualizar HUD de nivel/XP
```

## Qué se difiere

Sprites/animaciones/audio · point&click y esquema completo de controles ·
predicción/reconciliación local (solo interpolación) · barra de habilidades,
inventario y demás UI de la guía (secciones 6.3/6.4) · pantalla de "crear
cuenta" nativa (se usa la web, ya operativa).

## Verificación

En la laptop (localhost) o desde el escritorio (`git pull`, abrir `client/` con
Godot 4.3+, F5): login con cuenta de la web, moverse con WASD, ver mobs, matar
un slime a clics (daño flotante, muerte, respawn a los 5 s) y ver la XP subir
en el HUD. Con 2 clientes: verse moverse mutuamente.

Requisito de red (desde el escritorio): regla de firewall en la laptop
(TCP 8080 entrada, perfil privado) — la crea el desarrollador a mano.
