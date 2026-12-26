-- Paroles des albums officiels, collées à la main par le créateur, titre par titre. Lecture publique, écriture réservée au créateur.
-- Installée le 26 décembre 2026 avec l’accord d’Iloan (migration album_lyrics_31).
create table if not exists public.au_album_lyrics_31 (
  slug text not null check (slug ~ '^[a-z0-9-]{1,80}$'),
  song text not null check (length(song) between 1 and 160),
  body text not null check (length(body) between 1 and 12000),
  updated_at timestamptz not null default now(),
  primary key (slug, song)
);
alter table public.au_album_lyrics_31 enable row level security;
revoke all on public.au_album_lyrics_31 from public, anon, authenticated;

create or replace function public.au_album_lyrics_31(p_action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_slug text := coalesce(p->>'slug', '');
  v_song text := btrim(coalesce(p->>'song', ''));
  v_body text := btrim(replace(coalesce(p->>'body', ''), E'\r', ''), E' \n\t');
begin
  if v_slug !~ '^[a-z0-9-]{1,80}$' then raise exception 'Album inconnu.' using errcode = 'P0001'; end if;
  if p_action = 'album' then
    return coalesce((select jsonb_object_agg(song, body) from public.au_album_lyrics_31 where slug = v_slug), '{}'::jsonb);
  end if;
  if not coalesce(public.au_is_creator(), false) then raise exception 'Réservé au créateur.' using errcode = 'P0001'; end if;
  if p_action = 'save' then
    if length(v_song) not between 1 and 160 then raise exception 'Titre inconnu.' using errcode = 'P0001'; end if;
    if length(v_body) > 12000 then raise exception 'Ce texte est trop long (12 000 signes au plus).' using errcode = 'P0001'; end if;
    if v_body = '' then
      delete from public.au_album_lyrics_31 where slug = v_slug and song = v_song;
    else
      insert into public.au_album_lyrics_31 (slug, song, body) values (v_slug, v_song, v_body)
      on conflict (slug, song) do update set body = excluded.body, updated_at = now();
    end if;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'Action inconnue.' using errcode = 'P0001';
end $$;
revoke all on function public.au_album_lyrics_31(text, jsonb) from public;
grant execute on function public.au_album_lyrics_31(text, jsonb) to anon, authenticated;
