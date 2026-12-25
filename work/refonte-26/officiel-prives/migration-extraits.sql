-- Extraits courts choisis par le créateur, titre par titre, pour les albums officiels. 30 secondes au plus : jamais un morceau entier.
-- Seule l'adresse est gardée ; le fichier reste sur Archive.org. Lecture publique, écriture réservée au créateur.
create table if not exists public.au_album_extracts_30 (
  slug text not null check (slug ~ '^[a-z0-9-]{1,80}$'),
  rank integer not null check (rank between 0 and 299),
  title text not null check (length(title) between 1 and 200),
  url text not null check (length(url) <= 600),
  seconds numeric(5,2) not null check (seconds > 0 and seconds <= 31), -- 30 s, avec 1 s de marge d'encodage
  updated_at timestamptz not null default now(),
  primary key (slug, rank)
);
alter table public.au_album_extracts_30 enable row level security;
revoke all on public.au_album_extracts_30 from public, anon, authenticated;

create or replace function public.au_album_extracts_30(p_action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_slug text := coalesce(p->>'slug', '');
  v_rank integer;
  v_url text := btrim(coalesce(p->>'url', ''));
  v_title text := btrim(coalesce(p->>'title', ''));
  v_seconds numeric;
begin
  if p_action = 'list' then
    return coalesce((select jsonb_object_agg(slug, rows) from (select slug, jsonb_object_agg(rank::text, jsonb_build_object('title', title, 'url', url)) as rows
      from public.au_album_extracts_30 group by slug) s), '{}'::jsonb);
  end if;
  if not coalesce(public.au_is_creator(), false) then raise exception 'Réservé au créateur.' using errcode = 'P0001'; end if;
  if v_slug !~ '^[a-z0-9-]{1,80}$' or coalesce(p->>'rank', '') !~ '^[0-9]{1,3}$' then raise exception 'Titre inconnu.' using errcode = 'P0001'; end if;
  v_rank := (p->>'rank')::integer;
  if p_action = 'remove' then
    delete from public.au_album_extracts_30 where slug = v_slug and rank = v_rank;
    return jsonb_build_object('ok', true);
  end if;
  if p_action <> 'save' then raise exception 'Action inconnue.' using errcode = 'P0001'; end if;
  if v_rank > 299 or length(v_title) not between 1 and 200 then raise exception 'Titre inconnu.' using errcode = 'P0001'; end if;
  if length(v_url) > 600 or v_url !~* '^https://archive\.org/download/[^[:space:]"''<>\\]+\.(mp3|m4a|aac|ogg|opus|flac|wav)$' then
    raise exception 'Colle le lien direct d’un fichier audio Archive.org.' using errcode = 'P0001'; end if;
  if coalesce(p->>'seconds', '') !~ '^[0-9]{1,5}(\.[0-9]+)?$' then raise exception 'Durée illisible.' using errcode = 'P0001'; end if;
  v_seconds := (p->>'seconds')::numeric;
  if v_seconds <= 0 or v_seconds > 31 then raise exception 'Un extrait dure 30 secondes au plus.' using errcode = 'P0001'; end if;
  insert into public.au_album_extracts_30 (slug, rank, title, url, seconds) values (v_slug, v_rank, v_title, v_url, v_seconds)
  on conflict (slug, rank) do update set title = excluded.title, url = excluded.url, seconds = excluded.seconds, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.au_album_extracts_30(text, jsonb) from public;
grant execute on function public.au_album_extracts_30(text, jsonb) to anon, authenticated;
