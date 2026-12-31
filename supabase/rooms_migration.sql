-- TAKIP — Supabase Ortak Veritabanı + İzole Oda Sistemi Şeması (v2.9)
-- Bu SQL'i Supabase Dashboard > SQL Editor kısmına yapıştırıp "Run" deyin.

-- 1. Odalar tablosu (her hoca / ekip için tamamen izole alan)
create table if not exists public.tracker_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null,
  owner_id uuid not null default auth.uid(),
  created_by text not null default '',
  created_at timestamptz not null default now()
);

-- 2. Oda üyeleri tablosu
create table if not exists public.tracker_room_members (
  room_id uuid not null references public.tracker_rooms(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  user_login text not null default '',
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- 3. Workspace tablosu (id = room_id::text; eski 'shared' kaydı da korunur)
create table if not exists public.tracker_workspace (
  id text primary key,
  data jsonb not null default '{"version":2,"updatedAt":"","updatedBy":"","items":[],"activity":[]}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);

-- 4. Yedekler tablosuna isteğe bağlı room_id kolonu
alter table if exists public.tracker_backups
  add column if not exists room_id text not null default 'shared';

-- GRANT izinleri
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.tracker_rooms to authenticated;
grant select, insert, delete on public.tracker_room_members to authenticated;
grant select, insert, update on public.tracker_workspace to authenticated;

-- RLS aktif
alter table public.tracker_rooms enable row level security;
alter table public.tracker_room_members enable row level security;
alter table public.tracker_workspace enable row level security;

-- tracker_rooms: Sadece üyesi olunan odalar görülebilir
drop policy if exists "rooms_select_member" on public.tracker_rooms;
create policy "rooms_select_member"
  on public.tracker_rooms for select
  to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1 from public.tracker_room_members m
      where m.room_id = id and m.user_id = (select auth.uid())
    )
  );

drop policy if exists "rooms_insert_authenticated" on public.tracker_rooms;
create policy "rooms_insert_authenticated"
  on public.tracker_rooms for insert
  to authenticated
  with check (true);

drop policy if exists "rooms_update_creator" on public.tracker_rooms;
create policy "rooms_update_creator"
  on public.tracker_rooms for update
  to authenticated
  using (
    exists (
      select 1 from public.tracker_room_members m
      where m.room_id = id and m.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.tracker_room_members m
      where m.room_id = id and m.user_id = (select auth.uid())
    )
  );

drop policy if exists "rooms_delete_creator" on public.tracker_rooms;
create policy "rooms_delete_creator"
  on public.tracker_rooms for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- tracker_room_members: Kendi üyeliğini ve üye olduğu odaların üyelerini gör
drop policy if exists "room_members_select" on public.tracker_room_members;
create policy "room_members_select"
  on public.tracker_room_members for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.tracker_room_members me
      where me.room_id = tracker_room_members.room_id
        and me.user_id = (select auth.uid())
    )
  );

drop policy if exists "room_members_insert_self" on public.tracker_room_members;
create policy "room_members_insert_self"
  on public.tracker_room_members for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "room_members_delete_self" on public.tracker_room_members;
create policy "room_members_delete_self"
  on public.tracker_room_members for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- tracker_workspace: Her kullanıcı SADECE üye olduğu odanın verisini görebilir/güncelleyebilir
-- (Eski 'shared' kaydı geçiş sürecinde mevcut oturumlar için erişilebilir bırakılır)
drop policy if exists "tracker_select_authenticated" on public.tracker_workspace;
create policy "tracker_select_authenticated"
  on public.tracker_workspace for select
  to authenticated
  using (
    id = 'shared'
    or exists (
      select 1 from public.tracker_room_members m
      where m.room_id::text = id and m.user_id = (select auth.uid())
    )
  );

drop policy if exists "tracker_insert_authenticated" on public.tracker_workspace;
create policy "tracker_insert_authenticated"
  on public.tracker_workspace for insert
  to authenticated
  with check (
    id = 'shared'
    or exists (
      select 1 from public.tracker_room_members m
      where m.room_id::text = id and m.user_id = (select auth.uid())
    )
  );

drop policy if exists "tracker_update_authenticated" on public.tracker_workspace;
create policy "tracker_update_authenticated"
  on public.tracker_workspace for update
  to authenticated
  using (
    id = 'shared'
    or exists (
      select 1 from public.tracker_room_members m
      where m.room_id::text = id and m.user_id = (select auth.uid())
    )
  )
  with check (
    id = 'shared'
    or exists (
      select 1 from public.tracker_room_members m
      where m.room_id::text = id and m.user_id = (select auth.uid())
    )
  );

-- Davet koduyla odaya güvenli katılım RPC fonksiyonu
create or replace function public.join_room_by_code(p_code text, p_login text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.tracker_rooms%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Giriş yapmalısınız.';
  end if;

  select * into v_room
  from public.tracker_rooms
  where upper(invite_code) = upper(trim(p_code))
  limit 1;

  if not found then
    raise exception 'Geçersiz davet kodu.';
  end if;

  insert into public.tracker_room_members (room_id, user_id, user_login)
  values (v_room.id, auth.uid(), coalesce(p_login, ''))
  on conflict (room_id, user_id) do update set user_login = excluded.user_login;

  return to_jsonb(v_room);
end;
$$;

grant execute on function public.join_room_by_code(text, text) to authenticated;
