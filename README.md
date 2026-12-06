# AURA AI

Sistema de conocimiento inteligente basado en agentes de IA. Combina un asistente conversacional, análisis de documentos, memoria persistente y búsqueda unificada en una sola aplicación web.

![stack](https://img.shields.io/badge/stack-React%20·%20Node%20·%20Supabase%20·%20Gemini-3dffa0?style=flat-square)

## Funcionalidades

- **Chat inteligente** con streaming SSE en tiempo real, contexto de conversación, memoria resumida y citación de fuentes recuperadas.
- **Tiempo de respuesta** visible por cada respuesta generada.
- **Análisis de documentos** PDF, DOCX, TXT, MD, CSV y JSON: extracción de texto, fragmentación, indexación, resumen y preguntas sobre el documento.
- **Memoria persistente** organizada por categorías y etiquetas, reutilizable como contexto en cualquier conversación.
- **Búsqueda de texto completo** sobre documentos y conocimiento.
- **Dashboard** con actividad, estadísticas de uso y estado del agente.
- **Conversaciones** con renombrado, favoritos, eliminación y compactación de memoria.
- **Autenticación** local (JWT) o Supabase Auth, con recuperación de contraseña.
- **Configuración del agente**: nombre, personalidad, modelo, temperatura, tokens e instrucciones adicionales.
- **Doble persistencia**: SQLite nativo para desarrollo local y Supabase/PostgreSQL (con RLS) en producción.
- **Doble almacenamiento de archivos**: disco local o Supabase Storage.

## Stack

| Capa | Tecnología |
| --- | --- |
| Frontend | React 19, Vite 6, TypeScript, Tailwind CSS 4, Framer Motion, React Router, Lucide |
| Backend | Node.js 24, Express 5, TypeScript, Zod, Helmet, rate limiting |
| IA | Google Gemini API (free tier) o cualquier API compatible con OpenAI (OpenRouter, Groq, Ollama) |
| Datos | SQLite (local, `node:sqlite` + FTS5) · Supabase PostgreSQL + RLS (producción) |
| Archivos | Disco local · Supabase Storage |
| Pruebas | Vitest + Supertest |
| Despliegue | Render (servicio único) |

## Inicio rápido (local)

Requisitos: **Node.js 24+** y npm.

```bash
npm install
cp .env.example .env
# Edita .env: como mínimo define JWT_SECRET.
# Para activar la IA: AI_PROVIDER=gemini y AI_API_KEY=tu_clave.
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:3000/api/health

Sin clave de IA la aplicación funciona por completo (documentos, memoria, búsqueda, historial), pero el chat devuelve un error claro `AI_NOT_CONFIGURED` en lugar de simular respuestas.

Modo producción local:

```bash
npm run build
npm start          # http://localhost:3000
```

## Variables de entorno

Copia `.env.example` y ajusta:

| Variable | Descripción | Por defecto |
| --- | --- | --- |
| `JWT_SECRET` | Secreto para firmar los JWT locales. Obligatorio en producción. | Efímero en desarrollo |
| `PORT` | Puerto del servidor. | `3000` |
| `DATA_BACKEND` | `sqlite` o `supabase`. Si se omite y existen credenciales de Supabase, se usa Supabase. | `sqlite` |
| `SQLITE_PATH` | Ruta de la base local. | `./data/aura.db` |
| `UPLOAD_DIR` | Directorio de archivos locales. | `./uploads` |
| `SUPABASE_URL` | URL del proyecto Supabase. | — |
| `SUPABASE_ANON_KEY` | Clave pública (verificación de sesiones). | — |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio (solo backend, nunca en el navegador). | — |
| `SUPABASE_STORAGE_BUCKET` | Bucket privado de documentos. | `documents` |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Solo frontend: activan Supabase Auth en el navegador. | — |
| `AI_PROVIDER` | `gemini`, `openai` o `none`. | `none` |
| `AI_API_KEY` | Clave del proveedor de IA. Nunca sale del backend. | — |
| `AI_MODEL` | Modelo a usar. | `gemini-2.5-flash` |
| `AI_BASE_URL` | URL base para proveedores compatibles con OpenAI (Ollama, OpenRouter…). | Según proveedor |
| `AI_TIMEOUT_MS` / `AI_MAX_RETRIES` | Timeout y reintentos ante 429/5xx. | `60000` / `2` |
| `AI_CONTEXT_MAX_CHARS` | Presupuesto de contexto enviado al modelo. | `48000` |
| `UPLOAD_MAX_MB` | Tamaño máximo de documento. | `10` |
| `CORS_ORIGIN` | Orígenes permitidos separados por coma. | Localhost de desarrollo |

Las variables `VITE_*` van en `web/.env.local` (o en el entorno de build de Render).

## Scripts

| Comando | Acción |
| --- | --- |
| `npm run dev` | Frontend + backend con recarga en caliente. |
| `npm run build` | Compila frontend y backend. |
| `npm start` | Sirve la API y el frontend compilado. |
| `npm test` | Pruebas del backend (Vitest + Supertest). |
| `npm run typecheck` | Comprobación de tipos de ambos paquetes. |

## Estructura

```
AURA AI/
├── server/              API Express + TypeScript
│   ├── src/
│   │   ├── ai/          Proveedores, prompt del agente, contexto
│   │   ├── auth/        JWT, scrypt, middleware de sesión
│   │   ├── controllers/ Controladores REST validados con Zod
│   │   ├── documents/   Extracción, chunking y selección de fragmentos
│   │   ├── middleware/  Errores, rate limiting, subidas
│   │   ├── routes/      Ensamblado de la API
│   │   ├── services/    Lógica de chat y documentos
│   │   ├── storage/     Almacenamiento local / Supabase
│   │   └── store/       Persistencia SQLite / Supabase
│   └── test/            Pruebas de integración
├── web/                 SPA React + Vite
├── supabase/            Migraciones SQL con RLS
├── docs/                Arquitectura, despliegue, Supabase, agente
├── render.yaml          Blueprint de Render
└── .env.example
```

## Documentación

- [Arquitectura](docs/ARCHITECTURE.md)
- [Despliegue en Render](docs/DEPLOYMENT.md)
- [Configuración de Supabase](docs/SUPABASE.md)
- [Diseño del agente y del prompt](docs/AGENT.md)

## Seguridad

- Las claves de IA y la `service_role` de Supabase **solo** existen en el backend.
- Validación de todas las entradas con Zod y límites de tamaño.
- Autorización por usuario en cada consulta; RLS en Supabase.
- Rate limiting global en autenticación, IA y subidas.
- Archivos aceptados por extensión y tamaño; texto extraído con validación de contenido binario.
- Markdown renderizado sin HTML crudo.
- `.env` excluido de git.

## Limitaciones conocidas

- Las respuestas del chat se transmiten por SSE; si el proveedor no soporta streaming se devuelve la respuesta completa como un único delta.
- En Render, el plan gratuito tiene disco efímero: usa Supabase para persistencia.
- La recuperación de contraseña por correo en modo SQLite requiere un proveedor de email; en desarrollo se muestra el enlace en la respuesta y en la consola del servidor. Con Supabase Auth el correo lo gestiona Supabase.
- SQLite de Node es una API experimental (aviso del runtime), adecuada para desarrollo local.
- La cuota gratuita de Gemini puede limitar la frecuencia: el cliente reintenta con backoff y muestra mensajes claros.
