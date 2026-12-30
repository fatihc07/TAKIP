-- TAKIP — Supabase Ortak Veritabanı Şeması
-- Bu SQL'i Supabase Dashboard > SQL Editor kısmına yapıştırıp "Run" deyin.

create table if not exists public.tracker_workspace (
  id text primary key,
  data jsonb not null default '{"version":2,"updatedAt":"","updatedBy":"","items":[],"activity":[]}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);

-- Başlangıç boş ortak kayıt
insert into public.tracker_workspace (id, data, updated_by)
values (
  'shared',
  '{"version":2,"updatedAt":"","updatedBy":"","items":[],"activity":[]}'::jsonb,
  ''
)
on conflict (id) do nothing;

-- Data API erişimi
grant usage on schema public to authenticated;
grant select, insert, update on public.tracker_workspace to authenticated;

-- RLS aktif
alter table public.tracker_workspace enable row level security;

-- Sadece GitHub ile giriş yapmış (authenticated) kullanıcılar ortak dashboard'u görebilir ve güncelleyebilir.
drop policy if exists "tracker_select_authenticated" on public.tracker_workspace;
create policy "tracker_select_authenticated"
  on public.tracker_workspace
  for select
  to authenticated
  using (id = 'shared');

drop policy if exists "tracker_insert_authenticated" on public.tracker_workspace;
create policy "tracker_insert_authenticated"
  on public.tracker_workspace
  for insert
  to authenticated
  with check (id = 'shared');

drop policy if exists "tracker_update_authenticated" on public.tracker_workspace;
create policy "tracker_update_authenticated"
  on public.tracker_workspace
  for update
  to authenticated
  using (id = 'shared')
  with check (id = 'shared');

-- Realtime (canlı senkronizasyon) etkinleştirme
alter publication supabase_realtime add table public.tracker_workspace;

-- (İsteğe Bağlı Güvenlik) İkiniz bir kez giriş yaptıktan sonra sadece 2 kullanıcıya
-- kilitlemek isterseniz Authentication > Users tablosundan UUID'lerinizi kopyalayıp
-- yukarıdaki policy USING/WITH CHECK ifadelerine şunu ekleyebilirsiniz:
--   and (select auth.uid()) in ('SENIN_UUID', 'HOCANIN_UUID')
