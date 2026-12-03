-- Migration « patch_26_2_info_proposals_and_volume_prep » — À APPLIQUER SEULEMENT AVEC L'ACCORD D'ILOAN.
-- 26.2 : propositions de modification des infos d'un morceau + préparation anticipée des volumes.
-- Additive : nouvelles tables (privées, RLS sans politique) et nouvelles fonctions. Aucune fonction existante n'est modifiée.
-- Seule écriture dans une table existante : au_catalog, (1) quand le créateur accepte une proposition de titre,
-- (2) à la date de sortie d'un volume préparé, pour y ajouter les morceaux dont l'audio Archive.org est prêt.
-- Le site 26.2 détecte ces fonctions tout seul : dès qu'elles existent, « Modifier les infos » et les volumes préparés apparaissent.

create table if not exists public.au_info_proposals_26 (
  id bigserial primary key,
  track_key text not null,
  user_id uuid not null,
  nickname text not null default 'Membre',
  original_title text not null default '',
  original_feat text not null default '',
  proposed_title text not null default '',
  proposed_feat text not null default '',
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  decided_by uuid, decided_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.au_info_proposals_26 enable row level security;
create index if not exists au_info_proposals_26_pending on public.au_info_proposals_26(status, created_at desc);

create table if not exists public.au_volume_prep_26 (
  number int primary key check (number between 1 and 99),
  mode text not null default 'progressive' check (mode in ('progressive','private')),
  release_at timestamptz,
  count_reveal_at timestamptz,
  merged_at timestamptz,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.au_volume_prep_26 enable row level security;

create table if not exists public.au_volume_prep_tracks_26 (
  number int not null references public.au_volume_prep_26(number) on delete cascade,
  slot int not null check (slot between 1 and 200),
  title text not null default '',
  feat text not null default '',
  reveal_at timestamptz,
  audio_ready boolean not null default false,
  audio_url text not null default '',
  audio_ok boolean not null default false,
  audio_checked_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (number, slot)
);
alter table public.au_volume_prep_tracks_26 enable row level security;

revoke all on public.au_info_proposals_26, public.au_volume_prep_26, public.au_volume_prep_tracks_26 from anon, authenticated;

-- Titre complet au format du catalogue : « Titre (feat. X) ».
create or replace function au_private.full_title_26(t text, f text) returns text language sql immutable set search_path to '' as
$$ select btrim(t) || case when btrim(coalesce(f,''))<>'' then ' (feat. '||btrim(f)||')' else '' end $$;

-- Lien Archive.org exploitable par le lecteur actuel (fichier direct en https).
create or replace function au_private.archive_url_ok_26(u text) returns boolean language sql immutable set search_path to '' as
$$ select coalesce(u,'') ~* '^https://(archive\.org/download/|ia[0-9]+\.us\.archive\.org/)[^\s]+\.(mp3|m4a|aac|ogg|opus|flac|wav)$' $$;

/* ---------- Sortie complète : ajoute au catalogue public les morceaux écoutables d'un volume sorti ---------- */
create or replace function au_private.volume_prep_tick_26() returns void language plpgsql security definer set search_path to '' as $$
declare v record; t record; pub jsonb; dr jsonb; added int; item jsonb; fname text;
begin
  for v in select * from public.au_volume_prep_26 where release_at is not null and release_at <= now() loop
    perform pg_advisory_xact_lock(hashtextextended('au-prep-'||v.number, 26));
    select published, draft into pub, dr from public.au_catalog where number=v.number for update;
    if not found then continue; end if;
    pub := coalesce(pub, jsonb_build_object('number', v.number, 'title', 'Volume '||lpad(v.number::text,2,'0'), 'tracks', '[]'::jsonb));
    added := 0;
    for t in select * from public.au_volume_prep_tracks_26 where number=v.number and audio_ready and audio_ok and au_private.archive_url_ok_26(audio_url) order by slot loop
      if exists (select 1 from jsonb_array_elements(coalesce(pub->'tracks','[]'::jsonb)) x where (x->>'number')::int = t.slot) then continue; end if;
      fname := regexp_replace(t.audio_url, '^.*/', '');
      begin fname := convert_from(decode(regexp_replace(fname,'%([0-9A-Fa-f]{2})','\\x\1','g'),'escape'),'UTF8'); exception when others then null; end;
      item := jsonb_build_object('src', t.audio_url, 'title', au_private.full_title_26(t.title, t.feat), 'artist', 'JuL', 'genius', null,
        'number', t.slot, 'position', t.slot, 'filename', fname, 'archiveFilename', fname);
      pub := jsonb_set(pub, '{tracks}', coalesce(pub->'tracks','[]'::jsonb) || item);
      if dr is not null and not exists (select 1 from jsonb_array_elements(coalesce(dr->'tracks','[]'::jsonb)) x where (x->>'number')::int = t.slot) then
        dr := jsonb_set(dr, '{tracks}', coalesce(dr->'tracks','[]'::jsonb) || item);
      end if;
      added := added + 1;
    end loop;
    if added > 0 then
      pub := jsonb_set(pub, '{tracks}', (select coalesce(jsonb_agg(x order by (x->>'number')::int), '[]'::jsonb) from jsonb_array_elements(pub->'tracks') x));
      if dr is not null then dr := jsonb_set(dr, '{tracks}', (select coalesce(jsonb_agg(x order by (x->>'number')::int), '[]'::jsonb) from jsonb_array_elements(dr->'tracks') x)); end if;
      update public.au_catalog set published = pub, draft = dr, revision = revision + 1, updated_at = now() where number = v.number;
      update public.au_volume_prep_26 set merged_at = now() where number = v.number;
    end if;
  end loop;
end $$;

/* ---------- Lecture publique : jamais un titre, un lien audio ou un nombre non révélé ---------- */
create or replace function public.au_volume_prep_public_26() returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb;
begin
  begin perform au_private.volume_prep_tick_26(); exception when others then null; end;
  select coalesce(jsonb_agg(x order by (x->>'number')::int), '[]'::jsonb) into r from (
    select jsonb_build_object(
      'number', v.number,
      'release_at', v.release_at,
      'released', coalesce(v.release_at <= now(), false),
      'count', case when v.release_at <= now() or (v.mode='progressive' and v.count_reveal_at <= now())
                    then (select count(*) from public.au_volume_prep_tracks_26 t where t.number=v.number) else null end,
      'tracks', coalesce((select jsonb_agg(jsonb_build_object(
          'number', t.slot,
          'title', t.title,
          'feat', t.feat,
          'playable', t.audio_ready and t.audio_ok and au_private.archive_url_ok_26(t.audio_url),
          'src', case when t.audio_ready and t.audio_ok and au_private.archive_url_ok_26(t.audio_url) then t.audio_url else null end
        ) order by t.slot)
        from public.au_volume_prep_tracks_26 t
        where t.number = v.number and btrim(t.title) <> ''
          and (v.release_at <= now() or (v.mode='progressive' and t.reveal_at <= now()))), '[]'::jsonb)
    ) x
    from public.au_volume_prep_26 v
  ) q;
  return r;
end $$;

/* ---------- Studio (créateur) : préparer un volume ---------- */
create or replace function public.au_volume_prep_26(p_action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare u uuid := auth.uid(); n int; s int; r jsonb;
begin
  if not public.au_is_creator() then raise exception 'Réservé au créateur.'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 200000 then raise exception 'Demande invalide.'; end if;
  n := nullif(p->>'number','')::int;
  if p_action = 'list' then
    select coalesce(jsonb_agg(jsonb_build_object('number', v.number, 'mode', v.mode, 'release_at', v.release_at, 'count_reveal_at', v.count_reveal_at, 'updated_at', v.updated_at,
      'tracks', coalesce((select jsonb_agg(to_jsonb(t) - 'number' order by t.slot) from public.au_volume_prep_tracks_26 t where t.number=v.number), '[]'::jsonb)) order by v.number), '[]'::jsonb)
      into r from public.au_volume_prep_26 v;
    return r;
  end if;
  if n is null or n < 1 or n > 99 then raise exception 'Volume invalide.'; end if;
  if p_action = 'volume' then
    if coalesce(p->>'mode','progressive') not in ('progressive','private') then raise exception 'Mode invalide.'; end if;
    insert into public.au_volume_prep_26(number, mode, release_at, count_reveal_at, updated_by, updated_at)
    values (n, coalesce(p->>'mode','progressive'), nullif(p->>'release_at','')::timestamptz, nullif(p->>'count_reveal_at','')::timestamptz, u, now())
    on conflict (number) do update set mode = excluded.mode, release_at = excluded.release_at, count_reveal_at = excluded.count_reveal_at, updated_by = u, updated_at = now();
    return jsonb_build_object('ok', true);
  elsif p_action = 'slots' then
    s := (p->>'count')::int;
    if s is null or s < 0 or s > 200 then raise exception 'Nombre de morceaux invalide (0 à 200).'; end if;
    insert into public.au_volume_prep_26(number, updated_by) values (n, u) on conflict (number) do nothing;
    if exists (select 1 from public.au_volume_prep_tracks_26 where number=n and slot > s and (btrim(title)<>'' or audio_url<>'')) then
      raise exception 'Des emplacements au-delà de % contiennent déjà des informations : vide-les d’abord.', s;
    end if;
    insert into public.au_volume_prep_tracks_26(number, slot) select n, g from generate_series(1, s) g on conflict do nothing;
    delete from public.au_volume_prep_tracks_26 where number=n and slot > s;
    update public.au_volume_prep_26 set updated_by=u, updated_at=now() where number=n;
    return jsonb_build_object('ok', true);
  elsif p_action = 'track' then
    s := (p->>'slot')::int;
    if not exists (select 1 from public.au_volume_prep_tracks_26 where number=n and slot=s) then raise exception 'Emplacement introuvable.'; end if;
    if length(coalesce(p->>'title','')) > 200 or length(coalesce(p->>'feat','')) > 200 then raise exception 'Texte trop long.'; end if;
    if coalesce((p->>'audio_ready')::boolean, false) and not au_private.archive_url_ok_26(btrim(p->>'audio_url')) then
      raise exception 'Ce lien Archive.org n’est pas utilisable : colle le lien direct du fichier audio (https://archive.org/download/…/fichier.mp3).';
    end if;
    update public.au_volume_prep_tracks_26 set
      title = btrim(coalesce(p->>'title', title)),
      feat = btrim(coalesce(p->>'feat', feat)),
      reveal_at = case when p ? 'reveal_at' then nullif(p->>'reveal_at','')::timestamptz else reveal_at end,
      audio_ready = coalesce((p->>'audio_ready')::boolean, audio_ready),
      audio_url = case when coalesce((p->>'audio_ready')::boolean, audio_ready) then btrim(coalesce(p->>'audio_url', audio_url)) else '' end,
      audio_ok = coalesce((p->>'audio_ready')::boolean, audio_ready) and coalesce((p->>'audio_verified')::boolean, false) and au_private.archive_url_ok_26(btrim(coalesce(p->>'audio_url', audio_url))),
      audio_checked_at = case when coalesce((p->>'audio_verified')::boolean, false) then now() else audio_checked_at end,
      updated_at = now()
    where number=n and slot=s;
    update public.au_volume_prep_26 set updated_by=u, updated_at=now() where number=n;
    return jsonb_build_object('ok', true);
  elsif p_action = 'remove' then
    delete from public.au_volume_prep_26 where number=n;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'Action inconnue.';
end $$;

/* ---------- Propositions de modification des infos ---------- */
create or replace function public.au_info_proposals_26(p_action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare u uuid; k text := p->>'track'; cur text; ot text; ofe text; nt text; nf text; r jsonb; row_ public.au_info_proposals_26; vn int; tn int; full_ text;
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 5000 then raise exception 'Demande invalide.'; end if;
  if p_action = 'propose' then
    u := public.au_social_member();
    select t->>'title' into cur from public.au_catalog c cross join lateral jsonb_array_elements(c.published->'tracks') t where c.number::text||':'||(t->>'number') = k;
    if cur is null then raise exception 'Morceau introuvable.'; end if;
    ot := btrim(coalesce(p->>'original_title','')); ofe := btrim(coalesce(p->>'original_feat',''));
    nt := btrim(coalesce(p->>'title','')); nf := btrim(coalesce(p->>'feat',''));
    if nt = '' then raise exception 'Le titre ne peut pas être vide.'; end if;
    if length(nt) > 200 or length(nf) > 200 or length(coalesce(p->>'note','')) > 500 then raise exception 'Texte trop long.'; end if;
    if nt = ot and nf = ofe then raise exception 'Rien n’a changé par rapport aux infos actuelles.'; end if;
    perform public.au_social_rate(u, 'info-proposal-26', 10, 3600);
    if exists (select 1 from public.au_info_proposals_26 where user_id=u and track_key=k and status='pending' and proposed_title=nt and proposed_feat=nf) then
      raise exception 'Tu as déjà envoyé cette proposition.';
    end if;
    insert into public.au_info_proposals_26(track_key, user_id, nickname, original_title, original_feat, proposed_title, proposed_feat, note)
    values (k, u, coalesce(public.au_profile_public(u)->>'nickname','Membre'), ot, ofe, nt, nf, btrim(coalesce(p->>'note','')));
    return jsonb_build_object('ok', true);
  end if;
  if not public.au_is_creator() then raise exception 'Réservé au créateur.'; end if;
  if p_action = 'queue' then
    select coalesce(jsonb_agg(to_jsonb(q) - 'user_id' - 'decided_by' order by q.created_at), '[]'::jsonb) into r from public.au_info_proposals_26 q where q.status='pending';
    return r;
  elsif p_action = 'decide' then
    select * into row_ from public.au_info_proposals_26 where id = (p->>'id')::bigint for update;
    if not found or row_.status <> 'pending' then raise exception 'Proposition introuvable ou déjà traitée.'; end if;
    if p->>'status' = 'rejected' then
      update public.au_info_proposals_26 set status='rejected', decided_by=auth.uid(), decided_at=now() where id=row_.id;
      return jsonb_build_object('ok', true);
    elsif p->>'status' = 'accepted' then
      vn := split_part(row_.track_key, ':', 1)::int; tn := split_part(row_.track_key, ':', 2)::int;
      full_ := au_private.full_title_26(row_.proposed_title, row_.proposed_feat);
      update public.au_catalog c set
        published = jsonb_set(c.published, '{tracks}', (select jsonb_agg(case when (x->>'number')::int = tn then jsonb_set(x, '{title}', to_jsonb(full_)) else x end order by o) from jsonb_array_elements(c.published->'tracks') with ordinality e(x, o))),
        draft = case when c.draft is null or jsonb_typeof(c.draft->'tracks') <> 'array' or jsonb_array_length(c.draft->'tracks') = 0 then c.draft
                     else jsonb_set(c.draft, '{tracks}', (select jsonb_agg(case when (x->>'number')::int = tn then jsonb_set(x, '{title}', to_jsonb(full_)) else x end order by o) from jsonb_array_elements(c.draft->'tracks') with ordinality e(x, o))) end,
        revision = c.revision + 1, updated_at = now()
      where c.number = vn and exists (select 1 from jsonb_array_elements(c.published->'tracks') x where (x->>'number')::int = tn);
      if not found then raise exception 'Morceau introuvable dans le catalogue.'; end if;
      update public.au_info_proposals_26 set status='accepted', decided_by=auth.uid(), decided_at=now() where id=row_.id;
      return jsonb_build_object('ok', true, 'title', full_);
    end if;
    raise exception 'Décision invalide.';
  end if;
  raise exception 'Action inconnue.';
end $$;

revoke all on function au_private.volume_prep_tick_26(), au_private.full_title_26(text,text), au_private.archive_url_ok_26(text) from public, anon, authenticated;
revoke execute on function public.au_volume_prep_26(text, jsonb), public.au_info_proposals_26(text, jsonb) from public, anon;
grant execute on function public.au_volume_prep_public_26() to anon, authenticated;
grant execute on function public.au_volume_prep_26(text, jsonb) to authenticated;
grant execute on function public.au_info_proposals_26(text, jsonb) to authenticated;
