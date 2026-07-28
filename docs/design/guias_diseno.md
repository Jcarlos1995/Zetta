# Guías de diseño — MMORPG

Este documento reúne todas las guías oficiales de diseño confirmadas hasta
el momento. Debe consultarse antes de programar cualquier módulo relacionado
con estos sistemas. Ver también CLAUDE.md en la raíz del proyecto para el
contexto general, el stack y las reglas de trabajo.

## Estructura de carpetas del proyecto

```
mmorpg-project/
│
├── client/                    # Proyecto Godot 4
│   ├── scenes/
│   │   ├── player/
│   │   ├── world/
│   │   ├── ui/
│   │   └── combat/
│   ├── scripts/
│   │   ├── networking/        # Cliente de conexión al servidor
│   │   ├── player/
│   │   ├── inventory/
│   │   └── combat/
│   └── assets/
│       ├── sprites/
│       ├── audio/
│       └── maps/
│
├── server/                    # Servidor autoritativo Node.js + TypeScript
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/           # Login, sesiones, cuentas
│   │   │   ├── movement/       # Posición y sincronización de jugadores
│   │   │   ├── combat/         # Sistema de combate
│   │   │   ├── inventory/      # Items, equipo
│   │   │   ├── chat/           # Chat en tiempo real
│   │   │   └── world/          # Estado del mundo, zonas, NPCs
│   │   ├── db/                 # Conexión y modelos PostgreSQL
│   │   ├── cache/               # Redis
│   │   ├── network/             # WebSocket server
│   │   └── index.ts
│   ├── package.json
│   └── tsconfig.json
│
├── shared/                     # Tipos y constantes compartidas cliente-servidor
│   ├── types/
│   └── constants/
│
├── docs/
│   └── design/
│       ├── guias_diseno.md      # Este archivo
│       ├── mvp_scope.md         # Alcance de la primera versión jugable (pendiente)
│       ├── modulo_movimiento.md
│       ├── modulo_combate.md
│       ├── modulo_inventario.md
│       └── modulo_chat.md
│
└── CLAUDE.md                    # Instrucciones para Claude Code
```

---

## 1. Grupos de mobs, bosses y zonas
- ~20 grupos de mobs distintos al inicio, con diferentes tipos para lograr
  una dificultad real y variada.
- 5 bosses grandes. Cada boss dropea SOLO 3 armas (siempre aleatorias, del
  nivel más alto del juego).
- El mundo está dividido en zonas que se van desbloqueando mediante mapas;
  los jugadores acceden a cada mapa/zona subiendo de nivel.

---

## 2. Personajes, clases y habilidades

El juego cuenta con 5 clases principales. Cada personaje comienza con su clase
base y, al alcanzar los hitos de nivel, puede especializarse mediante un
cambio de clase en una de dos ramas evolutivas.

### 2.1 Guerrero (Blader)
Rol: Daño Físico Cuerpo a Cuerpo / Tanque Secundario.
Arma principal: Espada a 2 Manos o Lanza.
Especialista en combate cercano con alta resistencia y daño en área.
- Evoluciones: Espadachín (daño de ráfaga, espada a 2 manos) / Lancero
  (mayor alcance, control de masas / stun).
- Activas ofensivas: estocadas pesadas, giro en área (Spin Attack), golpes
  cargados que rompen defensa.
- Utilitarias: embestidas para acortar distancia y aturdir.
- Buffs: daño físico temporal y resistencia al derribo.
- Pasivas: Fuerza, Daño Físico y HP máximo permanentes.

### 2.2 Paladín
Rol: Tanque Defensivo Principal / Soporte de Grupo.
Arma principal: Espada de 1 Mano y Escudo.
El baluarte defensivo del equipo, alta supervivencia y mitigación de daño.
- Evoluciones: Defensor (mitigación máxima, agro, bloqueo con escudo) /
  Cruzado-Sacro (híbrido: auras de soporte + daño divino).
- Activas ofensivas: golpes con escudo, estocadas sagradas, ataques en área
  de luz.
- Utilitarias/soporte: Taunt (provocación) y barreras de protección.
- Buffs: auras que aumentan defensa física/mágica de aliados.
- Pasivas: Defensa Física, Tasa de Bloqueo y Resistencia Mágica permanentes.

### 2.3 Vagabundo (Rogue)
Rol: DPS Físico de Alta Agilidad y Evasión.
Arma principal: Dagas o Espadas Cortas.
Combatiente veloz centrado en movilidad, evasión y críticos devastadores.
- Evoluciones: Asesino (sigilo, ataques por la espalda, crítico extremo) /
  Duelista-Dual (doble arma, velocidad de ataque, combos rápidos).
- Activas ofensivas: ráfagas de estocadas, cortes sangrientos (DoT), ataques
  desde sigilo.
- Utilitarias: modo sigilo, escape, ceguera/desorientación.
- Buffs: Velocidad de Ataque, Tasa de Crítico y Evasión temporales.
- Pasivas: Agilidad, Prob. de Crítico y Evasión Base permanentes.

### 2.4 Arquera (Bowmistress)
Rol: DPS Físico a Distancia.
Arma principal: Arco.
Daño constante a objetivos individuales o grupos, antes de que se acerquen.
- Evoluciones: Cazadora (precisión larga distancia, daño ráfaga a un
  objetivo) / Guardiana (AoE, lluvia de flechas, control de multitudes).
- Activas ofensivas: disparo penetrante, lluvia de flechas en área, disparos
  cargados.
- Utilitarias: flechas de ralentización, trampas de inmovilización, retroceso.
- Buffs: Precisión, Alcance de Disparo y Daño Crítico temporales.
- Pasivas: Destreza, Distancia de Ataque y Velocidad de Movimiento permanentes.

### 2.5 Mística (Mystic)
Rol: Caster Mágico / Curadora (Healer) y Elementalista.
Arma principal: Cetro o Bastón Mágico.
Combina dominio de elementos mágicos con curación y soporte vital.
- Evoluciones: Sacerdotisa (curación masiva, escudos sagrados,
  resurrección) / Elementalista (daño mágico AoE: Fuego, Hielo, Rayo).
- Activas ofensivas: descargas de fuego, ráfagas de hielo (congelamiento),
  rayos en cadena.
- Utilitarias/curativas: curación individual/grupal, escudos mágicos,
  remoción de estados alterados.
- Buffs: Ataque Mágico, Salud Máxima y Regeneración vía bendiciones.
- Pasivas: Poder Mágico (Inteligencia), Salud/Maná Máximo y Reducción de
  Costo de Maná permanentes.

---

## 3. Progresión, nivel máximo e hitos de evolución

### 3.1 Nivel máximo (Level Cap)
- Nivel Máximo de Personaje: 70. Límite para desbloquear todo el potencial de
  habilidades, puntos de atributo y equipamiento final.

### 3.2 Hitos de evolución (cambios de clase)
La evolución se realiza al alcanzar tres hitos mediante misiones de cambio
de clase (Class Change Quest):
- Primera Evolución — Nivel 20 (Especialización Inicial): el personaje deja
  el aprendizaje básico y accede a su primera rama de combate. Se
  desbloquean las primeras habilidades activas especializadas y se define
  la orientación del arma principal.
- Segunda Evolución — Nivel 45 (Especialización Avanzada): se elige la rama
  definitiva (ej. Espadachín o Lancero en el Guerrero; Asesino o Duelista en
  el Vagabundo; Sacerdotisa o Elementalista en la Mística). Se desbloquean
  las habilidades más poderosas de esa rama y títulos avanzados.
- Tercera Evolución — Nivel 65 (Maestría / Promoción Superior): rango
  superior dentro de la clase elegida. Desbloquea las Habilidades
  Definidoras (Ultimate Skills) y acceso al equipamiento de grado máximo.

### 3.3 Resumen de progresión por niveles
- Niveles 1-19: aprendizaje base del personaje.
- Nivel 20: 1.ª Evolución (elección de primera especialización).
- Niveles 21-44: habilidades intermedias y equipamiento medio.
- Nivel 45: 2.ª Evolución (elección de rama definitiva).
- Niveles 46-64: potenciación de la rama especializada, contenido avanzado.
- Nivel 65: 3.ª Evolución (maestría y habilidades Definidoras).
- Niveles 66-70: progresión final hacia el Nivel Máximo (Endgame / PvP masivo).

---

## 4. Sistema de drop

### 4.1 Tipos de botín (drop)
Al eliminar enemigos se pueden obtener las siguientes categorías:
- Kripv (moneda base): cae directamente al suelo al ser derrotado el enemigo.
- Equipamiento: armas, armaduras y piezas de joyería, organizadas según su
  escala de rareza: Común, Raro, Épico, Legendario, Ultra y Absolute.
- Consumibles: pociones de salud/maná, pergaminos de encantamiento y gemas.

Al dropearse, el ítem genera sus stats de forma aleatoria dentro de rangos
que se definirán por tipo de ítem y rareza (pendiente de definir valores
numéricos concretos).

### 4.2 Factores que influyen en la tasa de drop

Diferencia de nivel (penalización por nivel):
- Mismo nivel o cercano (±5 niveles): tasa de drop base normal (100%).
- Diferencia moderada (6 a 10 niveles por encima del objetivo): la
  probabilidad de botín comienza a decrecer gradualmente.
- Diferencia alta (+10 niveles sobre el monstruo): penalización severa; la
  probabilidad de recibir Kripv u objetos cae drásticamente a 0%.

Tipo y clasificación del enemigo:
- Monstruos Normales: probabilidad estándar de drop de consumibles y piezas
  comunes.
- Monstruos Elite / Campeones: mayor cantidad de Kripv y mayor tasa de
  objetos raros.
- Jefes de Mazmorra y Jefes de Campo (World Bosses): dropean garantizado
  equipo de alto nivel, materiales de fabricación raros y libros de
  habilidades.

### 4.3 Materiales de encantamiento
- Por ahora: los dropean los mobs (igual que las armas).
- Más adelante: también se podrán comprar con moneda del juego en una tienda
  especial de un NPC. (Pendiente de diseñar cuándo/cómo se habilita esto.)

---

## 5. Sistema de encantamiento / refinamiento

El sistema de encantamiento o refinamiento numérico (+1, +2, +3...) permite
incrementar los atributos base de ataque en armas y de defensa en armaduras.
Aplica con las MISMAS probabilidades para armas y armaduras. Rango: +0 a +15.

### 5.1 Tipos de pergaminos (consumibles principales)
- Pergamino de Encantamiento para Armas: aumenta el ataque físico o mágico.
- Pergamino de Encantamiento para Armaduras: aumenta la defensa base.

### 5.2 Niveles de riesgo y probabilidades
- Rango Inicial (+0 a +7): tasa de éxito 60%.
  - Fallo estándar: el pergamino se consume, el ítem mantiene su nivel.
  - Ruptura: hay probabilidad de destrucción del ítem según el nivel.
- Rango Medio (+7 a +9): tasa de éxito 40%.
  - Fallo estándar: el pergamino se consume, el ítem mantiene su nivel.
  - Ruptura: mayor probabilidad de que el objeto se destruya por completo
    y desaparezca del inventario.
- Rango Alto (+9 en adelante): tasa de éxito 15%.
  - En la gran mayoría de intentos fallidos SIN protección, el ítem se
    destruye definitivamente.

### 5.3 Ítems auxiliares de encantamiento
- Protector de Encantamiento (Protective Scroll): si el intento falla, evita
  que el objeto se rompa. El ítem conserva su nivel o evita la destrucción
  total. Indispensable para refinar equipo valioso.
- Piedra de la Suerte (Lucky Stone): consumible opcional que se añade durante
  el intento para incrementar el % de éxito. Se puede combinar con el
  Protector.

### 5.4 Regla de oro
Usar siempre un Protector de Encantamiento en ítems valiosos, especialmente
al intentar superar el rango inicial (+7 en adelante), para evitar la pérdida
definitiva del objeto.

### 5.5 Escala de colores de brillo por rango
El nivel de encantamiento de un arma o armadura se puede deducir visualmente
por su brillo:
- Rango Inicial (+0 a +7): Azul Celeste. Resplandor constante y limpio
  alrededor de la superficie del ítem.
- Rango Medio (+7 a +9): Morado / Violeta Intenso. Aura vibrante con
  pequeños destellos luminosos visibles a gran distancia.
- Rango Alto (+9 a +10): Dorado Resplandeciente. Radiación de luz dorada muy
  brillante, con partículas flotantes y estelas luminosas al realizar
  movimientos o ataques.
- Tramo Final (+10 a +15 / máximo): Dorado muy brillante con rayas negras
  muy visibles recorriendo el ítem, distinguiéndolo claramente del rango
  anterior como el nivel más alto posible de encantamiento.

---

## Pendientes de diseño (identificados pero no definidos aún)
- MVP scope (alcance reducido para la primera versión jugable).
- Valores numéricos concretos de balance: stats por rareza, daño base por
  clase, HP/defensa por nivel, etc.
- Economía / comercio entre jugadores.
- Sistema de PvP (mencionado como parte del endgame, sin detalles aún).
- Gremios/clanes.
- Contenido de grupo (dungeons) y reparto de loot en grupo.
- Crafting/profesiones (relacionado con los "materiales de fabricación
  raros" de los World Bosses).
- Sistema de misiones/quests más allá de las Class Change Quest.

## 6. Jugabilidad y controles

### 6.1 Perspectiva y cámara en 3.ª persona
- Rotación de cámara: mantener clic derecho + mover ratón (360°).
- Zoom: rueda del ratón (scroll).
- Fijación de objetivo: clic izquierdo sobre enemigo o jugador.

### 6.2 Movimiento del personaje
- W/S: adelante/atrás. A/D: girar izquierda/derecha.
- Clic izquierdo en suelo: movimiento point & click.
- Espacio: saltar. X: sentarse/descansar (acelera regen HP/MP).
- R: alternar correr/caminar.
- Z (o doble clic izq.): auto-ataque físico.
- V (o espacio sobre ítem): recoger botín del suelo.

### 6.3 Habilidades y consumibles
- Barra principal (teclas 1-0): asignadas arrastrando desde el menú de
  habilidades (K). Teclas 1-6: rotación de habilidades activas (combos,
  stuns). Teclas 7-0: buffs temporales y consumibles de emergencia.
- Barra secundaria (F1-F12): segunda línea de habilidades pasivas, auras
  o soporte.

### 6.4 Atajos de interfaz
I: Inventario. K: Habilidades. C: Ficha de personaje. Q: Misiones.
M: Mapa/minimapa. F: Lista de amigos. G: Ventana de gremio.

## 7. Sistema integrado del juego: Zetta (resumen general)

### 7.1 Generalidades y progresión
- Nombre del juego: Zetta.
- Nivel máximo (Level Cap): 70.
- Moneda base: Kripv.
- Rareza de equipamiento: Común, Raro, Épico, Legendario, Ultra, Absolute.

### 7.2 Clases y evoluciones
5 clases principales con 3 hitos de evolución mediante misiones (nivel 20,
45 y 65) — ver sección 2 para el detalle completo de cada clase.

### 7.3 Encantamiento y brillo
Refinamiento de +0 a +15 (NO +10) usando Pergaminos, Protectores y Piedras
de la Suerte — ver sección 5 para el detalle completo de probabilidades y
la escala de brillo (incluyendo el tramo final +10 a +15 con rayas negras).

### 7.4 PvP y Karma
- Activación de PK (Player Kill) a partir de nivel 20.
- Atacar inocentes acumula Puntos de Infamia (Karma Negativo).
- Penalizaciones de Karma: mayor riesgo de perder durabilidad/objetos al
  morir, y hostilidad de guardias en ciudades.

### 7.5 Gremios y asedios (GvG)
- Creación de gremio a nivel 20, pagando un costo en Kripv.
- Asedios semanales por el control del Castillo de Zetta.
- Beneficios: recaudación de impuestos en Kripv y acceso a mazmorras
  exclusivas.

### 7.6 Economía, mascotas y monturas
- Tiendas personales y Casa de Subastas centralizada en Kripv.
- Mascotas (Pets): recogida automática de Kripv/botín y bonificadores
  pasivos.
- Monturas: incremento de velocidad de movimiento en el mapa.

### 7.7 Jugabilidad y controles
Ver sección 6 para el detalle completo de cámara, movimiento y atajos.