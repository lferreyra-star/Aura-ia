# Despliegue en Render

AURA AI se despliega como **un único servicio web de Node**: Express sirve la API y el frontend compilado.

## Requisitos previos

1. Cuenta en [Render](https://render.com).
2. Proyecto de Supabase configurado ([guía](SUPABASE.md)).
3. Clave de API de Gemini (gratuita en [Google AI Studio](https://aistudio.google.com/app/apikey)) u otro proveedor compatible con OpenAI.

## Opción A: Blueprint (render.yaml)

1. Sube el repositorio a GitHub/GitLab.
2. En Render: **New → Blueprint** y selecciona el repositorio.
3. Render detecta `render.yaml`. Rellena las variables marcadas como `sync: false`:

| Variable | Valor |
| --- | --- |
| `SUPABASE_URL` | `https://<proyecto>.supabase.co` |
| `SUPABASE_ANON_KEY` | Clave pública del proyecto |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta (solo backend) |
| `VITE_SUPABASE_URL` | La misma URL de Supabase |
| `VITE_SUPABASE_ANON_KEY` | La misma clave pública |
| `AI_API_KEY` | Clave de Gemini |

`JWT_SECRET` se genera automáticamente.

## Opción B: Servicio manual

- **Environment**: Node
- **Build Command**: `npm ci && npm run build`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`

Añade las mismas variables de entorno en el dashboard.

## Cómo funciona el build

```
npm ci                 # instala workspaces (server + web)
npm run build          # compila web/dist y server/dist
npm start              # node server/dist/index.js
```

`server/dist/index.js` sirve `web/dist` si existe. No hace falta un segundo servicio ni configurar una URL de API en el frontend: usa rutas relativas `/api`.

## Variables de entorno en producción

| Variable | Obligatoria | Notas |
| --- | --- | --- |
| `NODE_ENV=production` | Sí | Requiere `JWT_SECRET`. |
| `JWT_SECRET` | Sí | Render lo genera con `generateValue`. |
| `DATA_BACKEND=supabase` | Recomendada | Sin Supabase se usa SQLite en disco efímero. |
| `SUPABASE_URL` | Con Supabase | |
| `SUPABASE_SERVICE_ROLE_KEY` | Con Supabase | Nunca en el frontend. |
| `SUPABASE_ANON_KEY` | Con Supabase | Para verificar sesiones. |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Con Supabase Auth | Se incrustan en el build del frontend. |
| `AI_PROVIDER=gemini` | Para IA | |
| `AI_API_KEY` | Para IA | |
| `AI_MODEL` | No | `gemini-2.5-flash` por defecto. |
| `CORS_ORIGIN` | No | Solo si el frontend se sirve desde otro dominio. |

> **Importante:** en el plan gratuito de Render el disco es efímero. Sin Supabase, la base SQLite y los archivos subidos se pierden en cada redeploy o reinicio. Para una demo es aceptable; para uso real configura Supabase.

## CORS

Con el servicio único (frontend y API en el mismo origen) no necesitas CORS. Si separas el frontend en otro dominio, define `CORS_ORIGIN=https://tu-frontend.com`.

## Verificación

Tras el despliegue:

1. `GET https://<servicio>.onrender.com/api/health` → `{"status":"ok",...}` con `dataBackend: "supabase"` y el estado de la IA.
2. Abre la URL raíz y comprueba la pantalla de login.
3. Regístrate, crea una conversación y envía un mensaje.
4. Sube un documento y usa «Resumir».
5. En Supabase → Table Editor, comprueba que aparecen perfiles, conversaciones y mensajes.

## Problemas frecuentes

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| `JWT_SECRET es obligatorio en producción` | Falta la variable. | Añádela en Render (el blueprint la genera). |
| `No se pudo conectar con Supabase` | Migración no ejecutada o claves incorrectas. | Ejecuta `supabase/migrations/20260101000000_init.sql` y revisa las claves. |
| Chat responde `AI_NOT_CONFIGURED` | Sin clave de IA. | Define `AI_PROVIDER` y `AI_API_KEY`. |
| `AI_RATE_LIMITED` | Cuota gratuita agotada. | Espera o cambia de modelo/clave. |
| Login de Supabase falla en producción | URL de sitio/redirect no configurada. | Ajusta Site URL y Redirect URLs en Supabase Auth. |
| Los datos desaparecen tras un redeploy | SQLite en disco efímero. | Usa Supabase. |
