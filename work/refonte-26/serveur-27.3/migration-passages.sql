-- Avant l'usine 27.3 : passages incompréhensibles « ⸬ » — installé le 1er janvier 2027 avec l'accord d'Iloan (patch_27_3_gap_passages).
-- Le signe vit directement dans le texte des paroles. Une personne qui comprend le passage propose le vrai texte ;
-- le créateur ou la modération tranche ; le texte prend alors la place du signe, sans perdre la synchronisation.
-- Rien n'est cherché ni marqué automatiquement. Aucune table ni fonction existante n'est modifiée.

create table if not exists public.au_gap_answers_34 (
  id bigint generated always as identity primary key,
  track_key text not null check (length(track_key) between 3 and 20),
  line text not null check (length(line) between 1 and 2000),
  nth integer not null check (nth between 0 and 50),
  body text not null check (length(body) between 1 and 120),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(), decided_at timestamptz);
create unique index if not exists au_gap_answers_34_one on public.au_gap_answers_34 (user_id, track_key, md5(line), nth) where status = 'pending';
create index if not exists au_gap_answers_34_todo on public.au_gap_answers_34 (track_key) where status = 'pending';
alter table public.au_gap_answers_34 enable row level security;
revoke all on public.au_gap_answers_34 from public, anon, authenticated;

/* Phrase où le n-ième « ⸬ » (à partir de 0) est remplacé ; vide (null) s'il n'existe pas. */
create or replace function au_private.gap_put_34(line text, nth integer, body text) returns text
language sql immutable set search_path to '' as $f$
  select case when nth >= 0 and cardinality(a) >= nth + 2 then array_to_string(a[1:nth+1], '⸬') || body || array_to_string(a[nth+2:], '⸬') end
  from (select string_to_array(line, '⸬') a) q;
$f$;

/* Repères [lettre, seconde] d'une phrase dont un passage change : avant le passage rien ne bouge, après il est seulement décalé. */
create or replace function au_private.gap_curve_34(curve jsonb, was text, now_ text) returns jsonb
language plpgsql immutable set search_path to '' as $f$
declare lo integer := length(was); ln integer := length(now_); a integer := 0; z integer := 0; r jsonb := '[]'; n integer; i integer; x numeric; y numeric; t numeric; px numeric := -1;
begin
  if jsonb_typeof(curve) is distinct from 'array' or jsonb_array_length(curve) < 2 or was = now_ then return curve; end if;
  while a < least(lo, ln) and substr(was, a+1, 1) = substr(now_, a+1, 1) loop a := a + 1; end loop;
  while z < least(lo, ln) - a and substr(was, lo-z, 1) = substr(now_, ln-z, 1) loop z := z + 1; end loop;
  n := jsonb_array_length(curve);
  for i in 0..n-2 loop
    x := (curve->i->>0)::numeric; t := (curve->i->>1)::numeric;
    y := case when x <= a then x when x >= lo - z then x + (ln - lo) else a + (x - a) * (ln - z - a) / (lo - z - a) end;
    if y > px and y < ln then r := r || jsonb_build_array(jsonb_build_array(round(y, 3), t)); px := y; end if;
  end loop;
  return r || jsonb_build_array(jsonb_build_array(ln, curve->(n-1)->1));
end $f$;

/* Change des phrases précises partout où le morceau les garde (catalogue, synchronisation, qui chante quoi).
   edits = [{line, text, occ}] ; occ = numéro de la phrase parmi celles qui sont identiques (à partir de 0), absent = toutes.
   Le nombre de phrases ne change jamais : aucun temps de synchronisation n'est perdu. */
create or replace function au_private.line_edits_34(k text, edits jsonb, actor uuid) returns integer
language plpgsql security definer set search_path to '' as $f$
declare txt text; neuf text; p public.au_sync_published; cp record; nl jsonb; cv jsonb; d jsonb; same boolean; avant text; done integer := 0;
begin
  if jsonb_typeof(edits) is distinct from 'array' or jsonb_array_length(edits) not between 1 and 200 then raise exception 'Demande invalide.'; end if;
  if exists (select 1 from jsonb_array_elements(edits) e where length(btrim(coalesce(e->>'text',''))) not between 1 and 2000 or coalesce(e->>'line','') = '' or e->>'text' ~ E'[\r\n]'
    or public.au_lyric_heading(e->>'text') or btrim(e->>'text') ~ '^\[.*\]$') then raise exception 'Ce texte ne peut pas remplacer la phrase.'; end if;
  perform pg_advisory_xact_lock(712830, split_part(k, ':', 1)::integer);
  perform pg_advisory_xact_lock(hashtextextended(k, 2061));
  avant := public.au_sync_source(k)->>'hash';

  -- Texte du catalogue (ou sa correction acceptée)
  select coalesce((select body from au_private.release22_lyrics where track = k and btrim(body) <> ''),
    (select t->>'lyrics' from public.au_catalog c cross join lateral jsonb_array_elements(c.published->'tracks') t where c.number::text || ':' || (t->>'number') = k limit 1)) into txt;
  if btrim(coalesce(txt, '')) <> '' then
    select string_agg(coalesce((select e->>'text' from jsonb_array_elements(edits) e where e->>'line' = btrim(l.s) and (e->>'occ' is null or (e->>'occ')::integer = l.n) limit 1), l.s), chr(10) order by l.o) into neuf
      from (select s, o, row_number() over (partition by btrim(s) order by o) - 1 n from regexp_split_to_table(txt, E'\r?\n') with ordinality q(s, o)) l;
    if neuf is distinct from replace(txt, E'\r\n', chr(10)) then
      perform au_private.catalog_lyrics_27(k, neuf, actor);
      delete from au_private.release22_lyrics where track = k;
      done := done + 1;
    else neuf := txt; end if;
  end if;

  -- Synchronisation en ligne
  select * into p from public.au_sync_published where track_key = k for update;
  if found then
    select jsonb_agg(coalesce((select e->>'text' from jsonb_array_elements(edits) e where e->>'line' = btrim(l.s) and (e->>'occ' is null or (e->>'occ')::integer = l.n) limit 1), l.s) order by l.o) into nl
      from (select s, o, row_number() over (partition by btrim(s) order by o) - 1 n from jsonb_array_elements_text(p.lines) with ordinality q(s, o)) l;
    same := p.source_hash = avant; -- la synchronisation suivait le texte : elle doit continuer, sinon elle n'est plus affichée
    if nl is distinct from p.lines then
      cv := p.curves;
      if jsonb_typeof(p.curves) = 'array' then
        select jsonb_agg(au_private.gap_curve_34(q.c, p.lines->>(q.o::integer-1), nl->>(q.o::integer-1)) order by q.o) into cv from jsonb_array_elements(p.curves) with ordinality q(c, o);
      end if;
      if p.studio_data is not null then
        d := au_private.studio_validate_19(p.studio_data || jsonb_build_object('lines', nl) || case when p.sync_mode = 'highlight' then jsonb_build_object('curves', cv) else '{}'::jsonb end);
      end if;
      update public.au_sync_published set lines = nl, curves = cv, studio_data = d, revision = revision + 1, updated_at = now() where track_key = k;
      done := done + 1;
    end if;
    if same then update public.au_sync_published set source_hash = public.au_sync_source(k)->>'hash' where track_key = k; end if;
  end if;

  -- Qui chante quoi : l'attribution suit le texte
  for cp in select id, lines from public.au_couplets_27 where track_key = k and status in ('published','pending') for update loop
    select jsonb_agg(coalesce((select e->>'text' from jsonb_array_elements(edits) e where e->>'line' = btrim(l.s) and (e->>'occ' is null or (e->>'occ')::integer = l.n) limit 1), l.s) order by l.o) into nl
      from (select s, o, row_number() over (partition by btrim(s) order by o) - 1 n from jsonb_array_elements_text(cp.lines) with ordinality q(s, o)) l;
    if nl is distinct from cp.lines then update public.au_couplets_27 set lines = nl where id = cp.id; end if;
  end loop;
  return done;
end $f$;

/* Phrases d'un morceau qui portent encore un « ⸬ », telles que le lecteur les affiche. */
create or replace function au_private.gap_lines_34() returns table(track_key text, line text, ord bigint)
language sql stable security definer set search_path to '' as $f$
  with t as (select c.number::text || ':' || (x->>'number') k, x->>'lyrics' body from public.au_catalog c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.published->'tracks') = 'array' then c.published->'tracks' else '[]'::jsonb end) x)
  select s.track_key, btrim(q.l), min(q.o) from t join public.au_sync_published s on s.track_key = t.k cross join lateral jsonb_array_elements_text(s.lines) with ordinality q(l, o) where q.l like '%⸬%' group by 1, 2
  union all
  select t.k, btrim(q.l), min(q.o) from t left join au_private.release22_lyrics r on r.track = t.k
    cross join lateral regexp_split_to_table(coalesce(nullif(btrim(r.body), ''), t.body, ''), E'\r?\n') with ordinality q(l, o)
    where q.l like '%⸬%' and not exists (select 1 from public.au_sync_published s where s.track_key = t.k) group by 1, 2;
$f$;

create or replace function public.au_gaps_34(p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $f$
declare u uuid; k text := coalesce(p->>'track', ''); v_line text := btrim(coalesce(p->>'line', '')); n integer := case when coalesce(p->>'nth', '') ~ '^\d{1,2}$' then (p->>'nth')::integer end;
  v_body text := btrim(regexp_replace(coalesce(p->>'body', ''), '\s+', ' ', 'g')); neuf text; v bigint; r jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 200000 then raise exception 'Demande invalide.'; end if;
  perform public.au_maintenance_check_19(case when p_action = 'list' then 'paroles' else 'lyrics_contributions' end);

  -- Tout le monde : où sont les passages à trouver (jamais les réponses proposées).
  if p_action = 'list' then
    return coalesce((select jsonb_agg(jsonb_build_object('track', track_key, 'line', line) order by split_part(track_key, ':', 1)::integer, split_part(track_key, ':', 2)::integer, ord) from au_private.gap_lines_34()), '[]'::jsonb);
  end if;

  u := public.au_social_member();
  if p_action = 'mine' then
    return coalesce((select jsonb_agg(jsonb_build_object('track', track_key, 'line', line, 'nth', nth, 'body', body)) from public.au_gap_answers_34 where user_id = u and status = 'pending'), '[]'::jsonb);
  end if;

  if p_action in ('propose', 'decide') then
    if n is null or not exists (select 1 from au_private.gap_lines_34() g where g.track_key = k and g.line = v_line) or au_private.gap_put_34(v_line, n, '') is null then
      raise exception 'Ce passage a déjà été trouvé, ou les paroles ont changé. Actualise la page.'; end if;
    if p_action = 'propose' or p->>'status' = 'approved' then
      if length(v_body) not between 1 and 120 then raise exception 'Écris le passage (120 signes au plus).'; end if;
      if v_body ~ '[][⸬]' or v_body !~ '[[:alnum:]]' then raise exception 'Écris les mots que tu entends, sans signe spécial.'; end if;
    end if;
  end if;

  if p_action = 'propose' and not public.au_is_creator() then
    perform public.au_social_rate(u, 'gap-answer', 60, 86400);
    update public.au_gap_answers_34 set body = v_body, created_at = now() where user_id = u and track_key = k and line = v_line and nth = n and status = 'pending' returning id into v;
    if v is null then insert into public.au_gap_answers_34(track_key, line, nth, body, user_id) values (k, v_line, n, v_body, u) returning id into v; end if;
    return jsonb_build_object('id', v, 'direct', false);
  end if;

  if p_action <> 'propose' and not public.au_can_review() then raise exception 'Accès réservé à la modération.'; end if;

  if p_action = 'queue' then
    -- Les réponses identiques (sans compter majuscules et ponctuation) sont regroupées.
    with a as (select x.*, regexp_replace(lower(x.body), '[^[:alnum:]]+', '', 'g') norm from public.au_gap_answers_34 x join au_private.gap_lines_34() g on g.track_key = x.track_key and g.line = x.line where x.status = 'pending'),
      b as (select track_key, line, nth, norm, count(*) votes, min(id) first, (array_agg(body order by id))[1] body, (array_agg(user_id order by id))[1] who from a group by 1, 2, 3, 4)
    select coalesce(jsonb_agg(z order by (z->>'first')::bigint), '[]'::jsonb) into r from (
      select jsonb_build_object('track', track_key, 'line', line, 'nth', nth, 'first', min(first), 'answers', jsonb_agg(jsonb_build_object('body', body, 'votes', votes, 'author', public.au_profile_public(who)) order by votes desc, first)) z from b group by track_key, line, nth) q;
    return r;

  elsif p_action = 'propose' or (p_action = 'decide' and p->>'status' = 'approved') then
    neuf := au_private.gap_put_34(v_line, n, v_body);
    if au_private.line_edits_34(k, jsonb_build_array(jsonb_build_object('line', v_line, 'text', neuf)), u) = 0 then raise exception 'Les paroles ont changé. Actualise la page.'; end if;
    update public.au_gap_answers_34 set status = case when regexp_replace(lower(body), '[^[:alnum:]]+', '', 'g') = regexp_replace(lower(v_body), '[^[:alnum:]]+', '', 'g') then 'approved' else 'rejected' end, decided_at = now()
      where track_key = k and line = v_line and nth = n and status = 'pending';
    -- Les réponses données pour un autre passage de la même phrase restent valables.
    update public.au_gap_answers_34 set line = neuf, nth = nth - case when nth > n then 1 else 0 end where track_key = k and line = v_line and status = 'pending';
    return jsonb_build_object('ok', true, 'direct', true);

  elsif p_action = 'decide' and p->>'status' = 'rejected' then
    update public.au_gap_answers_34 set status = 'rejected', decided_at = now() where track_key = k and line = v_line and nth = n and status = 'pending'
      and regexp_replace(lower(body), '[^[:alnum:]]+', '', 'g') = regexp_replace(lower(v_body), '[^[:alnum:]]+', '', 'g');
    return jsonb_build_object('ok', true);

  elsif p_action = 'mark' then
    -- Passages touchés à la main dans des paroles déjà en ligne : seul « ⸬ » peut prendre la place de mots, rien d'autre ne change.
    if jsonb_typeof(p->'edits') is distinct from 'array' or exists (select 1 from jsonb_array_elements(p->'edits') e where coalesce(e->>'text', '') not like '%⸬%' or coalesce(e->>'occ', '') !~ '^\d{1,3}$'
      or not coalesce(e->>'line', '') like replace(replace(replace(replace(e->>'text', '\', '\\'), '%', '\%'), '_', '\_'), '⸬', '_%')) then raise exception 'Demande invalide.'; end if;
    if au_private.line_edits_34(k, p->'edits', u) = 0 then raise exception 'Les paroles ont changé. Actualise la page.'; end if;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'Action inconnue.';
end $f$;

revoke all on function au_private.gap_put_34(text, integer, text), au_private.gap_curve_34(jsonb, text, text), au_private.line_edits_34(text, jsonb, uuid), au_private.gap_lines_34() from public, anon, authenticated;
revoke all on function public.au_gaps_34(text, jsonb) from public;
grant execute on function public.au_gaps_34(text, jsonb) to anon, authenticated;
