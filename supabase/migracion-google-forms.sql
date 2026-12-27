-- ============================================================================
-- Nutri Health — Integración con Google Forms
-- Migración PREPARADA para la sesión guiada con Alex. NO aplicar por
-- adelantado: se corre una sola vez en el SQL Editor del proyecto de
-- Supabase de Nutri Health, junto con el despliegue de la Edge Function
-- `google` y la captura de los secretos de OAuth.
--
-- Crea tres tablas, todas por cuenta (cada nutriólogo solo lo suyo):
--
--   google_conexiones   El token de refresco de Google de cada cuenta.
--                       RLS activado SIN políticas para clientes: ni anon
--                       ni authenticated pueden leerla o escribirla. Solo
--                       la Edge Function (service role) la toca. El token
--                       JAMÁS baja al navegador.
--   google_formularios  Registro de los formularios creados desde la app
--                       (la app los lee con su sesión; RLS por dueño).
--   google_envios       Anotación de envíos por WhatsApp: qué formulario
--                       se envió a qué paciente y cuándo (la escribe y la
--                       lee la app con su sesión; RLS por dueño). No guarda
--                       datos clínicos: solo la referencia del envío.
--
-- Es idempotente (if not exists / drop policy if exists): se puede correr
-- de nuevo sin duplicar nada.
-- ============================================================================

create table if not exists public.google_conexiones (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  email_google text,
  alcance text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

alter table public.google_conexiones enable row level security;
-- Sin políticas a propósito: con RLS activo y cero políticas, anon y
-- authenticated no pueden hacer nada; el service role de la Edge
-- Function no pasa por RLS.
revoke all on table public.google_conexiones from anon, authenticated;

create table if not exists public.google_formularios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  google_form_id text not null,
  titulo text not null,
  plantilla text,
  url_responder text,
  url_editar text,
  creado_en timestamptz not null default now()
);

create index if not exists idx_google_formularios_user
  on public.google_formularios (user_id, creado_en desc);

alter table public.google_formularios enable row level security;

drop policy if exists gf_formularios_select on public.google_formularios;
create policy gf_formularios_select on public.google_formularios
  for select to authenticated using (user_id = auth.uid());

drop policy if exists gf_formularios_insert on public.google_formularios;
create policy gf_formularios_insert on public.google_formularios
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists gf_formularios_update on public.google_formularios;
create policy gf_formularios_update on public.google_formularios
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists gf_formularios_delete on public.google_formularios;
create policy gf_formularios_delete on public.google_formularios
  for delete to authenticated using (user_id = auth.uid());

create table if not exists public.google_envios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  formulario_id uuid references public.google_formularios (id) on delete set null,
  google_form_id text,
  paciente_uid text,
  paciente_nombre text,
  enviado_en timestamptz not null default now()
);

create index if not exists idx_google_envios_user
  on public.google_envios (user_id, enviado_en desc);
create index if not exists idx_google_envios_paciente
  on public.google_envios (user_id, paciente_uid);

alter table public.google_envios enable row level security;

drop policy if exists gf_envios_select on public.google_envios;
create policy gf_envios_select on public.google_envios
  for select to authenticated using (user_id = auth.uid());

drop policy if exists gf_envios_insert on public.google_envios;
create policy gf_envios_insert on public.google_envios
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists gf_envios_delete on public.google_envios;
create policy gf_envios_delete on public.google_envios
  for delete to authenticated using (user_id = auth.uid());

-- Recargar el caché de esquema de PostgREST (patrón de las migraciones
-- anteriores del proyecto).
notify pgrst, 'reload schema';
