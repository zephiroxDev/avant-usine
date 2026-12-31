-- Essai sur une base locale jetable : psql -f test-local.sql (depuis ce dossier). Jamais sur le vrai serveur.
\set ON_ERROR_STOP on
create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
insert into auth.users values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('t.u',true),'')::uuid$$;
create function au_is_creator() returns boolean language sql as $$select auth.uid()='00000000-0000-0000-0000-000000000001'$$;
create function au_social_member() returns uuid language plpgsql as $$begin if auth.uid() is null then raise exception 'Connecte-toi';end if;return auth.uid();end$$;
create function au_social_rate(uuid,text,integer,integer) returns void language sql as $$select$$;
create function au_profile_public(uuid) returns jsonb language sql as $$select jsonb_build_object('nickname','M')$$;
create table au_catalog(number integer primary key,published jsonb);
insert into au_catalog values(3,'{"tracks":[{"number":7},{"number":8}]}'),(4,null);
\i ../ajout-special/migration-paroles-albums.sql
\i migration-bonus.sql
\i migration-bonus.sql
create function chk(ok boolean, what text) returns void language plpgsql as $$begin if ok is not true then raise exception 'ECHEC : %',what;end if;raise notice 'ok  %',what;end$$;
create function refuse(q text, motif text) returns void language plpgsql as $$begin begin execute q;exception when others then perform public.chk(sqlerrm ~ motif,'refus : '||sqlerrm);return;end;raise exception 'ECHEC : aurait dû refuser %',q;end$$;
grant usage on schema auth to anon; grant execute on all functions in schema auth to anon;
set role anon;
select chk(au_album_bonus_33('list')='{}','liste vide pour un visiteur');
select refuse($$select * from au_album_bonus_33$$,'permission denied');
select refuse($$select au_album_bonus_33('propose','{"slug":"lovni","title":"X"}')$$,'Connecte');
select refuse($$select au_album_bonus_33('queue')$$,'créateur');
reset role; set t.u='00000000-0000-0000-0000-000000000002';
select chk((au_album_bonus_33('propose','{"slug":"lovni","title":"  Titre   Un ","feat":"SCH","note":"clip 2016"}')->>'direct')='false','membre : proposition en attente');
select chk(au_album_bonus_33('list')='{}','rien de public avant vérification');
select chk(jsonb_array_length(au_album_bonus_33('mine'))=1 and au_album_bonus_33('mine')->0->>'t'='Titre Un','ma proposition, espaces nettoyés');
select refuse($$select au_album_bonus_33('propose','{"slug":"lovni","title":"titre un"}')$$,'déjà été proposé');
select refuse($$select au_album_bonus_33('propose','{"slug":"lovni","title":" "}')$$,'titre');
select refuse($$select au_album_bonus_33('propose','{"slug":"../x","title":"a"}')$$,'Album');
select refuse($$select au_album_bonus_33('decide','{"id":1,"status":"approved"}')$$,'créateur');
select refuse($$select au_album_bonus_33('link','{"id":1,"track":"3:7"}')$$,'créateur');
select refuse($$select au_album_bonus_33('remove','{"id":1}')$$,'créateur');
set t.u='00000000-0000-0000-0000-000000000001';
select chk(jsonb_array_length(au_album_bonus_33('queue'))=1 and au_album_bonus_33('queue')->0->>'note'='clip 2016','file du créateur');
select au_album_bonus_33('decide','{"id":1,"status":"approved"}');
select refuse($$select au_album_bonus_33('decide','{"id":1,"status":"rejected"}')$$,'déjà été traité');
select chk((au_album_bonus_33('propose','{"slug":"lovni","title":"Titre Deux"}')->>'direct')='true','créateur : en ligne tout de suite');
select chk(jsonb_array_length(au_album_bonus_33('list')->'lovni')=2,'deux titres publics');
select refuse($$select au_album_bonus_33('link','{"id":1,"track":"4:1"}')$$,'volume sorti');
select au_album_bonus_33('link','{"id":1,"track":"3:7"}');
select chk(au_album_bonus_33('list')->'lovni'->0->>'k'='3:7','relié au volume 3');
update au_catalog set published='{"tracks":[]}' where number=3;
select chk(au_album_bonus_33('list')->'lovni'->0->>'k'='','morceau retiré du volume : lien caché');
select au_album_lyrics_31('save','{"slug":"lovni-bonus","song":"Titre Un","body":"la la"}');
select au_album_bonus_33('save','{"id":1,"title":"Titre 1 bis","feat":""}');
select chk(au_album_lyrics_31('album','{"slug":"lovni-bonus"}')->>'Titre 1 bis'='la la','paroles gardées après renommage');
select refuse($$select au_album_bonus_33('save','{"id":1,"title":"titre deux"}')$$,'déjà dans les bonus');
select au_album_bonus_33('link','{"id":1,"track":""}');
select au_album_bonus_33('remove','{"id":1}');
select chk(au_album_lyrics_31('album','{"slug":"lovni-bonus"}')='{}','retiré avec ses paroles');
set t.u='00000000-0000-0000-0000-000000000002';select au_album_bonus_33('propose','{"slug":"emotions","title":"Z"}');
set t.u='00000000-0000-0000-0000-000000000001';
select chk((au_album_bonus_33('propose','{"slug":"emotions","title":"z"}')->>'direct')='true' and jsonb_array_length(au_album_bonus_33('list')->'emotions')=1,'créateur qui ajoute un titre déjà proposé : accepté, pas en double');
