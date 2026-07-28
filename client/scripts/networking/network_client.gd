extends Node
## Cliente de red (AUTOLOAD "NetworkClient"): la única puerta al servidor.
##
## Espejo GDScript del protocolo de shared/types/protocol.ts (regla 6 de
## CLAUDE.md): todo mensaje viaja como JSON {"type": String, "payload": Dict}.
## Cada mensaje del servidor se re-emite como señal Godot; el resto del cliente
## no sabe de WebSockets, solo escucha señales y llama send_msg().
##
## El cliente es TONTO (regla 7): envía intención (moveInput) y objetivo
## (attack); nunca posición, daño ni XP. Renderiza lo que el servidor diga.

## URL del servidor. Laptop-servidor en la LAN: ws://192.168.1.13:8080
## Para probar en la misma máquina del servidor usa: ws://localhost:8080
const SERVER_URL := "ws://192.168.1.13:8080"

signal connected
signal disconnected
signal auth_result(payload: Dictionary)
signal enter_world_result(payload: Dictionary)
signal world_snapshot(payload: Dictionary)
signal attack_result(payload: Dictionary)
signal combat_event(payload: Dictionary)

var _socket := WebSocketPeer.new()
var _was_open := false

## Datos de la sesión actual (los rellena login.gd con el authResult).
var session_token := ""
var my_character: Dictionary = {}

func _ready() -> void:
	# Este autoload vive toda la partida; conecta al arrancar el juego.
	set_process(true)
	connect_to_server()

func connect_to_server() -> void:
	var err := _socket.connect_to_url(SERVER_URL)
	if err != OK:
		push_error("[net] no se pudo iniciar la conexión a %s (err %d)" % [SERVER_URL, err])

func _process(_delta: float) -> void:
	_socket.poll()
	var state := _socket.get_ready_state()

	if state == WebSocketPeer.STATE_OPEN:
		if not _was_open:
			_was_open = true
			print("[net] conectado a ", SERVER_URL)
			connected.emit()
		while _socket.get_available_packet_count() > 0:
			var text := _socket.get_packet().get_string_from_utf8()
			_handle_message(text)
	elif state == WebSocketPeer.STATE_CLOSED:
		if _was_open:
			_was_open = false
			print("[net] conexión cerrada")
			disconnected.emit()

## Envía un mensaje con la envoltura {type, payload} del protocolo.
func send_msg(type: String, payload: Dictionary = {}) -> void:
	if _socket.get_ready_state() != WebSocketPeer.STATE_OPEN:
		push_warning("[net] send_msg('%s') con el socket cerrado; se descarta" % type)
		return
	_socket.send_text(JSON.stringify({"type": type, "payload": payload}))

## Parsea un mensaje entrante y lo re-emite como la señal correspondiente.
func _handle_message(text: String) -> void:
	var msg: Variant = JSON.parse_string(text)
	if typeof(msg) != TYPE_DICTIONARY or not msg.has("type"):
		push_warning("[net] mensaje malformado descartado")
		return
	var payload: Dictionary = msg.get("payload", {})
	match msg["type"]:
		"authResult":
			auth_result.emit(payload)
		"enterWorldResult":
			enter_world_result.emit(payload)
		"worldSnapshot":
			world_snapshot.emit(payload)
		"attackResult":
			attack_result.emit(payload)
		"combatEvent":
			combat_event.emit(payload)
		_:
			# Tipo desconocido: probablemente el protocolo avanzó en el servidor
			# y este cliente aún no lo replica (regla 6). No es fatal.
			print("[net] mensaje sin handler: ", msg["type"])
