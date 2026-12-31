-- TAKIP — Güvenli Özel Storage (Private Bucket + Oda Üyeliğine Bağlı RLS) (v3.6)
-- Supabase Dashboard > SQL Editor kısmına yapıştırıp "Run" deyin.

-- 1. takip-docs bucket'ını PRIVATE yap (herkese açık linkleri kapat)
update storage.buckets
set public = false
where id = 'takip-docs';

-- Eğer bucket henüz yoksa private olarak oluştur
insert into storage.buckets (id, name, public)
values ('takip-docs', 'takip-docs', false)
on conflict (id) do update set public = false;

-- 2. Oda üyeliğini dosya yolundan kontrol eden yardımcı fonksiyon
-- Yeni dosyalar: <room_uuid>/<item_id>/...
-- Eski dosyalar (geçiş uyumluluğu): <item_id>/... (yalnızca giriş yapmış kullanıcılara)
create or replace function public.can_access_takip_file(p_name text)
returns boolean
language plpgsql
security definer
stable
set search_path = public
as $fn$
declare
  v_first text;
  v_room_id uuid;
begin
  if auth.uid() is null then
    return false;
  end if;

  v_first := split_part(p_name, '/', 1);

  -- İlk segment UUID formatında ise oda üyeliğini / sahipliğini zorunlu kıl
  if v_first ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_room_id := v_first::uuid;
    return public.is_room_member(v_room_id) or public.is_room_owner(v_room_id);
  end if;

  -- Eski 'shared' veya eski yollar (anon kapalı, yalnızca authenticated)
  return v_first = 'shared' or v_first like 'item_%';
end;
$fn$;

grant execute on function public.can_access_takip_file(text) to authenticated;

-- 3. Eski herkese açık (anon) politikaları kaldır ve oda bazlı RLS uygula
drop policy if exists "takip_docs_select" on storage.objects;
create policy "takip_docs_select"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'takip-docs' and public.can_access_takip_file(name));

drop policy if exists "takip_docs_insert" on storage.objects;
create policy "takip_docs_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'takip-docs' and public.can_access_takip_file(name));

drop policy if exists "takip_docs_update" on storage.objects;
create policy "takip_docs_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'takip-docs' and public.can_access_takip_file(name))
  with check (bucket_id = 'takip-docs' and public.can_access_takip_file(name));

drop policy if exists "takip_docs_delete" on storage.objects;
create policy "takip_docs_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'takip-docs' and public.can_access_takip_file(name));
