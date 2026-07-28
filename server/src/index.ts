/**
 * Punto de entrada del servidor autoritativo.
 *
 * Por ahora solo levanta un servidor WebSocket mínimo para verificar que el
 * stack funciona (Node + TS + ws). La lógica real vivirá en src/modules/*,
 * y este archivo se limitará a inicializar cada módulo y enrutar mensajes.
 *
 * IMPORTANTE (regla de arquitectura): el servidor es la única autoridad sobre
 * el estado del mundo. El cliente solo envía inputs y renderiza lo que el
 * servidor responde. No mover lógica de juego al cliente.
 */
import "dotenv/config";
import { WebSocketServer } from "ws";

const PORT = Number(process.env.PORT ?? 8080);

const wss = new WebSocketServer({ port: PORT });

wss.on("listening", () => {
  console.log(`[server] WebSocket escuchando en ws://localhost:${PORT}`);
});

wss.on("connection", (socket) => {
  console.log("[server] cliente conectado");

  // Eco temporal: confirma ida y vuelta de mensajes. Se reemplazará por el
  // enrutador de mensajes real cuando definamos el protocolo de red.
  socket.on("message", (data) => {
    console.log("[server] mensaje recibido:", data.toString());
    socket.send(JSON.stringify({ type: "echo", payload: data.toString() }));
  });

  socket.on("close", () => console.log("[server] cliente desconectado"));
});
