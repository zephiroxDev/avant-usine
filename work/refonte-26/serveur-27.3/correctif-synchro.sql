-- Correctif de patch_27_3_gap_passages : marquer un passage ne doit jamais masquer une ancienne synchronisation (cas de 3:1, qui a deux textes).
-- Seules 4 lignes changent (« avant » et « same »). Installé avec l'accord d'Iloan (patch_27_3_gap_passages_keep_sync).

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
