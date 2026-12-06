# Configuración de Supabase

Supabase aporta PostgreSQL, autenticación, almacenamiento y políticas RLS para AURA AI.

## 1. Crear el proyecto

1. Entra en [supabase.com](https://supabase.com) y crea un proyecto.
2. Guarda la contraseña de la base de datos.
3. Ve a **Project Settings → API** y copia:
   - `Project URL` → `SUPABASE_URL`
   - `anon public` → `SUPABASE_ANON_KEY`
   - `service_role` → `SUPABASE_SERVICE_ROLE_KEY` (**solo backend**)

## 2. Ejecutar la migración

En **SQL Editor → New query**, pega y ejecuta el contenido de:

```
supabase/migrations/20260101000000_init.sql
```

Crea:

- `profiles` (espejo de `auth.users`) con trigger automático al registrarse.
- `conversations`, `messages`, `documents`, `document_chunks`, `knowledge_items`, `agent_settings`, `usage_logs`.
- Índices, búsqueda de texto completo (`tsvector` + GIN) y la función `search_all`.
- Políticas RLS para todas las tablas.
- Bucket privado `documents` y sus políticas de Storage.

También puedes usar la CLI:

```bash
supabase link --project-ref <ref>
supabase db push
```

## 3. Configurar Auth

En **Authentication → Providers**:

- Email habilitado.
- **Confirm email**: actívalo o desactívalo según prefieras (si está activo, el registro pide confirmar por correo).

En **Authentication → URL Configuration**:

- **Site URL**: `https://tu-servicio.onrender.com` (o `http://localhost:5173` en desarrollo).
- **Redirect URLs**: añade `https://tu-servicio.onrender.com/reset-password` y `http://localhost:5173/reset-password`.

En el frontend, define al compilar:

```env
VITE_SUPABASE_URL=https://<proyecto>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
```

Si estas variables no existen, el frontend usa el login local del backend (JWT).

## 4. Backend

```env
DATA_BACKEND=supabase
SUPABASE_URL=https://<proyecto>.supabase.co
SUPABASE_ANON_KEY=<anon key>
SUPABASE_SERVICE_ROLE_KEY=<service role key>
SUPABASE_STORAGE_BUCKET=documents
```

El backend usa la `service_role` (omite RLS a nivel de servidor) pero **siempre filtra por `user_id`** en cada consulta. El navegador nunca recibe esa clave.

## 5. Modelo de seguridad (RLS)

Todas las tablas tienen `enable row level security`. Las políticas permiten únicamente filas donde `auth.uid() = user_id` (en `profiles`, `auth.uid() = id`). `usage_logs` permite leer e insertar las propias. La función `search_all` es `security definer`, recibe el `user_id` y **solo** se concede a `service_role`.

Storage: las políticas limitan el bucket `documents` a la carpeta del usuario autenticado (`<uid>/...`).

Esto significa que incluso con la clave pública `anon`, un usuario no puede leer datos de otro directamente contra la API de Supabase.

## 6. Verificación

En SQL Editor:

```sql
-- Tablas creadas
select table_name from information_schema.tables
where table_schema = 'public' order by 1;

-- RLS activo
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r';

-- Políticas
select tablename, policyname from pg_policies where schemaname = 'public';

-- Bucket privado
select id, public from storage.buckets where id = 'documents';

-- Función de búsqueda
select proname, prosecdef from pg_proc where proname = 'search_all';
```

Prueba funcional: registra un usuario en la app, sube un documento y ejecuta `select count(*) from documents;` como `service_role` (SQL Editor). Luego comprueba que una consulta con la clave `anon` sin sesión devuelve 0 filas.

## 7. Notas

- El plan gratuito de Supabase incluye límites de almacenamiento y filas; consulta su documentación.
- No borres el trigger `on_auth_user_created`: mantiene sincronizados los perfiles.
- Para cambiar el bucket, actualiza `SUPABASE_STORAGE_BUCKET` y la migración.
- Las migraciones son idempotentes (`if not exists`, `drop policy if exists`), puedes reejecutarlas.
