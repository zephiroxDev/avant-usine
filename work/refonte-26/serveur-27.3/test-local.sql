-- Essai sur une base locale jetable : psql -f test-local.sql (depuis ce dossier). Jamais sur le vrai serveur.
\set ON_ERROR_STOP on
create role anon; create role authenticated; create schema auth; create schema au_private; create table auth.users(id uuid primary key);
insert into auth.users select ('00000000-0000-0000-0000-00000000000'||i)::uuid from generate_series(1,4) i;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('t.u',true),'')::uuid$$;
create function au_is_creator() returns boolean language sql as $$select coalesce(auth.uid()='00000000-0000-0000-0000-000000000001',false)$$;
create function au_can_review() returns boolean language sql as $$select public.au_is_creator()$$;
create function au_social_member() returns uuid language plpgsql as $$begin if auth.uid() is null then raise exception 'Connecte-toi';end if;return auth.uid();end$$;
create function au_social_rate(uuid,text,integer,integer) returns void language sql as $$select$$;
create function au_maintenance_check_19(text) returns void language sql as $$select$$;
create function au_profile_public(uuid) returns jsonb language sql as $$select jsonb_build_object('nickname','M')$$;
create function au_lyric_heading(s text) returns boolean language sql as $$select btrim(s) ~* '^[\[(]?(refrain|couplet|intro)[\])]?$'$$;
create function au_lyric_lines(t text) returns jsonb language sql as $$select coalesce(jsonb_agg(btrim(l) order by o),'[]') from regexp_split_to_table(coalesce(t,''),E'\r?\n') with ordinality q(l,o) where btrim(l)<>'' and not public.au_lyric_heading(l)$$;
create table au_catalog(number integer primary key,published jsonb,draft jsonb,revision int default 1);
create table au_private.release22_lyrics(track text primary key,body text);
create function au_sync_source(k text) returns jsonb language sql stable as $$select jsonb_build_object('hash',md5(public.au_lyric_lines(t->>'lyrics')::text)) from public.au_catalog c cross join lateral jsonb_array_elements(c.published->'tracks') t where c.number||':'||(t->>'number')=k$$;
create table au_sync_published(track_key text primary key,source_hash text,lines jsonb,times jsonb,curves jsonb,sync_mode text,studio_data jsonb,revision int default 1,updated_at timestamptz);
create table au_couplets_27(id bigint generated always as identity,track_key text,lines jsonb,status text);
create function au_private.catalog_lyrics_27(k text,txt text,actor uuid) returns void language sql as $$update public.au_catalog set published=jsonb_set(published,'{tracks}',(select jsonb_agg(case when x->>'number'=split_part(k,':',2) then x||jsonb_build_object('lyrics',txt) else x end order by o) from jsonb_array_elements(published->'tracks') with ordinality e(x,o))) where number=split_part(k,':',1)::int$$;
-- mêmes règles que le vrai serveur : repères strictement croissants, du premier au dernier signe
create function au_private.studio_validate_19(d jsonb) returns jsonb language plpgsql as $$declare i int;c jsonb;j int;begin
 if d->>'sync_mode'='highlight' then for i in 0..jsonb_array_length(d->'lines')-1 loop c:=d->'curves'->i;
  if (c->0->>0)::numeric<>0 or (c->-1->>0)::numeric<>length(d->'lines'->>i) then raise exception 'bords phrase %: % / %',i,c,d->'lines'->>i;end if;
  for j in 1..jsonb_array_length(c)-1 loop if (c->j->>0)::numeric<=(c->(j-1)->>0)::numeric or (c->j->>1)::numeric<=(c->(j-1)->>1)::numeric then raise exception 'ordre %',c;end if;end loop;end loop;end if;return d;end$$;
insert into au_catalog values(1,jsonb_build_object('tracks',jsonb_build_array(
 jsonb_build_object('number',1,'lyrics',E'[Refrain]\nA XXX fin\nB tranquille\n\nA XXX fin'),
 jsonb_build_object('number',2,'lyrics',E'Une ⸬ et ⸬ là\nAutre'))),null);
insert into au_sync_published select '1:1',md5(l::text),l,'[1,5,9]',c,'highlight',jsonb_build_object('lines',l,'times','[1,5,9]'::jsonb,'curves',c,'sync_mode','highlight')
 from (select au_lyric_lines(E'A XXX fin\nB tranquille\nA XXX fin') l,'[[[0,1],[2,2],[3,2.3],[5,3],[6,3.5],[9,4]],[[0,5],[12,8]],[[0,9],[2,10],[5,11],[6,11.5],[9,12]]]'::jsonb c) q;
insert into au_couplets_27(track_key,lines,status) values('1:1',au_lyric_lines(E'A XXX fin\nB tranquille\nA XXX fin'),'published');
\i migration-passages.sql
\i migration-passages.sql
create function chk(ok boolean, what text) returns void language plpgsql as $$begin if ok is not true then raise exception 'ECHEC : %',what;end if;raise notice 'ok  %',what;end$$;
create function refuse(q text, motif text) returns void language plpgsql as $$begin begin execute q;exception when others then perform public.chk(sqlerrm ~ motif,'refus : '||sqlerrm);return;end;raise exception 'ECHEC : aurait dû refuser %',q;end$$;
grant usage on schema auth,au_private to anon; grant execute on all functions in schema auth to anon;
set role anon;
select chk(jsonb_array_length(au_gaps_34('list'))=1,'visiteur : voit le passage à trouver, et un « XXX » n''est jamais marqué tout seul');
select refuse($$select * from au_gap_answers_34$$,'permission denied');
select refuse($$select au_private.line_edits_34('1:1','[]',null)$$,'permission denied');
select refuse($$select au_gaps_34('propose','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"x"}')$$,'Connecte');
reset role; set t.u='00000000-0000-0000-0000-000000000002';
select refuse($$select au_gaps_34('queue')$$,'modération');
select refuse($$select au_gaps_34('mark','{"track":"1:1","edits":[{"line":"A XXX fin","text":"A ⸬ fin","occ":0}]}')$$,'modération');
select refuse($$select au_gaps_34('decide','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"x","status":"approved"}')$$,'modération');
select refuse($$select au_gaps_34('propose','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":2,"body":"x"}')$$,'déjà été trouvé');
select refuse($$select au_gaps_34('propose','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"[x]"}')$$,'signe spécial');
select refuse($$select au_gaps_34('propose','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"???"}')$$,'signe spécial');
select au_gaps_34('propose','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"faux"}');
select au_gaps_34('propose','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"Belle vie"}');
select au_gaps_34('propose','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":1,"body":"toi"}');
select chk(jsonb_array_length(au_gaps_34('mine'))=2,'une seule réponse par passage, modifiable');
set t.u='00000000-0000-0000-0000-000000000003'; select au_gaps_34('propose','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"belle  vie !"}');
set t.u='00000000-0000-0000-0000-000000000004'; select au_gaps_34('propose','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"autre"}');
set t.u='00000000-0000-0000-0000-000000000001';
select chk(jsonb_array_length(au_gaps_34('queue'))=2 and au_gaps_34('queue')->0->'answers'->0->>'votes'='2','réponses identiques regroupées');
select au_gaps_34('decide','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"autre","status":"rejected"}');
select chk(jsonb_array_length(au_gaps_34('queue')->0->'answers')=1,'une réponse refusée quitte la liste');
select au_gaps_34('decide','{"track":"1:2","line":"Une ⸬ et ⸬ là","nth":0,"body":"Belle vie","status":"approved"}');
select chk(published->'tracks'->1->>'lyrics'=E'Une Belle vie et ⸬ là\nAutre','texte remplacé, l''autre passage reste') from au_catalog;
select chk(au_gaps_34('queue')->0->>'line'='Une Belle vie et ⸬ là' and au_gaps_34('queue')->0->>'nth'='0','la réponse de l''autre passage suit');
select refuse($$select au_gaps_34('mark','{"track":"1:1","edits":[{"line":"A XXX fin","text":"Z ⸬ fin","occ":0}]}')$$,'invalide');
select refuse($$select au_gaps_34('mark','{"track":"1:1","edits":[{"line":"A XXX fin","text":"A autre fin","occ":0}]}')$$,'invalide');
select au_gaps_34('mark','{"track":"1:1","edits":[{"line":"A XXX fin","text":"A ⸬ fin","occ":1}]}');
select chk(published->'tracks'->0->>'lyrics'=E'[Refrain]\nA XXX fin\nB tranquille\n\nA ⸬ fin','seule la phrase touchée est marquée') from au_catalog;
select chk(lines->>0='A XXX fin' and lines->>2='A ⸬ fin' and studio_data->'lines'=lines and studio_data->'curves'=curves and source_hash=md5(au_lyric_lines((select published->'tracks'->0->>'lyrics' from au_catalog))::text),'synchronisation suivie') from au_sync_published;
select chk(curves->2='[[0,9],[2,10],[3,11],[4,11.5],[7,12]]','temps exacts après marquage : '||(curves->2)::text) from au_sync_published;
select chk((select lines->>2 from au_couplets_27)='A ⸬ fin','qui chante quoi suivi');
select chk((au_gaps_34('propose','{"track":"1:1","line":"A ⸬ fin","nth":0,"body":"longue phrase"}')->>'direct')='true','créateur : direct');
select chk(curves->2->1='[2,10]' and curves->2->2='[15,11]' and curves->2->-1='[19,12]','les mots autour gardent leurs temps : '||(curves->2)::text) from au_sync_published;
select chk(times='[1,5,9]' and curves->1='[[0,5],[12,8]]','le reste intact') from au_sync_published;
select refuse($$select au_gaps_34('propose','{"track":"1:1","line":"A ⸬ fin","nth":0,"body":"x"}')$$,'déjà été trouvé');
-- deux textes différents sur le serveur (cas de 3:1) : la synchronisation reste liée au texte
insert into au_private.release22_lyrics values('1:1',E'A XXX fin\nB autre mot\nA longue phrase fin');
select au_gaps_34('mark','{"track":"1:1","edits":[{"line":"A XXX fin","text":"A ⸬ fin","occ":0}]}');
select chk(source_hash=au_sync_source('1:1')->>'hash' and lines->>0='A ⸬ fin','deux textes : synchronisation toujours affichée') from au_sync_published;
