-- Avant l'usine 27.0 — à appliquer seulement avec l'accord d'Iloan.
-- 1. Photos de profil : le JPEG est accepté (les iPhone ne savent pas fabriquer de WebP).
-- 2. Genius : les 8 textes encore lus depuis l'intégration rejoignent le catalogue, puis les liens sont retirés.
-- 3. Paroles : proposer un ajout OU une modification sur n'importe quel morceau ; envoi du créateur appliqué aussitôt.
-- 4. Synchronisations : suppression en un bouton (créateur), rangées dans une archive, avec remise en ligne possible.
-- 5. Couplets : « qui chante quoi » même sans synchronisation.
-- 6. Compteurs exacts du catalogue pour le créateur.

-- 1 ------------------------------------------------------------------
do $m$
declare src text := pg_get_functiondef('public.au_social_pre_v12(text,jsonb)'::regprocedure); neuf text;
begin
  neuf := replace(src, '^data:image/webp;base64,', '^data:image/(webp|jpeg);base64,');
  if neuf = src then raise exception 'Règle des images introuvable : rien n’est modifié.'; end if;
  execute neuf;
end $m$;

-- 2 ------------------------------------------------------------------
do $m$
declare avant jsonb; apres jsonb; proprio uuid := (select user_id from public.au_account_roles where role='creator' order by user_id limit 1);
begin
  select jsonb_object_agg(k, public.au_sync_source(k)->>'hash') into avant
    from (select c.number||':'||(t->>'number') k from public.au_catalog c, jsonb_array_elements(c.published->'tracks') t) q;
  insert into public.au_catalog_history(number, document, actor)
    select number, published, proprio from public.au_catalog where published::text like '%"genius"%';
  update public.au_catalog c set
    published = jsonb_set(c.published, '{tracks}', (select coalesce(jsonb_agg(
      case when btrim(coalesce(x->>'lyrics',''))='' and g.body is not null then x||jsonb_build_object('lyrics', btrim(g.body, E' \n\r\t')) else x end - 'genius' order by o), '[]')
      from jsonb_array_elements(c.published->'tracks') with ordinality e(x,o)
      left join public.au_genius_sync_text g on g.track_key=c.number||':'||(x->>'number') and g.genius_id=x->'genius'->>'id')),
    draft = case when jsonb_typeof(c.draft->'tracks')='array' then jsonb_set(c.draft, '{tracks}', (select coalesce(jsonb_agg(
      case when btrim(coalesce(x->>'lyrics',''))='' and g.body is not null then x||jsonb_build_object('lyrics', btrim(g.body, E' \n\r\t')) else x end - 'genius' order by o), '[]')
      from jsonb_array_elements(c.draft->'tracks') with ordinality e(x,o)
      left join public.au_genius_sync_text g on g.track_key=c.number||':'||(x->>'number') and g.genius_id=x->'genius'->>'id')) else c.draft end,
    revision = c.revision+1, updated_at = now()
  where c.published::text like '%"genius"%';
  select jsonb_object_agg(k, public.au_sync_source(k)->>'hash') into apres
    from (select c.number||':'||(t->>'number') k from public.au_catalog c, jsonb_array_elements(c.published->'tracks') t) q;
  -- Garantie : pour chaque morceau, le texte lu par l'Atelier est exactement le même qu'avant.
  if avant is distinct from apres then raise exception 'Un texte aurait changé : rien n’est modifié.'; end if;
end $m$;

/* Texte de référence d'un morceau : correction acceptée, puis catalogue, puis texte de la synchronisation. */
create or replace function au_private.lyrics_text_27(k text) returns text
language sql stable security definer set search_path to '' as $f$
  select coalesce(
    (select body from au_private.release22_lyrics where track=k and btrim(body)<>''),
    (select nullif(btrim(t->>'lyrics'),'') from public.au_catalog c cross join lateral jsonb_array_elements(c.published->'tracks') t where c.number::text||':'||(t->>'number')=k limit 1),
    (select string_agg(l, chr(10) order by o) from public.au_sync_published s cross join lateral jsonb_array_elements_text(s.lines) with ordinality x(l,o) where s.track_key=k));
$f$;

-- 3 ------------------------------------------------------------------
alter table public.au_lyrics_contributions add column if not exists original text;

create or replace function au_private.catalog_lyrics_27(k text, txt text, actor uuid) returns void
language plpgsql security definer set search_path to '' as $f$
declare v integer := split_part(k,':',1)::integer; n text := split_part(k,':',2);
begin
  perform pg_advisory_xact_lock(712830, v);
  if not exists (select 1 from public.au_catalog c cross join lateral jsonb_array_elements(c.published->'tracks') t where c.number=v and t->>'number'=n) then raise exception 'Morceau introuvable.'; end if;
  insert into public.au_catalog_history(number, document, actor) select number, published, actor from public.au_catalog where number=v;
  update public.au_catalog c set
    published = jsonb_set(c.published,'{tracks}',(select jsonb_agg(case when x->>'number'=n then x||jsonb_build_object('lyrics',txt) else x end order by o) from jsonb_array_elements(c.published->'tracks') with ordinality e(x,o))),
    draft = case when jsonb_typeof(c.draft->'tracks')='array' and jsonb_array_length(c.draft->'tracks')>0 then jsonb_set(c.draft,'{tracks}',(select jsonb_agg(case when x->>'number'=n then x||jsonb_build_object('lyrics',txt) else x end order by o) from jsonb_array_elements(c.draft->'tracks') with ordinality e(x,o))) else c.draft end,
    revision = c.revision+1, updated_at = now()
  where c.number=v;
end $f$;

/* Met les paroles en ligne. Même nombre de phrases qu'avant : la synchronisation suit le nouveau texte, sans perdre ses temps.
    Réponse : aucune (pas synchronisé), suivie (texte mis à jour), ancienne (nombre de phrases différent : à refaire). */
create or replace function au_private.apply_lyrics_27(k text, txt text, actor uuid) returns text
language plpgsql security definer set search_path to '' as $f$
declare p public.au_sync_published; nl jsonb := public.au_lyric_lines(txt); n integer; cv jsonb; d jsonb;
begin
  if jsonb_array_length(nl)=0 then raise exception 'Ajoute au moins une phrase chantée.'; end if;
  perform au_private.catalog_lyrics_27(k, txt, actor);
  delete from au_private.release22_lyrics where track=k;
  perform pg_advisory_xact_lock(hashtextextended(k,2061));
  select * into p from public.au_sync_published where track_key=k for update;
  if not found then return 'aucune'; end if;
  if p.lines=nl then update public.au_sync_published set source_hash=md5(nl::text) where track_key=k; return 'suivie'; end if;
  n := jsonb_array_length(p.lines);
  if p.studio_data is null or n<>jsonb_array_length(nl) then return 'ancienne'; end if;
  if p.sync_mode='highlight' then
    select jsonb_agg(case when p.lines->>i = nl->>i then p.studio_data->'curves'->i else
      (select jsonb_agg(jsonb_build_array(case when (pt->>0)::numeric>=length(p.lines->>i) then length(nl->>i) else (pt->>0)::numeric*length(nl->>i)/length(p.lines->>i) end, pt->1) order by o)
       from jsonb_array_elements(p.studio_data->'curves'->i) with ordinality q(pt,o)) end order by i) into cv from generate_series(0,n-1) i;
  end if;
  d := au_private.studio_validate_19(p.studio_data||jsonb_build_object('lines',nl)||case when cv is null then '{}'::jsonb else jsonb_build_object('curves',cv) end);
  update public.au_sync_published set lines=nl, curves=case when sync_mode='highlight' then cv end, studio_data=d, source_hash=md5(nl::text), revision=revision+1, updated_at=now() where track_key=k;
  return 'suivie';
end $f$;

create or replace function public.au_lyrics_27(p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $f$
#variable_conflict use_column
declare u uuid; k text := p->>'track'; txt text; cur text; s public.au_lyrics_contributions; r jsonb; v bigint; how text;
begin
  perform public.au_maintenance_check_19('lyrics_contributions');
  if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>200000 then raise exception 'Demande invalide.'; end if;
  u := public.au_social_member();
  if p_action in ('current','propose') and (k is null or not exists (select 1 from public.au_catalog c cross join lateral jsonb_array_elements(c.published->'tracks') t where c.number::text||':'||(t->>'number')=k)) then raise exception 'Morceau introuvable.'; end if;
  if p_action='current' then
    return jsonb_build_object('body',coalesce(au_private.lyrics_text_27(k),''),
      'synced',exists(select 1 from public.au_sync_published where track_key=k),
      'pending',(select body from public.au_lyrics_contributions where user_id=u and track_key=k and status='pending'));
  elsif p_action='propose' then
    txt := btrim(coalesce(p->>'body',''), E' \n\r\t');
    if length(txt) not between 1 and 40000 then raise exception 'Ajoute le texte complet, jusqu’à 40 000 caractères.'; end if;
    if jsonb_array_length(public.au_lyric_lines(txt))=0 then raise exception 'Ajoute au moins une phrase chantée.'; end if;
    cur := au_private.lyrics_text_27(k);
    if cur is not null and btrim(cur, E' \n\r\t')=txt then raise exception 'Rien n’a changé par rapport aux paroles actuelles.'; end if;
    if public.au_is_creator() then
      how := au_private.apply_lyrics_27(k, txt, u);
      update public.au_lyrics_contributions set body=txt, original=cur, status='approved', revision=revision+1, reviewed_at=now() where user_id=u and track_key=k and status='pending';
      if not found then insert into public.au_lyrics_contributions(user_id,track_key,body,original,status,reviewed_at) values(u,k,txt,cur,'approved',now()); end if;
      return jsonb_build_object('direct',true,'sync',how);
    end if;
    perform public.au_social_rate(u,'lyrics-submit',20,86400);
    -- Une proposition encore en attente est remplacée par la nouvelle version.
    update public.au_lyrics_contributions set body=txt, original=cur, revision=revision+1, created_at=now() where user_id=u and track_key=k and status='pending' returning id into v;
    if v is null then insert into public.au_lyrics_contributions(user_id,track_key,body,original) values(u,k,txt,cur) returning id into v; end if;
    return jsonb_build_object('direct',false,'id',v);
  end if;
  if not public.au_can_review() then raise exception 'Accès réservé à la modération.'; end if;
  if p_action='queue' then
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'track_key',track_key,'body',body,'revision',revision,'created_at',created_at,'current',coalesce(au_private.lyrics_text_27(track_key),''),'author',public.au_profile_public(user_id)) order by id),'[]') into r
      from (select * from public.au_lyrics_contributions where status='pending' order by id limit 100) q;
    return r;
  elsif p_action='decide' then
    select * into s from public.au_lyrics_contributions where id=(p->>'id')::bigint for update;
    if not found or s.status<>'pending' or s.revision is distinct from (p->>'revision')::integer then raise exception 'Cette proposition a déjà changé. Actualise la liste.'; end if;
    if p->>'status'='approved' then
      txt := btrim(coalesce(p->>'body',s.body), E' \n\r\t');
      if length(txt) not between 1 and 40000 then raise exception 'Texte vide ou trop long.'; end if;
      how := au_private.apply_lyrics_27(s.track_key, txt, u);
    elsif p->>'status' is distinct from 'rejected' then raise exception 'Décision invalide.'; end if;
    update public.au_lyrics_contributions set status=p->>'status', body=coalesce(txt,s.body), note=left(coalesce(p->>'note',''),1000), revision=revision+1, reviewed_at=now() where id=s.id;
    return jsonb_build_object('ok',true,'track',s.track_key,'sync',how);
  end if;
  raise exception 'Action inconnue.';
end $f$;

-- 4 ------------------------------------------------------------------
create table if not exists public.au_sync_archive_27 (
  id bigint generated always as identity primary key,
  track_key text not null, title text not null default '', sync_mode text, line_count integer not null default 0,
  row_data jsonb not null, deleted_by uuid, deleted_at timestamptz not null default now(), restored_at timestamptz);
alter table public.au_sync_archive_27 enable row level security;
revoke all on public.au_sync_archive_27 from anon, authenticated;

create or replace function au_private.archive_sync_27(k text, u uuid) returns bigint
language plpgsql security definer set search_path to '' as $f$
declare row_ public.au_sync_published; v bigint;
begin
  select * into row_ from public.au_sync_published where track_key=k for update;
  if not found then return null; end if;
  -- Le texte ne doit pas disparaître avec la synchronisation.
  if not exists (select 1 from public.au_catalog c cross join lateral jsonb_array_elements(c.published->'tracks') t where c.number::text||':'||(t->>'number')=k and btrim(coalesce(t->>'lyrics',''))<>'') then
    perform au_private.catalog_lyrics_27(k, au_private.lyrics_text_27(k), u);
  end if;
  insert into public.au_sync_archive_27(track_key,title,sync_mode,line_count,row_data,deleted_by)
    values(k, coalesce(public.au_sync_source(k)->>'title',''), row_.sync_mode, jsonb_array_length(row_.lines), to_jsonb(row_), u) returning id into v;
  delete from public.au_sync_published where track_key=k;
  return v;
end $f$;

create or replace function public.au_sync_archive_27(p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $f$
declare u uuid := public.au_social_member(); a public.au_sync_archive_27; v bigint; r jsonb; k text := p->>'track';
begin
  if not public.au_is_creator() then raise exception 'Réservé au créateur.'; end if;
  if p_action='published' then
    select coalesce(jsonb_agg(jsonb_build_object('track',track_key,'mode',sync_mode,'lines',jsonb_array_length(lines),'updated_at',updated_at) order by updated_at desc),'[]') into r from public.au_sync_published; return r;
  elsif p_action='delete' then
    perform pg_advisory_xact_lock(hashtextextended(k,2061));
    v := au_private.archive_sync_27(k,u);
    if v is null then raise exception 'Ce morceau n’a pas de synchronisation publiée.'; end if;
    return jsonb_build_object('id',v);
  elsif p_action='list' then
    select coalesce(jsonb_agg(to_jsonb(q)-'deleted_by' order by q.deleted_at desc),'[]') into r from (select id,track_key,title,sync_mode,line_count,deleted_at,restored_at,row_data->'studio_data' as data from public.au_sync_archive_27 order by deleted_at desc limit 200) q; return r;
  elsif p_action='restore' then
    select * into a from public.au_sync_archive_27 where id=(p->>'id')::bigint for update;
    if not found then raise exception 'Archive introuvable.'; end if;
    perform pg_advisory_xact_lock(hashtextextended(a.track_key,2061));
    perform au_private.archive_sync_27(a.track_key,u); -- celle qui est en ligne part à son tour dans l'archive
    insert into public.au_sync_published select (jsonb_populate_record(null::public.au_sync_published, a.row_data||jsonb_build_object('updated_at',now(),
      'submission_id',(select id from public.au_sync_submissions where id=(a.row_data->>'submission_id')::bigint)))).*;
    update public.au_sync_archive_27 set restored_at=now() where id=a.id;
    return jsonb_build_object('ok',true,'track',a.track_key);
  end if;
  raise exception 'Action inconnue.';
end $f$;

-- 5 ------------------------------------------------------------------
create table if not exists public.au_couplets_27 (
  id bigint generated always as identity primary key,
  track_key text not null, user_id uuid not null references auth.users(id) on delete cascade,
  lines jsonb not null, artists jsonb not null, line_tracks jsonb not null,
  status text not null default 'pending' check (status in ('pending','published','replaced','rejected')),
  note text not null default '', created_at timestamptz not null default now(), decided_at timestamptz);
create unique index if not exists au_couplets_27_published on public.au_couplets_27(track_key) where status='published';
create unique index if not exists au_couplets_27_pending on public.au_couplets_27(user_id,track_key) where status='pending';
alter table public.au_couplets_27 enable row level security;
revoke all on public.au_couplets_27 from anon, authenticated;

create or replace function public.au_couplets_27(p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $f$
declare u uuid; k text := p->>'track'; src jsonb; a jsonb := p->'artists'; lt jsonb := p->'line_tracks'; c public.au_couplets_27; r jsonb; v bigint; direct boolean;
begin
  if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>200000 then raise exception 'Demande invalide.'; end if;
  if p_action='get' then
    perform public.au_maintenance_check_19('paroles');
    select jsonb_build_object('lines',lines,'artists',artists,'line_tracks',line_tracks) into r from public.au_couplets_27 where track_key=k and status='published';
    return r;
  end if;
  perform public.au_maintenance_check_19('lyrics_contributions');
  u := public.au_social_member();
  if p_action='propose' then
    src := public.au_sync_source(k);
    if src->'lines' is distinct from p->'lines' or jsonb_array_length(src->'lines')=0 then raise exception 'Les paroles ont changé. Recharge le morceau.'; end if;
    if jsonb_typeof(a) is distinct from 'array' or jsonb_array_length(a) not between 1 and 16 or jsonb_typeof(lt) is distinct from 'array' or jsonb_array_length(lt)<>jsonb_array_length(src->'lines') then raise exception 'Attribution incomplète.'; end if;
    if exists (select 1 from jsonb_array_elements(a) q where length(coalesce(q->>'id','')) not between 1 and 100 or length(btrim(coalesce(q->>'name',''))) not between 1 and 100 or coalesce(q->>'color','') !~ '^(#[0-9a-fA-F]{6})?$')
       or (select count(distinct q->>'id') from jsonb_array_elements(a) q)<>jsonb_array_length(a)
       or exists (select 1 from jsonb_array_elements_text(lt) q where not exists (select 1 from jsonb_array_elements(a) z where z->>'id'=q)) then raise exception 'Artiste invalide.'; end if;
    select jsonb_agg(jsonb_build_object('id',q->>'id','name',btrim(q->>'name'),'color',coalesce(q->>'color','')) order by o) into a from jsonb_array_elements(a) with ordinality z(q,o);
    direct := public.au_is_creator();
    if not direct then perform public.au_social_rate(u,'couplets-27',20,86400); end if;
    delete from public.au_couplets_27 where user_id=u and track_key=k and status='pending';
    if direct then update public.au_couplets_27 set status='replaced' where track_key=k and status='published'; end if;
    insert into public.au_couplets_27(track_key,user_id,lines,artists,line_tracks,status,decided_at) values(k,u,src->'lines',a,lt,case when direct then 'published' else 'pending' end,case when direct then now() end) returning id into v;
    return jsonb_build_object('id',v,'direct',direct);
  end if;
  if not public.au_can_review() then raise exception 'Accès réservé à la modération.'; end if;
  if p_action='queue' then
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'track_key',track_key,'lines',lines,'artists',artists,'line_tracks',line_tracks,'created_at',created_at,'author',public.au_profile_public(user_id)) order by id),'[]') into r from public.au_couplets_27 where status='pending';
    return r;
  elsif p_action='decide' then
    select * into c from public.au_couplets_27 where id=(p->>'id')::bigint for update;
    if not found or c.status<>'pending' then raise exception 'Cette proposition a déjà été traitée.'; end if;
    if p->>'status'='approved' then
      if public.au_sync_source(c.track_key)->'lines' is distinct from c.lines then raise exception 'Les paroles ont changé depuis cette proposition.'; end if;
      update public.au_couplets_27 set status='replaced' where track_key=c.track_key and status='published';
      update public.au_couplets_27 set status='published', note=left(coalesce(p->>'note',''),1000), decided_at=now() where id=c.id;
    elsif p->>'status'='rejected' then update public.au_couplets_27 set status='rejected', note=left(coalesce(p->>'note',''),1000), decided_at=now() where id=c.id;
    else raise exception 'Décision invalide.'; end if;
    return jsonb_build_object('ok',true,'track',c.track_key);
  end if;
  raise exception 'Action inconnue.';
end $f$;

-- 6 ------------------------------------------------------------------
create or replace function public.au_counts_27() returns jsonb
language plpgsql security definer set search_path to '' as $f$
declare r jsonb;
begin
  perform public.au_social_member();
  if not public.au_is_creator() then raise exception 'Réservé au créateur.'; end if;
  select jsonb_agg(jsonb_build_object('track',k,'volume',v,'lyrics',public.au_sync_source(k)->'lines'<>'[]'::jsonb or mode is not null,'mode',mode) order by v,n) into r from (
    select c.number v, (t->>'number')::integer n, c.number::text||':'||(t->>'number') k, (select sync_mode from public.au_sync_published s where s.track_key=c.number::text||':'||(t->>'number')) mode
    from public.au_catalog c cross join lateral jsonb_array_elements(c.published->'tracks') t) q;
  return coalesce(r,'[]');
end $f$;

-- Droits : seules les fonctions appelées par le site sont ouvertes.
revoke all on function au_private.lyrics_text_27(text), au_private.catalog_lyrics_27(text,text,uuid), au_private.apply_lyrics_27(text,text,uuid), au_private.archive_sync_27(text,uuid) from public, anon, authenticated;
revoke all on function public.au_lyrics_27(text,jsonb), public.au_sync_archive_27(text,jsonb), public.au_couplets_27(text,jsonb), public.au_counts_27() from public, anon;
grant execute on function public.au_lyrics_27(text,jsonb), public.au_sync_archive_27(text,jsonb), public.au_couplets_27(text,jsonb), public.au_counts_27() to authenticated;
grant execute on function public.au_couplets_27(text,jsonb) to anon;
notify pgrst, 'reload schema';
