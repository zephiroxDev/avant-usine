-- Infos des albums officiels corrigées à la main par le créateur (titre, artiste, date, type, tracklist, CD). Lecture publique, écriture réservée au créateur.
-- À installer seulement avec l’accord d’Iloan. Sans elle, le site affiche les infos d’origine (v26/js/data/albums.js).
create table if not exists public.au_album_info_32 (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,80}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 60000),
  updated_at timestamptz not null default now()
);
alter table public.au_album_info_32 enable row level security;
revoke all on public.au_album_info_32 from public, anon, authenticated;

create or replace function public.au_album_info_32(p_action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_slug text := coalesce(p->>'slug', '');
  v_title text := btrim(coalesce(p->>'title', ''));
  v_date text := btrim(coalesce(p->>'date', ''));
  v_tracks jsonb; v_discs jsonb; v_extra int; n int;
begin
  if p_action = 'list' then
    return coalesce((select jsonb_object_agg(slug, data) from public.au_album_info_32), '{}'::jsonb);
  end if;
  if not coalesce(public.au_is_creator(), false) then raise exception 'Réservé au créateur.' using errcode = 'P0001'; end if;
  if v_slug !~ '^[a-z0-9-]{1,80}$' then raise exception 'Album inconnu.' using errcode = 'P0001'; end if;
  if p_action not in ('save', 'reset') then raise exception 'Action inconnue.' using errcode = 'P0001'; end if;

  if p_action = 'reset' then
    delete from public.au_album_info_32 where slug = v_slug;
  else
    if length(v_title) not between 1 and 120 then raise exception 'Il faut un titre d’album (120 signes au plus).' using errcode = 'P0001'; end if;
    if v_date <> '' then
      if v_date !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Date invalide.' using errcode = 'P0001'; end if;
      begin perform v_date::date; exception when others then raise exception 'Date invalide.' using errcode = 'P0001'; end;
    end if;
    if coalesce(p->>'type', '') not in ('album', 'tape', 'live', 'collab', 'old') then raise exception 'Type inconnu.' using errcode = 'P0001'; end if;
    if jsonb_typeof(p->'tracks') is distinct from 'array' or jsonb_array_length(p->'tracks') not between 1 and 120 then raise exception 'Il faut entre 1 et 120 titres.' using errcode = 'P0001'; end if;
    if exists (select 1 from jsonb_array_elements(p->'tracks') t where length(btrim(coalesce(t->>'t', ''))) not between 1 and 160 or length(coalesce(t->>'f', '')) > 200 or coalesce(t->>'s', '0') !~ '^\d{1,5}$')
      then raise exception 'Un titre est vide, trop long, ou sa durée est invalide.' using errcode = 'P0001'; end if;
    select jsonb_agg(jsonb_build_object('t', btrim(t->>'t'), 's', coalesce(t->>'s', '0')::int, 'f', btrim(coalesce(t->>'f', '')), 'o', left(coalesce(t->>'o', ''), 160)) order by i)
      into v_tracks from jsonb_array_elements(p->'tracks') with ordinality x(t, i);
    n := jsonb_array_length(v_tracks);
    select coalesce(jsonb_agg(d order by d), '[]'::jsonb) into v_discs from (select distinct (e #>> '{}')::int d
      from jsonb_array_elements(case when jsonb_typeof(p->'discs') = 'array' then p->'discs' else '[]'::jsonb end) e where e #>> '{}' ~ '^\d{1,3}$') q where d between 1 and n - 1;
    if coalesce(p->>'extra', '') ~ '^\d{1,3}$' then v_extra := (p->>'extra')::int; if v_extra not between 1 and n - 1 then v_extra := null; end if; end if;
    insert into public.au_album_info_32 (slug, data) values (v_slug, jsonb_build_object('title', v_title, 'artist', left(btrim(coalesce(p->>'artist', '')), 120), 'date', v_date, 'type', p->>'type',
      'tracks', v_tracks, 'discs', v_discs, 'extra', v_extra, 'extraName', left(btrim(coalesce(p->>'extraName', '')), 60)))
    on conflict (slug) do update set data = excluded.data, updated_at = now();
  end if;

  -- Un titre renommé garde les paroles déjà collées.
  if jsonb_typeof(p->'renames') = 'array' then
    with r as (select distinct on (x->>'from') x->>'from' f, btrim(x->>'to') t from jsonb_array_elements(p->'renames') x where length(btrim(coalesce(x->>'to', ''))) between 1 and 160 and x->>'from' <> btrim(x->>'to')),
    r1 as (select distinct on (t) f, t from r),
    todo as (select l.song, l.body, r1.t from public.au_album_lyrics_31 l join r1 on r1.f = l.song where l.slug = v_slug
      and not exists (select 1 from public.au_album_lyrics_31 z where z.slug = v_slug and z.song = r1.t and z.song not in (select f from r1)))
    select coalesce(jsonb_agg(jsonb_build_object('song', song, 'body', body, 'to', t)), '[]'::jsonb) into v_tracks from todo;
    delete from public.au_album_lyrics_31 where slug = v_slug and song in (select x->>'song' from jsonb_array_elements(v_tracks) x);
    insert into public.au_album_lyrics_31 (slug, song, body) select v_slug, x->>'to', x->>'body' from jsonb_array_elements(v_tracks) x on conflict (slug, song) do nothing;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.au_album_info_32(text, jsonb) from public;
grant execute on function public.au_album_info_32(text, jsonb) to anon, authenticated;
