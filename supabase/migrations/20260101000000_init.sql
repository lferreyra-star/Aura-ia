-- ============================================================
-- AURA AI · Migración inicial para Supabase (PostgreSQL)
-- Ejecutar en el SQL Editor de Supabase o con `supabase db push`.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Perfiles (espejo público de auth.users)
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------
-- Conversaciones y mensajes
-- ------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'Nueva conversación',
  summary text,
  summarized_message_count integer not null default 0,
  favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Documentos y fragmentos indexados
-- ------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  mime_type text not null,
  size bigint not null,
  status text not null default 'ready' check (status in ('ready', 'processing', 'error')),
  text_content text not null default '',
  storage_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  chunk_index integer not null,
  content text not null,
  content_tsv tsvector generated always as (to_tsvector('spanish', content)) stored
);

-- ------------------------------------------------------------
-- Memoria / conocimiento persistente
-- ------------------------------------------------------------
create table if not exists public.knowledge_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  content text not null,
  tags text[] not null default '{}',
  category text not null default 'general',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  content_tsv tsvector generated always as (to_tsvector('spanish', title || ' ' || content)) stored
);

-- ------------------------------------------------------------
-- Configuración del agente, uso y actividad
-- ------------------------------------------------------------
create table if not exists public.agent_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  agent_name text not null default 'AURA',
  persona text not null default '',
  model text not null default '',
  temperature numeric(3,2) not null default 0.40,
  max_tokens integer not null default 2048,
  extra_instructions text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  provider text not null,
  model text not null,
  input_chars integer not null default 0,
  output_chars integer not null default 0,
  duration_ms integer not null default 0,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Índices
-- ------------------------------------------------------------
create index if not exists idx_conversations_user on public.conversations (user_id, updated_at desc);
create index if not exists idx_conversations_favorite on public.conversations (user_id, favorite) where favorite;
create index if not exists idx_messages_conversation on public.messages (conversation_id, created_at);
create index if not exists idx_documents_user on public.documents (user_id, created_at desc);
create index if not exists idx_chunks_document on public.document_chunks (document_id);
create index if not exists idx_chunks_tsv on public.document_chunks using gin (content_tsv);
create index if not exists idx_knowledge_user on public.knowledge_items (user_id, updated_at desc);
create index if not exists idx_knowledge_tsv on public.knowledge_items using gin (content_tsv);
create index if not exists idx_usage_user on public.usage_logs (user_id, created_at desc);

-- ------------------------------------------------------------
-- Row Level Security
-- ------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.knowledge_items enable row level security;
alter table public.agent_settings enable row level security;
alter table public.usage_logs enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Conversaciones
drop policy if exists "conversations_all_own" on public.conversations;
create policy "conversations_all_own" on public.conversations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Mensajes
drop policy if exists "messages_all_own" on public.messages;
create policy "messages_all_own" on public.messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Documentos
drop policy if exists "documents_all_own" on public.documents;
create policy "documents_all_own" on public.documents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "chunks_all_own" on public.document_chunks;
create policy "chunks_all_own" on public.document_chunks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Conocimiento
drop policy if exists "knowledge_all_own" on public.knowledge_items;
create policy "knowledge_all_own" on public.knowledge_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Configuración del agente
drop policy if exists "settings_all_own" on public.agent_settings;
create policy "settings_all_own" on public.agent_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Registro de uso
drop policy if exists "usage_select_own" on public.usage_logs;
create policy "usage_select_own" on public.usage_logs for select using (auth.uid() = user_id);
drop policy if exists "usage_insert_own" on public.usage_logs;
create policy "usage_insert_own" on public.usage_logs for insert with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- Búsqueda unificada (solo para el backend con service_role)
-- ------------------------------------------------------------
create or replace function public.search_all(
  p_user_id uuid,
  p_query text,
  p_limit integer default 8
)
returns table (
  kind text,
  ref_id uuid,
  title text,
  snippet text,
  content text,
  rank real
)
language sql
stable
security definer
set search_path = public
as $$
  with q as (
    select websearch_to_tsquery('spanish', p_query) as tsq
  ),
  results as (
    select
      'knowledge'::text as kind,
      k.id as ref_id,
      k.title,
      ts_headline('spanish', k.content, q.tsq, 'StartSel=[, StopSel=], MaxWords=40, MinWords=10') as snippet,
      k.content,
      ts_rank(k.content_tsv, q.tsq) as rank
    from public.knowledge_items k, q
    where k.user_id = p_user_id and k.content_tsv @@ q.tsq
    union all
    select
      'document'::text as kind,
      d.id as ref_id,
      d.name as title,
      ts_headline('spanish', c.content, q.tsq, 'StartSel=[, StopSel=], MaxWords=40, MinWords=10') as snippet,
      c.content,
      ts_rank(c.content_tsv, q.tsq) as rank
    from public.document_chunks c
    join public.documents d on d.id = c.document_id, q
    where c.user_id = p_user_id and c.content_tsv @@ q.tsq
  )
  select * from results order by rank desc limit p_limit * 3;
$$;

revoke all on function public.search_all(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.search_all(uuid, text, integer) to service_role;

-- ------------------------------------------------------------
-- Storage de documentos privados
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

drop policy if exists "documents_storage_select_own" on storage.objects;
create policy "documents_storage_select_own" on storage.objects
  for select using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "documents_storage_insert_own" on storage.objects;
create policy "documents_storage_insert_own" on storage.objects
  for insert with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "documents_storage_delete_own" on storage.objects;
create policy "documents_storage_delete_own" on storage.objects
  for delete using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
