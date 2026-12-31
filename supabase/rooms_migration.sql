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

-- RLS sonsuz döngü (infinite recursion) önleyici yardımcı fonksiyonlar
create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.tracker_room_members
    where room_id = p_room_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_room_owner(p_room_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.tracker_rooms
    where id = p_room_id and owner_id = auth.uid()
  );
$$;

grant execute on function public.is_room_member(uuid) to authenticated;
grant execute on function public.is_room_owner(uuid) to authenticated;

-- tracker_rooms: Sadece üyesi veya sahibi olunan odalar görülebilir
drop policy if exists "rooms_select_member" on public.tracker_rooms;
create policy "rooms_select_member"
  on public.tracker_rooms for select
  to authenticated
  using (
    owner_id = (select auth.uid())
    or public.is_room_member(id)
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
  using (public.is_room_member(id))
  with check (public.is_room_member(id));

drop policy if exists "rooms_delete_creator" on public.tracker_rooms;
create policy "rooms_delete_creator"
  on public.tracker_rooms for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- tracker_room_members: Kendi üyeliğini veya üye/sahip olduğu odaların üyelerini gör (sonsuz döngüsüz!)
drop policy if exists "room_members_select" on public.tracker_room_members;
create policy "room_members_select"
  on public.tracker_room_members for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_room_owner(room_id)
    or public.is_room_member(room_id)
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

-- 6. Odaya katılma istekleri tablosu (oda sahibi onaylayınca üye olur)
create table if not exists public.tracker_room_requests (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.tracker_rooms(id) on delete cascade,
  requester_id uuid not null default auth.uid(),
  requester_login text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  unique (room_id, requester_id)
);

grant select, insert, update, delete on public.tracker_room_requests to authenticated;
alter table public.tracker_room_requests enable row level security;

-- tracker_room_requests: RLS (sonsuz döngüsüz)
drop policy if exists "room_requests_select" on public.tracker_room_requests;
create policy "room_requests_select"
  on public.tracker_room_requests for select
  to authenticated
  using (
    requester_id = (select auth.uid())
    or public.is_room_owner(room_id)
  );

drop policy if exists "room_requests_insert_self" on public.tracker_room_requests;
create policy "room_requests_insert_self"
  on public.tracker_room_requests for insert
  to authenticated
  with check (requester_id = (select auth.uid()));

drop policy if exists "room_requests_update_owner" on public.tracker_room_requests;
create policy "room_requests_update_owner"
  on public.tracker_room_requests for update
  to authenticated
  using (
    exists (
      select 1 from public.tracker_rooms r
      where r.id = room_id and r.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.tracker_rooms r
      where r.id = room_id and r.owner_id = (select auth.uid())
    )
  );

drop policy if exists "room_requests_delete_owner" on public.tracker_room_requests;
create policy "room_requests_delete_owner"
  on public.tracker_room_requests for delete
  to authenticated
  using (
    requester_id = (select auth.uid())
    or exists (
      select 1 from public.tracker_rooms r
      where r.id = room_id and r.owner_id = (select auth.uid())
    )
  );

-- Davet koduyla odaya katılma İSTEĞİ gönderme (hemen üye yapmaz!)
create or replace function public.request_join_room_by_code(p_code text, p_login text)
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

  -- Zaten üye ise bildir
  if exists (
    select 1 from public.tracker_room_members
    where room_id = v_room.id and user_id = auth.uid()
  ) then
    return jsonb_build_object('status', 'already_member', 'room_id', v_room.id, 'room_name', v_room.name);
  end if;

  insert into public.tracker_room_requests (room_id, requester_id, requester_login, status)
  values (v_room.id, auth.uid(), coalesce(p_login, ''), 'pending')
  on conflict (room_id, requester_id)
  do update set status = 'pending', requester_login = excluded.requester_login, created_at = now();

  return jsonb_build_object('status', 'pending', 'room_id', v_room.id, 'room_name', v_room.name);
end;
$$;

-- Oda sahibinin isteği ONAYLAMA fonksiyonu
create or replace function public.approve_room_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.tracker_room_requests%rowtype;
  v_room public.tracker_rooms%rowtype;
begin
  select * into v_req from public.tracker_room_requests where id = p_request_id;
  if not found then
    raise exception 'İstek bulunamadı.';
  end if;

  select * into v_room from public.tracker_rooms where id = v_req.room_id;
  if not found or v_room.owner_id <> auth.uid() then
    raise exception 'Bu isteği yalnızca oda sahibi onaylayabilir.';
  end if;

  update public.tracker_room_requests set status = 'approved' where id = p_request_id;

  insert into public.tracker_room_members (room_id, user_id, user_login)
  values (v_req.room_id, v_req.requester_id, v_req.requester_login)
  on conflict (room_id, user_id) do update set user_login = excluded.user_login;

  return jsonb_build_object('ok', true, 'room_id', v_req.room_id);
end;
$$;

-- Oda sahibinin isteği REDDETME fonksiyonu
create or replace function public.reject_room_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.tracker_room_requests%rowtype;
  v_room public.tracker_rooms%rowtype;
begin
  select * into v_req from public.tracker_room_requests where id = p_request_id;
  if not found then
    raise exception 'İstek bulunamadı.';
  end if;

  select * into v_room from public.tracker_rooms where id = v_req.room_id;
  if not found or v_room.owner_id <> auth.uid() then
    raise exception 'Bu isteği yalnızca oda sahibi reddedebilir.';
  end if;

  update public.tracker_room_requests set status = 'rejected' where id = p_request_id;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.request_join_room_by_code(text, text) to authenticated;
grant execute on function public.approve_room_request(uuid) to authenticated;
grant execute on function public.reject_room_request(uuid) to authenticated;
