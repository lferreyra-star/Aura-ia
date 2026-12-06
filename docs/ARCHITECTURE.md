# Arquitectura

## Visión general

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Navegador (SPA React)                        │
│  Dashboard · Chat · Documentos · Memoria · Búsqueda · Configuración  │
│  Tailwind · Framer Motion · React Router · Lucide · react-markdown    │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ HTTPS · JSON · multipart
┌───────────────────────────────▼─────────────────────────────────────┐
│                     Express 5 (Node 24, TypeScript)                 │
│  Helmet · CORS · Rate limiting · Zod · Errores centralizados         │
│                                                                     │
│  routes/ → controllers/ → services/                                 │
│      │           │              │                                   │
│      │           │              ├── chat.service (contexto, memoria)│
│      │           │              └── document.service (análisis)      │
│      │           └── validación + autorización por usuario          │
│      └── auth (JWT local o Supabase)                                 │
│                                                                     │
│  ai/                store/                  storage/                │
│  ├─ prompts.ts      ├─ sqlite.ts (FTS5)     ├─ local.ts             │
│  ├─ context.ts      ├─ supabase.ts (RLS)    └─ supabase.ts          │
│  ├─ gemini.ts       └─ types.ts (interfaz)                           │
│  └─ openai.ts                                                       │
└──────────┬──────────────────────────┬───────────────────────────────┘
           │                          │
           ▼                          ▼
   Gemini / OpenAI-compat     SQLite local  ó  Supabase
   (API externa)              (PostgreSQL + Storage + Auth)
```

## Capas del backend

| Módulo | Responsabilidad |
| --- | --- |
| `config.ts` | Carga y validación de variables de entorno; selección automática de backend. |
| `auth/` | Hash scrypt, JWT HS256 (`jose`), verificación de sesiones Supabase, middleware. |
| `middleware/` | Validación Zod, manejo centralizado de errores, rate limiting, multer. |
| `controllers/` | Contratos HTTP: validan entrada, aplican autorización y delegan en servicios. |
| `services/` | Lógica de negocio: chat, memoria, recuperación de contexto, análisis de documentos. |
| `ai/` | Abstracción de proveedores, prompt del sistema, ventana de contexto, reintentos. |
| `documents/` | Extracción (unpdf, mammoth), normalización, chunking, selección por relevancia. |
| `store/` | Interfaz única con dos implementaciones: SQLite (FTS5) y Supabase (PostgREST). |
| `storage/` | Interfaz de archivos: disco local o Supabase Storage. |

El servidor elige las implementaciones al arrancar según `DATA_BACKEND`. El resto del código depende solo de las interfaces `Store` y `FileStorage`.

## Modelo de datos

| Tabla | Campos principales | Notas |
| --- | --- | --- |
| `users` / `profiles` | id, email, display_name, password_hash (solo SQLite) | En Supabase es un espejo de `auth.users`. |
| `conversations` | user_id, title, summary, summarized_message_count, favorite | `favorite` modela los favoritos como booleano (equivalente funcional a una tabla `favorites`, sin duplicados). |
| `messages` | conversation_id, user_id, role, content, sources (JSON) | Fuentes citadas por respuesta. |
| `documents` | name, mime_type, size, text_content, storage_path | Texto extraído persistido. |
| `document_chunks` | document_id, chunk_index, content | Fragmentos indexados (tsvector en PostgreSQL). |
| `knowledge_items` | title, content, tags, category | Memoria persistente. |
| `agent_settings` | agent_name, persona, model, temperature, max_tokens | Una fila por usuario. |
| `usage_logs` | kind, provider, model, input/output_chars, duration_ms | Estadísticas y actividad. |
| `password_resets` | token_hash, expires_at, used_at | Solo SQLite (Supabase Auth gestiona los suyos). |

En SQLite la búsqueda usa una tabla FTS5 unificada (`search_index`) para documentos y conocimiento. En PostgreSQL se usan columnas `tsvector` generadas + índices GIN y la función `search_all` (solo invocable por `service_role`).

## API REST

Todas las rutas bajo `/api`. Autenticación `Authorization: Bearer <token>`.

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/health` | Estado público del servicio, backend y proveedor de IA. |
| POST | `/auth/register`, `/auth/login` | Autenticación local (SQLite). |
| POST | `/auth/forgot-password`, `/auth/reset-password` | Recuperación local con token. |
| GET | `/auth/me` · PATCH `/profile` | Perfil del usuario autenticado. |
| GET/POST | `/conversations` | Listar / crear. |
| GET/PATCH/DELETE | `/conversations/:id` | Detalle con mensajes, renombrar/favorito, eliminar. |
| POST | `/conversations/:id/messages` | Enviar mensaje (IA + memoria + RAG). |
| POST | `/conversations/:id/messages/stream` | Igual, con streaming SSE de la respuesta. |
| POST | `/conversations/:id/compact` | Compactar memoria manualmente. |
| POST/GET | `/documents` | Subir (multipart `file`) / listar. |
| GET/DELETE | `/documents/:id` | Texto extraído / eliminar. |
| GET | `/documents/:id/file` | Descargar original. |
| POST | `/documents/:id/summarize`, `/documents/:id/ask` | Análisis con IA. |
| GET/POST | `/knowledge` | Listar / crear memoria. |
| PATCH/DELETE | `/knowledge/:id` | Editar / eliminar. |
| GET | `/search?q=` | Búsqueda unificada. |
| GET | `/stats` | Totales, actividad diaria y reciente. |
| GET/PUT | `/settings` | Configuración del agente. |

## Pipeline de IA

1. **Validación y autorización**: el mensaje se valida y la conversación debe pertenecer al usuario.
2. **Memoria**: si hay más de 24 mensajes sin resumir, se pide al modelo un resumen compacto; se guarda en `conversations.summary` y se avanza `summarized_message_count`.
3. **Recuperación (RAG)**: se buscan los 5 fragmentos más relevantes en documentos y memoria; se numeran como fuentes `[n]`.
4. **Construcción del contexto**: prompt del sistema + resumen + mensajes recientes dentro de `AI_CONTEXT_MAX_CHARS` (los más recientes tienen prioridad) + turno actual.
5. **Generación**: el proveedor elegido responde con timeout, reintentos exponenciales ante 429/5xx y errores tipados.
6. **Persistencia**: solo si la IA respondió con éxito se guardan ambos mensajes (transacción en SQLite) y se registra el uso. Si falla, el usuario conserva su texto y recibe un error claro.

## Frontend

- `context/AuthContext`: sesión local (JWT en localStorage) o Supabase Auth (`onAuthStateChange`), con recuperación de contraseña.
- `context/ConversationsContext`: lista compartida entre sidebar, dashboard y chat.
- `context/ToastContext`: notificaciones accesibles.
- Rutas protegidas con React Router; el backend sirve `index.html` para deep links en producción.
- Diseño oscuro con verde neón, componentes glass, animaciones con Framer Motion y layout responsive (sidebar fija en escritorio, drawer en móvil).

## Decisiones de diseño

- **Una interfaz de persistencia, dos motores**: permite desarrollo local sin servicios externos y producción en Supabase sin duplicar la lógica de negocio.
- **Búsqueda léxica en lugar de embeddings**: FTS5 / `tsvector` son deterministas, sin coste adicional y suficientes para RAG de documentos; la interfaz permite añadir embeddings después.
- **Sin respuestas simuladas**: si no hay proveedor de IA, la API devuelve `503 AI_NOT_CONFIGURED`.
- **Streaming SSE con fallback**: Gemini (`streamGenerateContent`) y las APIs compatibles con OpenAI transmiten token a token; si el proveedor no implementa streaming, la respuesta completa se entrega como un único delta. Los mensajes solo se persisten al completarse la respuesta, evitando respuestas parciales en la base de datos.
- **Un solo servicio en Render**: Express sirve API y SPA compilada, reduciendo CORS y costes.
