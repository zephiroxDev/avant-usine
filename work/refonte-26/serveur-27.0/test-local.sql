-- Copie réduite du serveur (fonctions réelles quand elles comptent, bouchons sinon).
\set ON_ERROR_STOP on
do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon; create role authenticated; end if; end$$;
create schema auth; create schema au_private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('t.u',true),'')::uuid$$;
create table public.au_account_roles(user_id uuid, role text);
insert into auth.users values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into au_account_roles values('00000000-0000-0000-0000-000000000001','creator');
create function au_is_creator() returns boolean language sql as $$select exists(select 1 from public.au_account_roles where user_id=auth.uid())$$;
create function au_can_review() returns boolean language sql as $$select public.au_is_creator()$$;
create function au_social_member() returns uuid language plpgsql as $$begin if auth.uid() is null then raise exception 'Connecte-toi';end if;return auth.uid();end$$;
create function au_maintenance_check_19(text) returns boolean language sql as $$select true$$;
create function au_social_rate(uuid,text,integer,integer) returns void language sql as $$select$$;
create function au_profile_public(uuid) returns jsonb language sql as $$select jsonb_build_object('nickname','M')$$;
create function au_social_pre_v12(a text,p jsonb) returns jsonb language plpgsql as $$begin if p->>'avatar' !~ '^data:image/webp;base64,[A-Za-z0-9+/]+=*$' then raise exception 'Image invalide';end if;return 'true';end$$;
create table au_catalog(number integer primary key,draft jsonb,published jsonb,revision integer default 0,updated_at timestamptz);
create table au_catalog_history(id bigint generated always as identity,number integer not null,document jsonb not null,actor uuid not null,created_at timestamptz default now());
create table au_genius_sync_text(track_key text,genius_id text,body text);
create table au_lyrics_contributions(id bigint generated always as identity primary key,user_id uuid,track_key text,body text,status text default 'pending' check(status in('pending','approved','rejected')),note text default '',revision integer default 0,created_at timestamptz default now(),reviewed_at timestamptz);
create unique index au_lyrics_pending on au_lyrics_contributions(user_id,track_key) where status='pending';
create table au_sync_submissions(id bigint primary key);
create table au_sync_published(track_key text primary key,source_hash text,lines jsonb,times jsonb,duration numeric,submission_id bigint references au_sync_submissions(id) on delete set null,revision integer default 1,updated_at timestamptz default now(),curves jsonb,sync_mode text,line_groups jsonb,block_times jsonb,end_time numeric,studio_data jsonb);
create table au_private.release22_lyrics(track text primary key,body text);
create function au_lyric_heading(s text) returns boolean language sql immutable as $$select btrim(s) ~* '^\[?(refrain|couplet|intro)'$$;
create function au_lyric_lines(txt text) returns jsonb language sql immutable as $$ select coalesce(jsonb_agg(line order by ord),'[]') from(select btrim(s) line,ord from regexp_split_to_table(coalesce(txt,''),E'\r?\n') with ordinality q(s,ord) where btrim(s)<>'' and not public.au_lyric_heading(s))q $$;
\i validate.tmp.sql
create function au_sync_source(k text) returns jsonb language plpgsql as $$declare t jsonb;l jsonb;txt text;begin
 select x into t from public.au_catalog c cross join lateral jsonb_array_elements(c.published->'tracks') x where c.number::text||':'||(x->>'number')=k;
 if t is null then raise exception 'Morceau introuvable.';end if;txt:=btrim(coalesce(t->>'lyrics',''));
 if txt='' then select body into txt from public.au_genius_sync_text where track_key=k and genius_id=t->'genius'->>'id';end if;
 l:=public.au_lyric_lines(coalesce(txt,''));return jsonb_build_object('title',t->>'title','lines',l,'hash',md5(l::text));end$$;
insert into au_catalog select 1,d,d,5,now() from (select '{"number":1,"tracks":[{"number":1,"title":"A","genius":{"id":"9","url":"x"}},{"number":2,"title":"B","lyrics":"[Refrain]\nbonjour toi\nsalut","genius":null},{"number":3,"title":"C","genius":{"id":"77"}}]}'::jsonb d) q;
insert into au_genius_sync_text values('1:1','9',E'\n  [Intro]\n\nun deux\n\ntrois quatre\n\n');
insert into au_sync_submissions values(3);
insert into au_sync_published(track_key,source_hash,lines,times,duration,submission_id,curves,sync_mode,studio_data)
 select '1:2','h',d->'lines',d->'times',20,3,d->'curves','highlight',d from (select '{"sync_mode":"highlight","duration":20,"lines":["bonjour toi","salut"],"times":[1,5],"line_ends":[4,8],"curves":[[[0,1],[8,3],[11,4]],[[0,5],[5,8]]],"tracks":[{"id":"main","name":"JuL","pauses":[[9,12]]}],"line_tracks":["main","main"]}'::jsonb d) q;

\i migration-27.0.sql

create function chk(ok boolean, what text) returns void language plpgsql as $$begin if ok is not true then raise exception 'ECHEC : %',what;end if;raise notice 'ok  %',what;end$$;
create function refuse(q text, motif text) returns void language plpgsql as $$begin begin execute q;exception when others then perform public.chk(sqlerrm ~ motif,'refus : '||sqlerrm);return;end;raise exception 'ECHEC : aurait dû refuser %',q;end$$;
select chk(au_social_pre_v12('x','{"avatar":"data:image/jpeg;base64,AAAA"}') is not null,'photo JPEG acceptée');
select refuse($$select au_social_pre_v12('x','{"avatar":"data:image/svg+xml;base64,AAAA"}')$$,'invalide');
select chk((select count(*) from au_catalog where published::text like '%genius%' or draft::text like '%genius%')=0,'liens Genius retirés');
select chk(au_private.lyrics_text_27('1:1') like '[Intro]%trois quatre','texte Genius gardé au catalogue');
select refuse($$select au_lyrics_27('current','{"track":"1:1"}')$$,'Connecte');
set t.u='00000000-0000-0000-0000-000000000002';
select chk((au_lyrics_27('propose','{"track":"1:2","body":"[Refrain]\nbonsoir a toi\nsalut"}')->>'direct')='false','membre : modification acceptée en attente');
select chk((au_lyrics_27('propose','{"track":"1:3","body":"neuf"}')->>'direct')='false','membre : ajout sur un morceau sans paroles');
select au_lyrics_27('propose','{"track":"1:3","body":"neuf bis"}');
select chk((select count(*) from au_lyrics_contributions where track_key='1:3')=1,'nouvelle version remplace l’ancienne');
select refuse($$select au_lyrics_27('propose','{"track":"1:1","body":"[Intro]"}')$$,'phrase');
select refuse($$select au_lyrics_27('queue')$$,'modération');
select refuse($$select au_lyrics_27('decide','{"id":1,"revision":0,"status":"approved"}')$$,'modération');
select refuse($$select au_sync_archive_27('delete','{"track":"1:2"}')$$,'créateur');
select refuse($$select au_counts_27()$$,'créateur');
select chk((au_couplets_27('propose','{"track":"1:1","lines":["un deux","trois quatre"],"artists":[{"id":"main","name":"JuL"},{"id":"a2","name":"Voix inconnue","color":"#ff0000"}],"line_tracks":["main","a2"]}')->>'direct')='false','couplets proposés sans synchronisation');
select refuse($$select au_couplets_27('propose','{"track":"1:1","lines":["un deux","trois quatre"],"artists":[{"id":"main","name":"JuL","color":"red"}],"line_tracks":["main","main"]}')$$,'Artiste');
select refuse($$select au_couplets_27('propose','{"track":"1:1","lines":["un deux","trois quatre"],"artists":[{"id":"main","name":"JuL"}],"line_tracks":["main","zz"]}')$$,'Artiste');
select chk(au_couplets_27('get','{"track":"1:1"}') is null,'rien de public avant validation');
set t.u='00000000-0000-0000-0000-000000000001';
select chk(jsonb_array_length(au_lyrics_27('queue'))=2,'file du créateur');
select chk((au_lyrics_27('decide','{"id":1,"revision":0,"status":"approved"}')->>'sync')='suivie','modification approuvée, synchronisation suivie');
select chk((select lines->>0='bonsoir a toi' and curves->0->1->1='3' and (curves->0->2->>0)::numeric=13 and studio_data->'tracks'->0 ? 'pauses' from au_sync_published),'temps et pauses gardés, courbe adaptée');
select chk((select source_hash from au_sync_published)=au_sync_source('1:2')->>'hash','empreinte à jour');
select refuse($$select au_lyrics_27('decide','{"id":1,"revision":0,"status":"approved"}')$$,'déjà changé');
select au_lyrics_27('decide','{"id":2,"revision":1,"status":"rejected","note":"non"}');
select chk(jsonb_array_length(au_lyrics_27('queue'))=0,'file vidée');
select chk((au_lyrics_27('propose','{"track":"1:2","body":"une\ndeux\ntrois"}')->>'sync')='ancienne','créateur : direct, synchronisation à refaire signalée');
select chk(jsonb_array_length(au_couplets_27('queue'))=1,'couplets reçus');
select au_couplets_27('decide',jsonb_build_object('id',(select max(id) from au_couplets_27),'status','approved'));
select chk(au_couplets_27('get','{"track":"1:1"}')->'line_tracks'='["main","a2"]','couplets publiés');
select chk((au_couplets_27('propose','{"track":"1:1","lines":["un deux","trois quatre"],"artists":[{"id":"main","name":"JuL"}],"line_tracks":["main","main"]}')->>'direct')='true','créateur : couplets directs');
select chk((select count(*) from au_couplets_27 where status='published')=1,'une seule version publique');
select chk(au_counts_27()='[{"mode":null,"track":"1:1","lyrics":true,"volume":1},{"mode":"highlight","track":"1:2","lyrics":true,"volume":1},{"mode":null,"track":"1:3","lyrics":false,"volume":1}]','compteurs');
create table avant as select * from au_sync_published;
select au_sync_archive_27('delete','{"track":"1:2"}');
select chk((select count(*) from au_sync_published)=0 and jsonb_array_length(au_sync_archive_27('list'))=1,'supprimée et archivée');
select au_sync_archive_27('restore','{"id":1}');
select chk((select to_jsonb(a)-'updated_at' from avant a)=(select to_jsonb(b)-'updated_at' from au_sync_published b),'remise en ligne à l’identique');
select chk(not has_function_privilege('anon','au_lyrics_27(text,jsonb)','execute') and has_function_privilege('anon','au_couplets_27(text,jsonb)','execute') and not has_table_privilege('authenticated','au_couplets_27','select'),'droits');
