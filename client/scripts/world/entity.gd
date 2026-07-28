extends Node2D
## Entidad visual genérica (jugador o mob): círculo con nombre y, si es mob,
## barra de vida. NO tiene lógica de juego: interpola hacia la posición que
## dicta el servidor (target_position) para verse suave entre ticks (~15 Hz).

const LERP_SPEED := 12.0 ## qué tan rápido persigue la posición del servidor

var display_name := ""
var color := Color.WHITE
var radius := 12.0
var show_hp := false
var hp := 0
var max_hp := 1
var target_position := Vector2.ZERO

func setup(p_name: String, p_color: Color, p_radius: float, p_pos: Vector2) -> void:
	display_name = p_name
	color = p_color
	radius = p_radius
	position = p_pos
	target_position = p_pos

func set_server_position(pos: Vector2) -> void:
	target_position = pos

func set_hp(p_hp: int, p_max: int) -> void:
	show_hp = true
	hp = p_hp
	max_hp = maxi(p_max, 1)
	queue_redraw()

func _process(delta: float) -> void:
	# Interpolación exponencial: suave y estable aunque el tick jitteree.
	position = position.lerp(target_position, 1.0 - exp(-LERP_SPEED * delta))

func _draw() -> void:
	draw_circle(Vector2.ZERO, radius, color)
	draw_arc(Vector2.ZERO, radius, 0.0, TAU, 32, color.darkened(0.4), 2.0)

	var font := ThemeDB.fallback_font
	draw_string(font, Vector2(-60, -radius - 8), display_name,
		HORIZONTAL_ALIGNMENT_CENTER, 120, 12, Color.WHITE)

	if show_hp:
		var w := radius * 2.0
		var frac := clampf(float(hp) / float(max_hp), 0.0, 1.0)
		var top := Vector2(-radius, radius + 4)
		draw_rect(Rect2(top, Vector2(w, 4)), Color(0, 0, 0, 0.6))
		draw_rect(Rect2(top, Vector2(w * frac, 4)), Color.LIME_GREEN if frac > 0.35 else Color.ORANGE_RED)
