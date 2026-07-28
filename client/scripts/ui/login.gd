extends Control
## Pantalla de login/registro. UI construida por código (sin .tscn complejo).
## Éxito de auth → guarda el personaje en NetworkClient y pasa al mundo.

var _username: LineEdit
var _password: LineEdit
var _status: Label
var _buttons: Array[Button] = []

func _ready() -> void:
	_build_ui()
	NetworkClient.auth_result.connect(_on_auth_result)
	NetworkClient.connected.connect(func() -> void: _set_status("Conectado al servidor.", false))
	NetworkClient.disconnected.connect(func() -> void: _set_status("Sin conexión con el servidor.", true))

func _build_ui() -> void:
	var panel := CenterContainer.new()
	panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(panel)

	var box := VBoxContainer.new()
	box.custom_minimum_size = Vector2(280, 0)
	box.add_theme_constant_override("separation", 10)
	panel.add_child(box)

	var title := Label.new()
	title.text = "ZETTA"
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_font_size_override("font_size", 32)
	box.add_child(title)

	_username = LineEdit.new()
	_username.placeholder_text = "Usuario"
	box.add_child(_username)

	_password = LineEdit.new()
	_password.placeholder_text = "Contraseña"
	_password.secret = true
	box.add_child(_password)

	var login_btn := Button.new()
	login_btn.text = "Entrar"
	login_btn.pressed.connect(func() -> void: _submit("login"))
	box.add_child(login_btn)
	_buttons.append(login_btn)

	var register_btn := Button.new()
	register_btn.text = "Crear cuenta"
	register_btn.pressed.connect(func() -> void: _submit("register"))
	box.add_child(register_btn)
	_buttons.append(register_btn)

	_status = Label.new()
	_status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	box.add_child(_status)

	# Enter en la contraseña = botón Entrar.
	_password.text_submitted.connect(func(_t: String) -> void: _submit("login"))

func _submit(kind: String) -> void:
	var user := _username.text.strip_edges()
	var pass_ := _password.text
	if user.is_empty() or pass_.is_empty():
		_set_status("Escribe usuario y contraseña.", true)
		return
	_set_buttons_enabled(false)
	_set_status("Enviando…", false)
	NetworkClient.send_msg(kind, {"username": user, "password": pass_})

func _on_auth_result(payload: Dictionary) -> void:
	if payload.get("success", false):
		NetworkClient.session_token = payload.get("sessionToken", "")
		NetworkClient.my_character = payload.get("character", {})
		get_tree().change_scene_to_file("res://scenes/world/world.tscn")
	else:
		_set_buttons_enabled(true)
		_set_status(str(payload.get("error", "Error desconocido")), true)

func _set_status(text: String, is_error: bool) -> void:
	_status.text = text
	_status.add_theme_color_override(
		"font_color", Color.INDIAN_RED if is_error else Color.LIGHT_GREEN)

func _set_buttons_enabled(enabled: bool) -> void:
	for b in _buttons:
		b.disabled = not enabled
