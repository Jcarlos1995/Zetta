extends Node2D
## Escena del mundo. El cliente NO simula nada (regla 7): reconcilia lo que
## llega en cada worldSnapshot (crear/mover/borrar entidades por id), envía
## intención WASD (moveInput) y objetivo de ataque (attack), y pinta feedback
## (daño flotante, HUD de nivel/XP).

const Entity := preload("res://scripts/world/entity.gd")

const ZONE_SIZE := 1000.0     ## espejo de ZONE_MAX del servidor (1 unidad = 1 px)
const CLICK_RADIUS := 30.0    ## tolerancia del clic para seleccionar un mob

var _players: Dictionary = {} ## characterId -> Entity
var _mobs: Dictionary = {}    ## mobId -> Entity
var _my_id := ""
var _last_dir := Vector2.ZERO
var _camera: Camera2D
var _hud: Label
var _status: Label

func _ready() -> void:
	_build_scenery()
	_build_hud()
	NetworkClient.enter_world_result.connect(_on_enter_world_result)
	NetworkClient.world_snapshot.connect(_on_world_snapshot)
	NetworkClient.attack_result.connect(_on_attack_result)
	NetworkClient.combat_event.connect(_on_combat_event)
	NetworkClient.disconnected.connect(_on_disconnected)
	NetworkClient.send_msg("enterWorld", {})

func _build_scenery() -> void:
	# Suelo y borde de la zona (0..1000 en ambos ejes).
	var ground := ColorRect.new()
	ground.color = Color(0.13, 0.16, 0.12)
	ground.position = Vector2.ZERO
	ground.size = Vector2(ZONE_SIZE, ZONE_SIZE)
	ground.z_index = -10
	# ColorRect es un Control y por defecto tiene mouse_filter = STOP: al cubrir
	# toda la zona se tragaría TODOS los clics en la fase GUI, y _unhandled_input
	# nunca llegaría a ejecutarse (el ataque por clic quedaría muerto).
	ground.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(ground)

	_camera = Camera2D.new()
	_camera.position = Vector2(ZONE_SIZE / 2.0, ZONE_SIZE / 2.0)
	_camera.zoom = Vector2(1, 1)
	add_child(_camera)
	_camera.make_current()

func _build_hud() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	_hud = Label.new()
	_hud.position = Vector2(12, 8)
	_hud.add_theme_font_size_override("font_size", 16)
	layer.add_child(_hud)
	_status = Label.new()
	_status.position = Vector2(12, 32)
	_status.add_theme_color_override("font_color", Color.INDIAN_RED)
	layer.add_child(_status)
	_refresh_hud(NetworkClient.my_character.get("level", 1),
		NetworkClient.my_character.get("experience", 0))

func _refresh_hud(level: int, experience: int) -> void:
	_hud.text = "%s — nivel %d · XP %d" % [
		NetworkClient.my_character.get("name", "?"), level, experience]

# --- red -> escena ----------------------------------------------------------

func _on_enter_world_result(payload: Dictionary) -> void:
	if payload.get("success", false):
		_my_id = str(payload.get("you", ""))
	else:
		_status.text = str(payload.get("error", "No se pudo entrar al mundo"))

func _on_world_snapshot(payload: Dictionary) -> void:
	_reconcile(_players, payload.get("players", []), "characterId", _make_player)
	_reconcile(_mobs, payload.get("mobs", []), "mobId", _make_mob)

	# La cámara sigue al personaje propio.
	if _players.has(_my_id):
		_camera.position = _players[_my_id].position

	# HP de los mobs (viaja en el snapshot).
	for m: Dictionary in payload.get("mobs", []):
		var ent: Node2D = _mobs.get(str(m["mobId"]))
		if ent:
			ent.set_hp(int(m["hp"]), int(m["maxHp"]))

## Snapshot completo: crea lo nuevo, mueve lo existente, borra lo ausente.
func _reconcile(store: Dictionary, rows: Array, id_key: String,
		maker: Callable) -> void:
	var seen := {}
	for row: Dictionary in rows:
		var id := str(row[id_key])
		seen[id] = true
		var pos := Vector2(float(row["x"]), float(row["y"]))
		if store.has(id):
			store[id].set_server_position(pos)
		else:
			var ent: Node2D = maker.call(row, pos)
			store[id] = ent
			add_child(ent)
	for id: String in store.keys():
		if not seen.has(id):
			store[id].queue_free()
			store.erase(id)

func _make_player(row: Dictionary, pos: Vector2) -> Node2D:
	var ent := Entity.new()
	var is_me := str(row["characterId"]) == _my_id
	ent.setup(str(row["name"]), Color.CYAN if is_me else Color.CORNFLOWER_BLUE, 12.0, pos)
	return ent

func _make_mob(row: Dictionary, pos: Vector2) -> Node2D:
	var ent := Entity.new()
	var color := Color.SEA_GREEN if str(row["type"]) == "slime" else Color.FIREBRICK
	ent.setup("%s Nv%d" % [str(row["name"]), int(row["level"])], color,
		10.0 if str(row["type"]) == "slime" else 14.0, pos)
	ent.set_hp(int(row["hp"]), int(row["maxHp"]))
	return ent

func _on_attack_result(payload: Dictionary) -> void:
	if not payload.get("success", false):
		_status.text = str(payload.get("error", ""))
		get_tree().create_timer(1.2).timeout.connect(
			func() -> void: _status.text = "")

func _on_combat_event(payload: Dictionary) -> void:
	var mob: Node2D = _mobs.get(str(payload.get("mobId", "")))
	if mob:
		_spawn_damage_text(mob.position, int(payload["damage"]),
			bool(payload.get("crit", false)))
	# Si el golpe es mío y mató, el servidor manda mi progresión actualizada.
	if str(payload.get("attackerId", "")) == _my_id and payload.get("killed", false):
		_refresh_hud(int(payload["attackerLevel"]), int(payload["attackerExperience"]))

func _spawn_damage_text(at: Vector2, damage: int, crit: bool) -> void:
	var label := Label.new()
	label.text = str(damage) + ("!" if crit else "")
	label.position = at + Vector2(-10, -30)
	label.add_theme_font_size_override("font_size", 20 if crit else 15)
	label.add_theme_color_override("font_color", Color.ORANGE_RED if crit else Color.GOLD)
	add_child(label)
	var tween := create_tween()
	tween.set_parallel(true)
	tween.tween_property(label, "position:y", label.position.y - 35.0, 0.7)
	tween.tween_property(label, "modulate:a", 0.0, 0.7)
	tween.chain().tween_callback(label.queue_free)

func _on_disconnected() -> void:
	_status.text = "Conexión perdida con el servidor."

# --- input -> red -----------------------------------------------------------

func _process(_delta: float) -> void:
	# WASD libre en 8 direcciones (MVP; el esquema completo de la guía 6.2 se
	# difiere). Solo se envía moveInput cuando la intención CAMBIA.
	var dir := Vector2.ZERO
	if Input.is_physical_key_pressed(KEY_W):
		dir.y -= 1
	if Input.is_physical_key_pressed(KEY_S):
		dir.y += 1
	if Input.is_physical_key_pressed(KEY_A):
		dir.x -= 1
	if Input.is_physical_key_pressed(KEY_D):
		dir.x += 1
	if dir != _last_dir:
		_last_dir = dir
		NetworkClient.send_msg("moveInput", {"dirX": dir.x, "dirY": dir.y})

func _unhandled_input(event: InputEvent) -> void:
	# Clic izquierdo = seleccionar y atacar el mob más cercano al punto (6.1).
	if event is InputEventMouseButton and event.pressed \
			and event.button_index == MOUSE_BUTTON_LEFT:
		var click := get_global_mouse_position()
		var best_id := ""
		var best_dist := CLICK_RADIUS
		for id: String in _mobs:
			var d: float = _mobs[id].position.distance_to(click)
			if d <= best_dist:
				best_dist = d
				best_id = id
		if best_id != "":
			NetworkClient.send_msg("attack", {"targetMobId": best_id})
