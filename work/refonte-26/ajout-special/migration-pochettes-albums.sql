-- « Ajout spécial » : pochettes des albums officiels choisies par le créateur (image et version animée) et découpage en CD.
-- Fichiers gardés tels quels (jamais recompressés). Lecture publique, écriture réservée au créateur.
create table if not exists public.au_album_covers_28 (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,80}$'),
  still_url text not null default '',
  motion_url text not null default '',
  -- Découpage en CD : rang (à partir de 0) du premier titre de chaque CD après le premier. null = découpage d'origine.
  discs integer[],
  updated_at timestamptz not null default now()
);
alter table public.au_album_covers_28 enable row level security;
revoke all on public.au_album_covers_28 from public, anon, authenticated;

create or replace function public.au_album_covers_28(p_action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_slug text := coalesce(p->>'slug', '');
  v_still text := btrim(coalesce(p->>'still', ''));
  v_discs integer[];
  v_motion text := btrim(coalesce(p->>'motion', ''));
  -- Seulement notre propre espace de fichiers, ou un fichier direct d'Archive.org.
  c_img constant text := '^https://(archive\.org/download/|djjfzymrkncwhrocpxjo\.supabase\.co/storage/v1/object/public/au-album-covers/)[^[:space:]"''<>\\]+\.(jpg|jpeg|png|webp|avif|gif)$';
  c_mov constant text := '^https://(archive\.org/download/|djjfzymrkncwhrocpxjo\.supabase\.co/storage/v1/object/public/au-album-covers/)[^[:space:]"''<>\\]+\.(mp4|webm|gif|webp|avif)$';
begin
  if p_action = 'list' then
    return coalesce((select jsonb_object_agg(slug, jsonb_build_object('still', still_url, 'motion', motion_url, 'discs', to_jsonb(discs))) from public.au_album_covers_28), '{}'::jsonb);
  end if;
  if not coalesce(public.au_is_creator(), false) then
    raise exception 'Réservé au créateur.' using errcode = 'P0001';
  end if;
  if v_slug !~ '^[a-z0-9-]{1,80}$' then raise exception 'Album inconnu.' using errcode = 'P0001'; end if;
  if p_action = 'save' then
    if length(v_still) > 600 or length(v_motion) > 600 then raise exception 'Ce lien est trop long.' using errcode = 'P0001'; end if;
    if v_still <> '' and v_still !~* c_img then raise exception 'La pochette fixe doit être une image (JPG, PNG, WebP, AVIF ou GIF).' using errcode = 'P0001'; end if;
    if v_motion <> '' and v_motion !~* c_mov then raise exception 'La version animée doit être en MP4, WebM, GIF, WebP ou AVIF.' using errcode = 'P0001'; end if;
    insert into public.au_album_covers_28 (slug, still_url, motion_url) values (v_slug, v_still, v_motion)
    on conflict (slug) do update set still_url = excluded.still_url, motion_url = excluded.motion_url, updated_at = now();
    return jsonb_build_object('ok', true);
  end if;
  if p_action = 'discs' then
    if jsonb_typeof(p->'discs') = 'array' then
      if jsonb_array_length(p->'discs') > 9 or exists (select 1 from jsonb_array_elements(p->'discs') e where jsonb_typeof(e) <> 'number' or e::text !~ '^[1-9][0-9]{0,2}$') then
        raise exception 'Découpage invalide.' using errcode = 'P0001';
      end if;
      select coalesce(array_agg(distinct e::text::integer order by e::text::integer), '{}') into v_discs from jsonb_array_elements(p->'discs') e;
    elsif coalesce(jsonb_typeof(p->'discs'), 'null') <> 'null' then
      raise exception 'Découpage invalide.' using errcode = 'P0001';
    end if;
    insert into public.au_album_covers_28 (slug, discs) values (v_slug, v_discs)
    on conflict (slug) do update set discs = excluded.discs, updated_at = now();
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'Action inconnue.' using errcode = 'P0001';
end $$;
revoke all on function public.au_album_covers_28(text, jsonb) from public;
grant execute on function public.au_album_covers_28(text, jsonb) to anon, authenticated;

-- 50 Mo : maximum par fichier de l'offre Supabase actuelle.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('au-album-covers', 'au-album-covers', true, 52428800,
  array['image/jpeg','image/png','image/webp','image/avif','image/gif','video/mp4','video/webm'])
on conflict (id) do nothing;
create policy album_covers_creator_insert_28 on storage.objects for insert to authenticated
  with check (bucket_id = 'au-album-covers' and (select public.au_is_creator()));
create policy album_covers_creator_select_28 on storage.objects for select to authenticated
  using (bucket_id = 'au-album-covers' and (select public.au_is_creator()));
create policy album_covers_creator_delete_28 on storage.objects for delete to authenticated
  using (bucket_id = 'au-album-covers' and (select public.au_is_creator()));
