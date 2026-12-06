# ROADMAP · AURA AI

> Documento vivo. Estados: ✅ completado y probado · 🔄 en curso · ⏳ pendiente · ➖ no aplicable.
> Última actualización: fase de consolidación del brief AURA AI 2.0.

## Fase 0 · Análisis y planificación

| Tarea | Estado | Criterio de aceptación |
| --- | --- | --- |
| Inspección del proyecto y dependencias | ✅ | Estructura documentada en `docs/ARCHITECTURE.md`. |
| Estado de Git | ✅ | Directorio sin repositorio Git inicializado (no se destruye nada). |
| Arquitectura definitiva | ✅ | Frontend SPA + API Express + doble persistencia (SQLite/Supabase). |
| ROADMAP | ✅ | Este documento. |

## Fase 1 · Identidad y experiencia visual

| Tarea | Estado | Criterio |
| --- | --- | --- |
| Sistema de diseño negro/verde neón | ✅ | Tokens Tailwind en `web/src/index.css`. |
| Sidebar, navegación, dashboard, chat, paneles | ✅ | `web/src/components/AppShell.tsx` y páginas. |
| Modales, toasts, skeletons, estados vacíos | ✅ | Componentes reutilizables. |
| Microanimaciones y responsive | ✅ | Framer Motion + layouts móvil/escritorio. |
| Sidebar contraíble | ⏳ | Pendiente de pulido; la versión móvil ya usa drawer. |

## Fase 2 · Frontend React

| Tarea | Estado | Nota |
| --- | --- | --- |
| React + TypeScript + Vite + Tailwind | ✅ | Compila sin errores (`npm run build -w web`). |
| Framer Motion, React Router, Lucide | ✅ | |
| Organización por contextos/páginas/componentes | ✅ | `context/`, `pages/`, `components/`, `lib/`. |
| TanStack Query / Zustand | ➖ | Se usan contextos de React + hooks por decisión de estabilidad; no se añaden dependencias sin uso. Documentado en `docs/ARCHITECTURE.md`. |
| Pruebas de frontend (Vitest + RTL) | ✅ | 7 pruebas: utilidades, Markdown seguro y Modal. |

## Fase 3 · Dashboard inteligente

| Tarea | Estado |
| --- | --- |
| Saludo, acceso al asistente, actividad real, estadísticas, conversaciones, documentos, estado del agente | ✅ |
| Tareas pendientes en dashboard | ⏳ (requiere el módulo de tareas) |

## Fase 4 · Motor de IA

| Tarea | Estado | Nota |
| --- | --- | --- |
| Gemini API desde el backend | ✅ | Adaptador nativo `ai/gemini.ts`. |
| Abstracción de proveedor | ✅ | Gemini + OpenAI-compatible (OpenRouter/Groq/Ollama). |
| Contexto, memoria, selección de modelo | ✅ | `ai/context.ts`, `services/chat.service.ts`. |
| Reintentos, timeouts, cuotas, errores tipados | ✅ | `ai/http.ts`. |
| Streaming de respuestas | ✅ | SSE en Gemini/OpenAI-compatible, frontend y prueba de integración. |
| Regenerar respuesta | ⏳ | |
| Tiempo de respuesta visible | ✅ | `durationMs` en la respuesta y en el evento `done`. |

## Fase 5 · Memoria

| Tarea | Estado |
| --- | --- |
| Memoria conversacional (resumen compacto) | ✅ |
| Memoria persistente (`knowledge_items`) | ✅ |
| Recuperación selectiva en contexto (RAG léxico) | ✅ |
| Categorías, edición y borrado | ✅ |
| Deduplicación automática | ⏳ |
| Embeddings / pgvector | ⏳ (ver nota en Fase 7) |

## Fase 6 · Knowledge Hub

| Tarea | Estado |
| --- | --- |
| Notas, categorías, etiquetas, búsqueda, CRUD | ✅ |
| Permisos por usuario | ✅ |
| Espacios de conocimiento como entidad separada | ⏳ (hoy las categorías cubren la organización) |

## Fase 7 · Document Intelligence Center

| Tarea | Estado |
| --- | --- |
| PDF, TXT, DOCX (+ MD, CSV, JSON) | ✅ |
| Validación, tamaño, extracción, metadatos | ✅ |
| Chunking, indexación FTS, resumen y preguntas | ✅ |
| Referencias en respuestas (documento + fragmento) | ✅ (nombre de documento; páginas no disponibles con la extracción actual) |
| Embeddings + pgvector | ⏳ | Requiere clave de embeddings y migración vectorial; la búsqueda léxica FTS está operativa. |

## Fase 8 · Chat avanzado

| Tarea | Estado |
| --- | --- |
| Nueva conversación, historial, búsqueda, renombrar, eliminar, favoritos | ✅ |
| Copiar respuesta, continuar conversación, Markdown, código | ✅ |
| Indicador de escritura | ✅ |
| Streaming | ✅ |
| Regenerar | ⏳ |
| Tiempo de respuesta | ✅ |

## Fase 9 · Productividad

| Tarea | Estado |
| --- | --- |
| Herramientas integradas: resumir, preguntar documentos, guardar en memoria | ✅ |
| Tareas (tasks) | ⏳ |
| Generador de cuestionarios, esquemas, ideas como herramientas dedicadas | ⏳ (el chat cubre las capacidades; faltan accesos directos) |

## Fase 10 · Autenticación

| Tarea | Estado |
| --- | --- |
| Registro, login, logout, perfil, sesiones, rutas protegidas | ✅ |
| Recuperación de contraseña | ✅ (Supabase Auth en producción; enlace de desarrollo en SQLite) |
| Validación de token en servidor | ✅ |

## Fase 11 · Base de datos

| Tarea | Estado |
| --- | --- |
| Esquema completo + relaciones + índices | ✅ |
| RLS en todas las tablas | ✅ |
| Storage privado | ✅ |
| Migraciones versionadas | ✅ (`supabase/migrations/`) |
| Tabla `favorites` separada | ➖ | Modelada como `conversations.favorite` (equivalente funcional, sin duplicados). |
| Tabla `memories` separada | ➖ | La memoria persistente es `knowledge_items`; la conversacional es `conversations.summary`. |
| `tasks`, `knowledge_spaces` | ⏳ |
| pgvector | ⏳ |

## Fase 12 · Backend profesional

| Tarea | Estado |
| --- | --- |
| Node + Express + TypeScript + Zod | ✅ |
| routes / controllers / services / middleware / config / utils / store / ai / documents / storage | ✅ |
| Validación, errores centralizados, rate limiting, CORS | ✅ |
| Logs estructurados | ✅ | `server/src/logger.ts`: JSON en producción, legible en desarrollo. |

## Fase 13 · Seguridad

| Tarea | Estado |
| --- | --- |
| Secretos solo en backend, validación, autorización, RLS, límites de subida, sanitización de Markdown | ✅ |
| Helmet + CSP + rate limiting | ✅ |
| Auditoría formal externa | ⏳ |

## Fase 14 · Infraestructura

| Tarea | Estado |
| --- | --- |
| Render (`render.yaml`, health check, variables) | ✅ |
| Dockerfile + docker-compose + .dockerignore | 🟡 | Configuración creada; no verificada porque el daemon de Docker no está disponible en el entorno. |
| Documentación de despliegue | ✅ |

## Fase 15 · Testing

| Tarea | Estado |
| --- | --- |
| Backend: auth, conversaciones, chat, documentos, memoria, settings, stats (25 pruebas) | ✅ |
| Streaming | ✅ | Prueba SSE con proveedor inyectado. |
| Frontend (RTL) | ✅ | 7 pruebas con Vitest + Testing Library + jsdom. |
| Prueba de humo del servidor compilado + SPA | ✅ |

## Fase 16 · Criterios de finalización

| Criterio | Estado |
| --- | --- |
| Arranque correcto | ✅ |
| Frontend conectado al backend | ✅ |
| Backend ↔ Gemini | ✅ (requiere `AI_API_KEY`; probado con proveedor inyectado en tests) |
| Autenticación | ✅ |
| Conversaciones persistidas | ✅ |
| Memoria persistente | ✅ |
| Documentos procesables | ✅ |
| Knowledge Hub | ✅ |
| Permisos | ✅ |
| Botones principales funcionales | ✅ |
| Pruebas principales | ✅ | 25 backend + 7 frontend. |
| Documentación | ✅ |

## Registro de cambios

### Consolidación actual
- Creado `ROADMAP.md`.
- Añadidos `Dockerfile`, `docker-compose.yml`, `.dockerignore` (no verificados: daemon de Docker no disponible).
- Streaming SSE del chat (backend + frontend), con fallback a respuesta completa y prueba de integración (25 pruebas en total).
- Tiempo de respuesta visible en el chat.
- Logger estructurado (`server/src/logger.ts`).
- Pruebas de frontend con Vitest + React Testing Library (7 pruebas).
- Migraciones incrementales y manejo de errores de subida.
- Actualizada la documentación.

### Base previa
- Aplicación completa AURA AI: SPA React, API Express, doble persistencia, IA Gemini/OpenAI-compatible, documentos, memoria, búsqueda, dashboard, autenticación local/Supabase, RLS, Render, 24 pruebas de backend.
