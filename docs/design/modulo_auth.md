# Módulos `db` y `auth` — Diseño

> Estado: **implementado (milestone: registro + login + persistencia)**.
> Fecha: 2026-07-28. Paso 2 del `mvp_scope.md`. Ver `CLAUDE.md` (reglas 1, 2, 7).

## Alcance

Registro de cuenta, login, y persistencia de cuenta/personaje en PostgreSQL,
con sesión en Redis. Resultado: te conectas, te logueas, y tu personaje
(nivel, posición, moneda) sigue ahí al reconectar.

## Separación de responsabilidades (regla 2)

- **`db`** (`server/src/db/`): infraestructura pura. Pool de PostgreSQL y
  creación del esquema. No conoce el negocio.
- **`cache`** (`server/src/cache/`): cliente Redis.
- **`auth`** (`server/src/modules/auth/`): la lógica. Usa `db` y `cache`.

## Decisiones

- **Hash de contraseñas: `scrypt` de `node:crypto`** (sin dependencias
  nativas). Formato guardado: `scrypt$<saltHex>$<hashHex>`, con salt por
  usuario. Verificación en tiempo constante (`timingSafeEqual`).
- **Auth por mensajes WebSocket** (reutiliza el router; no hay HTTP aparte).
- **Sesión en Redis**: al loguear se genera un token y se guarda
  `session:<token>` → `{ accountId, characterId }` con TTL de 24 h.
- **Esquema: solo `accounts` + `characters`.** `inventory_item` pertenece al
  módulo `inventory` (paso 6), no se crea por adelantado.
- **1 personaje por cuenta**, auto-creado como **Guerrero**, `name = username`.
- Tablas en plural para evitar la palabra reservada `character` de SQL.

> ⚠️ Enviar contraseñas por `ws://` solo es aceptable **en local**. Producción
> requerirá `wss://` (TLS). Rate limiting y bloqueo por intentos: fuera del MVP.

## Protocolo (mensajes nuevos)

Fuente de verdad: `shared/types/protocol.ts`. El cliente GDScript debe reflejar:

| Dirección | `type` | `payload` |
|---|---|---|
| Cliente→Servidor | `register` | `{ username, password }` |
| Cliente→Servidor | `login` | `{ username, password }` |
| Servidor→Cliente | `authResult` | `{ success, error?, sessionToken?, character? }` |

`character` (CharacterSnapshot): `{ id, name, class, level, experience, posX, posY, kripv }`.

El handshake temporal `hello`/`welcome` del milestone anterior se **retira**:
ya cumplió su función de validar el transporte.

## Validación (regla 7: el servidor no confía en el cliente)

- `username`: `^[a-zA-Z0-9_]{3,16}$`.
- `password`: entre 6 y 100 caracteres.
- Login: mismo mensaje de error para "usuario no existe" y "contraseña mala"
  (`Credenciales inválidas`), para no filtrar qué usuarios existen.
- El índice único sobre `lower(username)` es la garantía final ante carreras
  de registro simultáneo (se mapea el error 23505 a "El usuario ya existe").

## Esquema

```sql
accounts(
  id uuid PK, username text, password_hash text, created_at timestamptz
)  -- índice único sobre lower(username)

characters(
  id uuid PK, account_id uuid FK->accounts ON DELETE CASCADE,
  name text, class text, level int=1, experience bigint=0,
  pos_x real=0, pos_y real=0, kripv bigint=0, created_at timestamptz
)  -- índice único sobre lower(name)
```

`experience` y `kripv` son `bigint`; `pg` los devuelve como string y se
convierten a number al armar el snapshot (seguro para las magnitudes del MVP).
El HP no se persiste: se derivará del nivel al spawnear.

## Archivos

```
server/src/db/pool.ts                 Pool de pg + testConnection()
server/src/db/schema.ts               initSchema() (CREATE TABLE IF NOT EXISTS)
server/src/cache/redis.ts             cliente Redis + connectRedis()
server/src/modules/auth/passwords.ts          hash/verify con scrypt
server/src/modules/auth/accountRepository.ts   SQL de accounts
server/src/modules/auth/characterRepository.ts SQL de characters
server/src/modules/auth/sessions.ts            sesión en Redis
server/src/modules/auth/authHandlers.ts        register/login -> authResult
docker-compose.yml                    Postgres 16 + Redis 7 en local
```

`index.ts` arranca en orden: conectar Postgres → `initSchema` → conectar Redis
→ crear servidor de red → registrar handlers de auth. Si la infra falla, sale
con error claro.

## Cómo levantar la infraestructura local

```
docker compose up -d      # Postgres en 5432, Redis en 6379
```

Las credenciales por defecto coinciden con `server/.env.example` (copiar a
`server/.env`).
