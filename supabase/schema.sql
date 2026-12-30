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

-- Word dosyaları (.docx / .doc) için Storage bucket ve erişim politikaları
insert into storage.buckets (id, name, public)
values ('takip-docs', 'takip-docs', true)
on conflict (id) do nothing;

drop policy if exists "takip_docs_select" on storage.objects;
create policy "takip_docs_select"
  on storage.objects for select
  to authenticated, anon
  using (bucket_id = 'takip-docs');

drop policy if exists "takip_docs_insert" on storage.objects;
create policy "takip_docs_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'takip-docs');

drop policy if exists "takip_docs_update" on storage.objects;
create policy "takip_docs_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'takip-docs')
  with check (bucket_id = 'takip-docs');

drop policy if exists "takip_docs_delete" on storage.objects;
create policy "takip_docs_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'takip-docs');

-- Otomatik yedekleme ve tek tıkla geri yükleme tablosu
create table if not exists public.tracker_backups (
  id uuid primary key default gen_random_uuid(),
  data jsonb not null,
  summary text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now()
);

grant select, insert, delete on public.tracker_backups to authenticated;

alter table public.tracker_backups enable row level security;

drop policy if exists "tracker_backups_select" on public.tracker_backups;
create policy "tracker_backups_select"
  on public.tracker_backups for select
  to authenticated
  using (true);

drop policy if exists "tracker_backups_insert" on public.tracker_backups;
create policy "tracker_backups_insert"
  on public.tracker_backups for insert
  to authenticated
  with check (true);

drop policy if exists "tracker_backups_delete" on public.tracker_backups;
create policy "tracker_backups_delete"
  on public.tracker_backups for delete
  to authenticated
  using (true);

-- Web Push (sistem bildirimleri) abonelik tablosu
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_login text not null,
  p256dh text not null,
  auth text not null,
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.push_subscriptions to authenticated;

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subs_select" on public.push_subscriptions;
create policy "push_subs_select"
  on public.push_subscriptions for select
  to authenticated
  using (true);

drop policy if exists "push_subs_insert" on public.push_subscriptions;
create policy "push_subs_insert"
  on public.push_subscriptions for insert
  to authenticated
  with check (true);

drop policy if exists "push_subs_update" on public.push_subscriptions;
create policy "push_subs_update"
  on public.push_subscriptions for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "push_subs_delete" on public.push_subscriptions;
create policy "push_subs_delete"
  on public.push_subscriptions for delete
  to authenticated
  using (true);

-- (İsteğe Bağlı Güvenlik) İkiniz bir kez giriş yaptıktan sonra sadece 2 kullanıcıya
-- kilitlemek isterseniz Authentication > Users tablosundan UUID'lerinizi kopyalayıp
-- yukarıdaki policy USING/WITH CHECK ifadelerine şunu ekleyebilirsiniz:
--   and (select auth.uid()) in ('SENIN_UUID', 'HOCANIN_UUID')
