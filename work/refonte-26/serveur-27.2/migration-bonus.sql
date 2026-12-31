-- 27.2 : titres bonus des albums officiels (proposés par les membres, vérifiés par le créateur, reliables à un morceau d'un volume).
-- Aucun son, aucune adresse audio. À installer seulement avec l'accord d'Iloan (migration album_bonus_33).
create table if not exists public.au_album_bonus_33 (
  id bigint generated always as identity primary key,
  slug text not null check (slug ~ '^[a-z0-9-]{1,70}$'),
  title text not null check (length(title) between 1 and 160),
  feat text not null default '' check (length(feat) <= 200),
  note text not null default '' check (length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  track_key text check (track_key ~ '^\d{1,3}:\d{1,3}$'),
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index if not exists au_album_bonus_33_once on public.au_album_bonus_33 (slug, lower(title)) where status <> 'rejected';
create index if not exists au_album_bonus_33_user on public.au_album_bonus_33 (user_id);
alter table public.au_album_bonus_33 enable row level security;
revoke all on public.au_album_bonus_33 from public, anon, authenticated;

create or replace function public.au_album_bonus_33(p_action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  u uuid;
  boss boolean := coalesce(public.au_is_creator(), false);
  v_slug text := coalesce(p->>'slug', '');
  v_title text := btrim(regexp_replace(coalesce(p->>'title', ''), '\s+', ' ', 'g'));
  v_feat text := btrim(regexp_replace(coalesce(p->>'feat', ''), '\s+', ' ', 'g'));
  v_note text := left(btrim(coalesce(p->>'note', '')), 300);
  v_key text := btrim(coalesce(p->>'track', ''));
  v_id bigint := case when coalesce(p->>'id', '') ~ '^\d{1,18}$' then (p->>'id')::bigint end;
  b public.au_album_bonus_33;
begin
  -- Lecture publique : titres acceptés seulement. Le lien vers un volume n'est donné que si le morceau est vraiment sorti.
  if p_action = 'list' then
    return coalesce((select jsonb_object_agg(slug, rows) from (
      select x.slug, jsonb_agg(jsonb_build_object('id', x.id, 't', x.title, 'f', x.feat, 'k', case when exists (
        select 1 from public.au_catalog c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.published->'tracks') = 'array' then c.published->'tracks' else '[]'::jsonb end) t
        where c.number::text || ':' || (t->>'number') = x.track_key) then x.track_key else '' end) order by x.id) rows
      from public.au_album_bonus_33 x where x.status = 'approved' group by x.slug) q), '{}'::jsonb);
  end if;

  if p_action = 'propose' then
    u := public.au_social_member();
    if v_slug !~ '^[a-z0-9-]{1,70}$' then raise exception 'Album inconnu.' using errcode = 'P0001'; end if;
    if length(v_title) not between 1 and 160 then raise exception 'Écris le titre du morceau (160 signes au plus).' using errcode = 'P0001'; end if;
    if length(v_feat) > 200 then raise exception 'La liste des invités est trop longue.' using errcode = 'P0001'; end if;
    select * into b from public.au_album_bonus_33 where slug = v_slug and lower(title) = lower(v_title) and status <> 'rejected';
    if found and (b.status = 'approved' or not boss) then
      raise exception '%', case when b.status = 'approved' then 'Ce titre est déjà dans les bonus de cet album.' else 'Ce titre a déjà été proposé, il attend d’être vérifié.' end using errcode = 'P0001';
    end if;
    if not boss then
      if (select count(*) from public.au_album_bonus_33 where user_id = u and status = 'pending') >= 30 then raise exception 'Tu as déjà 30 titres en attente. Laisse le temps de les vérifier.' using errcode = 'P0001'; end if;
      perform public.au_social_rate(u, 'album-bonus', 40, 86400);
    end if;
    begin
      if b.id is not null then
        update public.au_album_bonus_33 set status = 'approved', reviewed_at = now(), feat = case when v_feat = '' then feat else v_feat end where id = b.id returning * into b;
      else
        insert into public.au_album_bonus_33 (slug, title, feat, note, status, user_id, reviewed_at)
        values (v_slug, v_title, v_feat, v_note, case when boss then 'approved' else 'pending' end, u, case when boss then now() end) returning * into b;
      end if;
    exception when unique_violation then raise exception 'Ce titre a déjà été proposé.' using errcode = 'P0001'; end;
    return jsonb_build_object('id', b.id, 'direct', boss);
  end if;

  if p_action = 'mine' then
    u := public.au_social_member();
    return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 't', title, 'f', feat, 'status', status) order by id desc)
      from public.au_album_bonus_33 where user_id = u and status = 'pending'), '[]'::jsonb);
  end if;

  if not boss then raise exception 'Réservé au créateur.' using errcode = 'P0001'; end if;

  if p_action = 'queue' then
    return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'slug', x.slug, 't', x.title, 'f', x.feat, 'note', x.note, 'created_at', x.created_at,
      'profile', case when x.user_id is null then null else public.au_profile_public(x.user_id) end) order by x.id)
      from public.au_album_bonus_33 x where x.status = 'pending'), '[]'::jsonb);
  end if;

  if v_id is null then raise exception 'Titre bonus introuvable.' using errcode = 'P0001'; end if;
  select * into b from public.au_album_bonus_33 where id = v_id for update;
  if not found then raise exception 'Titre bonus introuvable.' using errcode = 'P0001'; end if;

  if p_action = 'decide' then
    if b.status <> 'pending' then raise exception 'Ce titre a déjà été traité.' using errcode = 'P0001'; end if;
    if coalesce(p->>'status', '') not in ('approved', 'rejected') then raise exception 'Décision inconnue.' using errcode = 'P0001'; end if;
    update public.au_album_bonus_33 set status = p->>'status', reviewed_at = now() where id = v_id;

  elsif p_action = 'save' then
    if length(v_title) not between 1 and 160 or length(v_feat) > 200 then raise exception 'Le titre est vide ou trop long.' using errcode = 'P0001'; end if;
    begin update public.au_album_bonus_33 set title = v_title, feat = v_feat where id = v_id;
    exception when unique_violation then raise exception 'Ce titre est déjà dans les bonus de cet album.' using errcode = 'P0001'; end;
    -- Les paroles déjà collées suivent le nouveau titre.
    if v_title <> b.title then
      delete from public.au_album_lyrics_31 where slug = b.slug || '-bonus' and song = v_title and exists (select 1 from public.au_album_lyrics_31 z where z.slug = b.slug || '-bonus' and z.song = b.title);
      update public.au_album_lyrics_31 set song = v_title where slug = b.slug || '-bonus' and song = b.title;
    end if;

  elsif p_action = 'link' then
    if v_key <> '' and not exists (select 1 from public.au_catalog c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.published->'tracks') = 'array' then c.published->'tracks' else '[]'::jsonb end) t
      where c.number::text || ':' || (t->>'number') = v_key) then raise exception 'Ce morceau n’est pas dans un volume sorti.' using errcode = 'P0001'; end if;
    update public.au_album_bonus_33 set track_key = nullif(v_key, '') where id = v_id;

  elsif p_action = 'remove' then
    delete from public.au_album_bonus_33 where id = v_id;
    delete from public.au_album_lyrics_31 where slug = b.slug || '-bonus' and song = b.title;

  else raise exception 'Action inconnue.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.au_album_bonus_33(text, jsonb) from public;
grant execute on function public.au_album_bonus_33(text, jsonb) to anon, authenticated;
