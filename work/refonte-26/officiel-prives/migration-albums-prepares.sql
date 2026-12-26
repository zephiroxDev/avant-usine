-- Albums officiels préparés à l'avance par le créateur. Rien ne sort du serveur tant que l'album est privé et pas encore sorti.
-- Aucune adresse audio : l'écoute reste celle des extraits Deezer (numéro de l'album).
create table if not exists public.au_album_prep_29 (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,80}$'),
  title text not null check (length(btrim(title)) between 1 and 120),
  kind text not null default 'album' check (kind in ('album','tape','live','collab')),
  announced boolean not null default false,
  show_tracks boolean not null default false,
  release_at timestamptz,
  still_url text not null default '',
  motion_url text not null default '',
  deezer bigint check (deezer > 0),
  tracks jsonb not null default '[]'::jsonb,
  discs integer[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.au_album_prep_29 enable row level security;
revoke all on public.au_album_prep_29 from public, anon, authenticated;

-- Ce que tout le monde peut lire : seulement les albums annoncés ou sortis ; la tracklist seulement si elle est montrée.
create or replace function public.au_album_prep_public_29()
returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', title, 'kind', kind, 'release_at', release_at,
    'released', coalesce(release_at <= now(), false), 'still', still_url, 'motion', motion_url,
    'deezer', case when release_at <= now() or show_tracks then deezer end,
    'tracks', case when release_at <= now() or show_tracks then tracks else '[]'::jsonb end,
    'discs', case when release_at <= now() or show_tracks then to_jsonb(discs) else '[]'::jsonb end)
    order by release_at desc nulls first), '[]'::jsonb)
  from public.au_album_prep_29 where announced or release_at <= now();
$$;

create or replace function public.au_album_prep_29(p_action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_title text := btrim(coalesce(p->>'title', ''));
  v_still text := btrim(coalesce(p->>'still', ''));
  v_motion text := btrim(coalesce(p->>'motion', ''));
  v_tracks jsonb := coalesce(p->'tracks', '[]'::jsonb);
  v_discs integer[];
  c_img constant text := '^https://(archive\.org/download/|djjfzymrkncwhrocpxjo\.supabase\.co/storage/v1/object/public/au-album-covers/)[^[:space:]"''<>\\]+\.(jpg|jpeg|png|webp|avif|gif)$';
  c_mov constant text := '^https://(archive\.org/download/|djjfzymrkncwhrocpxjo\.supabase\.co/storage/v1/object/public/au-album-covers/)[^[:space:]"''<>\\]+\.(mp4|webm|gif|webp|avif)$';
begin
  if not coalesce(public.au_is_creator(), false) then raise exception 'Réservé au créateur.' using errcode = 'P0001'; end if;
  if p_action = 'list' then
    return coalesce((select jsonb_agg(to_jsonb(a) order by a.release_at desc nulls first, a.updated_at desc) from public.au_album_prep_29 a), '[]'::jsonb);
  end if;
  if p_action = 'remove' then
    delete from public.au_album_prep_29 where id = v_id;
    return jsonb_build_object('ok', true);
  end if;
  if p_action <> 'save' then raise exception 'Action inconnue.' using errcode = 'P0001'; end if;
  if length(v_title) not between 1 and 120 then raise exception 'Écris le titre de l’album (120 caractères au plus).' using errcode = 'P0001'; end if;
  if length(v_still) > 600 or length(v_motion) > 600 then raise exception 'Ce lien est trop long.' using errcode = 'P0001'; end if;
  if v_still <> '' and v_still !~* c_img then raise exception 'La pochette fixe doit être une image (JPG, PNG, WebP, AVIF ou GIF).' using errcode = 'P0001'; end if;
  if v_motion <> '' and v_motion !~* c_mov then raise exception 'La version animée doit être en MP4, WebM, GIF, WebP ou AVIF.' using errcode = 'P0001'; end if;
  if jsonb_typeof(v_tracks) <> 'array' or jsonb_array_length(v_tracks) > 200 then raise exception 'La tracklist est limitée à 200 titres.' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(v_tracks) t where jsonb_typeof(t) <> 'object' or length(btrim(coalesce(t->>'title', ''))) not between 1 and 200
    or length(coalesce(t->>'feat', '')) > 300 or coalesce(t->>'seconds', '0') !~ '^[0-9]{1,5}$') then raise exception 'Un titre de la tracklist est vide ou trop long.' using errcode = 'P0001'; end if;
  if jsonb_typeof(coalesce(p->'discs', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p->'discs', '[]'::jsonb)) > 9
    or exists (select 1 from jsonb_array_elements(coalesce(p->'discs', '[]'::jsonb)) e where e::text !~ '^[1-9][0-9]{0,2}$') then raise exception 'Découpage en CD invalide.' using errcode = 'P0001'; end if;
  -- On ne garde que les champs connus : rien d'autre (un lien audio par exemple) ne peut entrer dans la tracklist.
  select coalesce(jsonb_agg(jsonb_build_object('title', btrim(t->>'title'), 'feat', btrim(coalesce(t->>'feat', '')), 'seconds', coalesce(t->>'seconds', '0')::integer) order by n), '[]'::jsonb)
    into v_tracks from jsonb_array_elements(v_tracks) with ordinality x(t, n);
  select coalesce(array_agg(distinct e::text::integer order by e::text::integer), '{}') into v_discs from jsonb_array_elements(coalesce(p->'discs', '[]'::jsonb)) e;
  if v_id is null then
    insert into public.au_album_prep_29 (slug, title) values (p->>'slug', v_title) returning id into v_id;
  end if;
  update public.au_album_prep_29 set title = v_title, kind = coalesce(nullif(p->>'kind', ''), 'album'),
    announced = coalesce((p->>'announced')::boolean, false), show_tracks = coalesce((p->>'show_tracks')::boolean, false),
    release_at = nullif(p->>'release_at', '')::timestamptz, still_url = v_still, motion_url = v_motion,
    deezer = nullif(p->>'deezer', '')::bigint, tracks = v_tracks, discs = v_discs, updated_at = now()
  where id = v_id;
  if not found then raise exception 'Cet album n’existe plus.' using errcode = 'P0001'; end if;
  return (select to_jsonb(a) from public.au_album_prep_29 a where a.id = v_id);
exception when unique_violation then raise exception 'Un album porte déjà ce nom.' using errcode = 'P0001';
end $$;
revoke all on function public.au_album_prep_29(text, jsonb), public.au_album_prep_public_29() from public, anon;
grant execute on function public.au_album_prep_29(text, jsonb) to authenticated;
grant execute on function public.au_album_prep_public_29() to anon, authenticated;
