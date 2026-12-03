## Reprise — 3 décembre 2026 au soir (26.5 en cours, RIEN publié)

Limite d'utilisation atteinte au milieu du travail. État exact :
- ✅ Tableau de bord privé : https://claude.ai/artifact/BCSuLWQrWvPPNcLes3NrsF (copie locale `tableau-de-bord/`).
- ✅ Titre « Generation ong back » corrigé (serveur + fichiers) : la mention « õng » à faire plus bas est périmée.
- 🟡 Paroles sur l'écran de verrouillage Android : code écrit (`work/android-app/native/AuMedia*.java`, `MainActivity.java`, `scripts/configure-native.py`, `v26/js/core/android-media.js`, `v26/js/main.js`), PAS committé sur main. Compilation d'essai réussie sur la branche `essai/android-media` (run 47179271105). Reste : protéger `stopForeground(int)` (Android 7+ seulement : `if (Build.VERSION.SDK_INT >= 24)`), livrer en 26.5 (Android 0.9.0, versionCode 33), le faire tester par Iloan sur son téléphone, supprimer la branche `essai/android-media`.
- 🟡 Pochettes animées 3D (vol. 1-3) : script `C:\Users\User\Desktop\Avant-l-usine\pochettes-3d\animer.py` (OpenCV dans `outils/cv-libs`, environ 1 s par image en 1080 ; boucle vérifiée avant encodage). Rendus 1080 à 30 i/s lancés vers `pochettes-3d/pochette-animee-0N.mp4` (journaux `rendu-0N.log`). Reste : vérifier la taille (1-2 Mo visés), le raccord sur la vidéo encodée (`controle/diff.py`) et les images, puis remplacer `depot/pochette-animee-01..03.mp4` (mêmes noms, rien à changer sur le serveur).
- ⏳ Vidéo TikTok « Kassie la Cassette » : scénario validé, pas commencée. Chatterbox s'installait dans `outils/python311` (torch 2.6 CPU installé). Attention : PC lent (Pentium N3700, 8 Go), donc les voix seront très lentes.
- ⏳ Publication 26.5 (site, Windows 0.16.0, Android 0.9.0, affiche promo-26v50) : rien de fait.

# Avant l’usine 26 — état de la refonte (15 novembre 2026)

> **3 décembre 2026 (soir) : 26.4 « Plus doux, plus net. »** Chasse aux bugs de 2 h : 26 corrections, liste détaillée dans `CHASSE-26.4.md`. Notes : `livraison-26.4/`. Site 202612032100, Windows 0.15.0, Android 0.8.0 (versionCode 32). Affiche promo-26v40 (Gestion promo seulement). À voir avec Iloan : titre « Generation õng back » (caractère « õ » dans le catalogue) ; essai `will-change` sur les lignes de paroles à refaire sur un vrai téléphone.

> **3 décembre 2026 (nuit) : 26.2 livrée (site, Windows, Android).** Cahier des charges : `PATCH-26.2-cahier.md`.
> - Fait, en ligne (9772137) : liens des membres cliquables (`ui/links.js`, avertissement imposé, http/https seulement, liens officiels sans avertissement) ; Partager › Télécharger ce morceau (`core/track-download.js`, réutilise `album-download-21.mjs`, ZIP « JuL - Titre.zip », feuille de partage sur iPhone) ; pochettes Local (cause : `local.freeSpace` appelée par imported.js mais absente depuis la 26.1 → le choix de pochette plantait ; + type vidéo forcé d'après l'extension, objets du lecteur qui lisent l'enregistrement à jour, pochettes animées dans la liste) ; volumes à venir ouverts (pochette en couleur, message imposé, date en bas).
> - ACTIVÉ le 3 décembre (migration appliquée avec l’accord d’Iloan) : « Modifier les infos » (page morceau › Infos), Studio › « Infos des morceaux » et « Volumes en préparation », UNRELEASED + Rickroll, révélations programmées. Ils s'activent seuls quand la migration `serveur-26.2/migration-26.2.sql` sera appliquée (refusée par la sécurité sans accord explicite d'Iloan). Détection : `core/prep.js` (`isSupported`).
> - Atelier : NON modifié. Proposition + maquette cliquable : `maquettes/atelier-26.2.html` (un seul geste « toucher », mot par mot, ×0,25, décompte, refaire une phrase, entraînement, tutoriel). Attend l'accord d'Iloan.
> - Applis publiées : Windows 0.13.0 (v0.13.0) et Android 0.6.0 (android-v0.6.0), source 4d16488 ; affiche promo-26v20 dans work/experience-integration seulement.

> **16 novembre 2026 au soir : version 26.0 sortie partout** (site v26, Windows 0.11.0, iPhone/iPad 2.5.0, Android 0.4.0, affiche dans Gestion promo). État détaillé et reste à faire : `PROCHAIN-PATCH-26.1.md`. Prochaine séance (demande d'Iloan) : corriger les derniers bugs, puis passer à autre chose.

Nouveau site PC + mobile reconstruit de zéro dans `depot/v26/` (publication prévue à `…/avant-usine/v26/`, adresse de test). Rien n’est publié ni commité. Les applis iPhone/Windows restent sur l’ancien code (`work/experience-integration`). Android et PS4 restent « en pause ».

Aperçu local : `powershell -File work/refonte-26/serveur-local.ps1` puis http://localhost:8126/v26/ (racine = dossier depot, les pochettes et le catalogue sont partagés avec l’ancien site via `../`).

Décisions : identité A « Nuit de vinyle » (Fraunces + Inter, accent #e5483b, jetons dans `v26/css/app.css`), plan du site validé (`work/refonte-26/plan/index.html`) : onglets Accueil · Volumes · Recherche · Ma musique · Communauté ; compte via avatar ; page par morceau ; Studio pour le créateur.

## Architecture
- `js/main.js` démarrage + routes ; `js/router.js` une seule page vivante (DOM libéré à chaque navigation).
- `js/core/` : `dom.js` (h(), icônes, fr() = espaces insécables fines avant ? ! : ;), `api.js` (Supabase, même clé de session `au-auth-session`), `catalog.js` (au_catalog_read + repli `collection-13v08.js`, ZIP complétés depuis le fichier), `library.js` (format identique : `au-library-v1` / `au-library-user:<id>`, au_account_library_get/save avec révision), `player.js`, `lyrics.js` (au_sync published/source, lignes non chantées retirées, surlignage par courbe ou estimé), `account.js`, `visitor.js` (`au-community-visitor`, 64 hex), `stats.js` (au_stats_record_17v01).
- `js/ui/` : `shell.js` (en-tête, onglets, mini-lecteur, lecteur plein écran Pochette/Paroles/File), `overlay.js` (feuilles, toasts avec Annuler, confirm), `track.js`.

## Fait et vérifié dans le navigateur
Accueil, Volumes, page volume (ZIP, pochette animée), page morceau (Paroles avec passages expliqués, Explications, Commentaires, Infos/date), lecture + paroles synchronisées lettre par lettre (vérifié sur 2:1), recherche sans accents.

## Écrit, pas encore testé
Ma musique (favoris, playlists, suppression avec Annuler), compte (connexion, inscription, mot de passe oublié), Communauté : fil, archives, pépites, Blind Test, membres, messages, chronologie, contribuer (paroles au_lyrics_v12 submit {track, body}, explications au_add_annotation, fichiers au_sync_files_api start/chunk/finish).

## Reste à faire
1. `pages/community/studio.js` ÉCRIT (non testé en vrai) : geste maintenir/glisser, Espace au clavier, voix, vitesse, aperçu, brouillon `au26-studio:*`, envoi au_sync 'submit'. À améliorer : remplacer window.prompt/confirm par de vraies fenêtres du site ; tester un envoi complet avec Iloan (une proposition reste en attente tant qu'elle n'est pas approuvée).
2. Pages provisoires à remplacer : `settings.js` (réglages écoute/affichage/manettes/notifications + profil au_social me/profile_save + sauvegarde backup), `my-year.js` (au_stats_view_17v01, résumés, trophées), `device.js` (Sur cet appareil : import/export local, mediabunny, surlignage estimé obligatoire), `about.js` (Guide avec la phrase cachée de l’easter egg à conserver, Nouveautés, Soutenir Ko-fi, Confidentialité tutoyée, Applications/Téléchargements + Android/PS4 en pause), `notfound.js`.
3. Studio créateur (route `/compte/studio`) : ~20 outils (voir plan, section 4) ; fonctions serveur listées dans la conversation : au_catalog_admin/save, au_audio_audit, au_moderation_v12, au_sync_moderation, au_lyrics_v12 queue/approve, au_maintenance_19, au_activation, au_promo_*, au_site_editor_24, au_test_feedback_25, au_release22…
4. Respect des fermetures (au_maintenance_19 'read').
5. Contrôles automatiques (accents/interligne, signes seuls, textes coupés, chevauchements) en 375/768/1366 px, puis vérification visuelle avec Iloan avant toute publication.

## Retours d'Iloan (16 novembre 2026)
- Corrigé : Blind Test, cocher un volume entier refermait le panneau de sélection.
- Corrigé : pochette légèrement coupée en haut dans le lecteur (écrans peu hauts : pochette à côté du titre).
- Outils créateur de l'ancien site : boutons sans effet ou menant au mauvais endroit. Dans la v26, chaque outil du Studio appelle directement sa fonction serveur. À TESTER bouton par bouton avec Iloan (compte créateur) sur l'adresse de test en ligne avant la bascule.

## Avancement du 16 novembre 2026
Toutes les pages sont construites (plus aucune page provisoire) :
- Compte : profil (avatar/bannière WebP comme l'exige le serveur), réglages (minuteur de sommeil, thème clair/sombre, animations, notifications au_release22 settings/save_settings), sauvegarde (export/restauration JSON + preuve de rôle au_backup_role_18v06), données et suppression (au_moderation_v12 delete_self).
- Mon année : moteur `statistics-engine-17v01.js` et libellés `metrics-17v01.js` de l'ancien site réutilisés tels quels ; rubriques construites à l'ouverture ; résumés et trophées.
- Sur cet appareil : export d'un volume en ZIP via `album-download-21.mjs` (+ local-storage-18v07, local-18v00, audio-edits-19v06).
- À propos : Guide (phrase cachée « Appuie 7 fois sur le bouton Mon compte… » conservée mot pour mot, 7 appuis rapides sur l'avatar → candidature modérateur au_social 'apply'), Nouveautés (histories-17v01.js), Applications (releases GitHub ; versions de test affichées seulement si plus récentes que la version publique), Soutenir, Confidentialité (tutoiement).
- Pied de page commun (réseaux officiels, compteur au_visit_count_22_1 → {total}).
- Studio : tableau de bord « à traiter » + 16 outils (`v26/js/pages/studio/`).
- Paroles pour les visiteurs : au_release22 'lyrics' → catalogue → au_sync 'source' (réservé aux comptes confirmés, message dédié).
- Bandeau de fermeture générale (au_maintenance_19 'read').
- Contrôle automatique `work/refonte-26/qa.js` : 0 défaut sur 25 pages en 375, 768 et 1366 px (titres jamais coupés par « … », nombres collés à leur mot, espaces insécables).

PUBLIÉ le 16 novembre 2026 (commit 6de5490) : l'adresse principale redirige vers /v26/ (anciennes routes et ?share= traduits), ancien site à ancien.html. Demandes pour la suite : work/refonte-26/PROCHAIN-PATCH-26.md.

Reste (ancienne note) : publication sur l'adresse de test /v26/ (feu vert d'Iloan + connexion GitHub par Iloan), puis tests connectés avec Iloan (compte, messages, contributions, Studio bouton par bouton), puis bascule.

## Serveur — 16 novembre 2026
- Migration `fix_release22_campaigns_ambiguous_alias` (accord d'Iloan) : alias `c` → `rc` dans la liste des campagnes de `au_private.release22_api`. Les Campagnes s'affichent de nouveau (aussi dans l'ancien site).
- Studio testé en ligne avec le compte créateur : 16 outils sur 16 s'ouvrent. Aucune action modifiante n'a été lancée pendant le test.

## 26.2.1 — 3 décembre 2026
- Nouvel Atelier au toucher + import LRC (musiques importées). Site, Windows 0.13.1, Android 0.6.1 publiés. Détails dans AGENTS.md (Livraison 26.2.1).

## 26.3 — 3 décembre 2026
- Paroles façon vidéo, phrase par phrase allumée d’un coup, featurings en couleur (Studio › Artistes des couplets), décompte en formes des silences ≥ 10 s, cadre iPhone corrigé. Site, Windows 0.14.0, Android 0.7.0 publiés. Détails dans AGENTS.md (Livraison 26.3).
