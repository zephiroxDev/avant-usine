## Sources actives — livraison publique du 27 octobre 2026 (22.0)

- Sites PC/mobile22.0 : work/experience-integration. Windows0.8.1 : work/desktop-app. iPhone/iPad2.2.0 build41 : work/experience-ios. Android et PS4 restent en pause.
- Détails et preuves : outputs/release-22/ETAT-22.0.md, live-report.json, dialog-report.json, estimated-report.json et downloads-report.json.
- Main de livraison : b9c014b6c40a99d8d28fef83c5e548d3ff0a55f3. Validation iOS sourcef3c8e2f67e533f1e53635444d0539ab9600b664d run40427617867 ; promotion40430060069 réussie. Windows source0bdda24a34d6ab4d0f34acd34188f8a08edbec7e run40428200049 ; promotion40428624456 réussie.
- Windows0.8.0 a précédé0.8.1, qui nettoie les notes publiques et corrige l’autorisation des notifications de la fenêtre locale. Ne jamais écraser des paquets déjà publics.
- Mails Brevo désactivés en attendant connexion/expéditeur. Notifications locales + mails consentis acceptés par l’utilisateur ; aucun push distant promis pour IPA SideStore fermée. Campagne publique22.0 programmée ; pas de campagne de test conservée.
- TikTok22.0 confirmé publié : https://tiktok.com/@avant.l.usine/video/7701138435133803808. Première affiche envoyée avant nettoyage d’un libellé privé ; affiche corrigée disponible dans Gestion promo. Aucun renvoi en doublon.
- La compilation et les essais simulateur ont réussi ; les artefacts noirs, le chargement audio et le choix d’icône restent à confirmer sur iPhone réel. Ne pas les annoncer comme physiquement testés.
- Les états historiques ci-dessous sont remplacés par cette livraison. Les fichiers source communs sont toujours work/experience-integration, pas les dossiers site générés.

## Sources actives — livraison publique du 26 octobre 2026

- Promo automatique corrigée le 26 octobre : Edge `promo-tiktok` v4 ; 21.0 confirmée publiée https://tiktok.com/@avant.l.usine/video/7701088240643673377. Voir work/promo-auto/README.md. Produire les nouvelles vidéos à 24 ou 30 fps constants, puis contrôler leurs tables MP4 avec video-check.mjs avant publication. Ne jamais renvoyer une soumission incertaine sans réconciliation Buffer.

- Sites PC/mobile 21.0 : work/experience-integration, publiés à la racine GitHub Pages.
- iPhone/iPad 2.1.0 build40 : work/experience-ios ; Windows 0.7.0 réouvert : work/desktop-app. Android et PS4 restent en pause.
- Commit public 7f82e4a2505627ff9175eacd25ae65946c232e09 ; source validée 1d0b5ca0c07fc71f20b001d5efa727e054edfea1.
- Promoteurs iOS 40326994683 et Windows 40326994847 réussis ; Pages 40326994734 réussi. Versions publiques ios-v2.1.0 et v0.7.0.
- Contrôles détaillés dans outputs/release-21/ETAT-21.0.md et live-report.json. Un succès CI ne constitue pas un essai physique sur iPhone.
- Dépendance médiabunny à plat : conserver la compatibilité du validateur de mise à jour des anciennes installations Windows. Ne pas déplacer les modules dans un sous-dossier sans migration du lanceur.
- Gestion promo contient 21.0 (affiche et animation). Publication TikTok non confirmée : contrôle Buffer en échec. Ne pas la déclarer publiée.
- Les instructions historiques de pause Windows ci-dessous sont remplacées par cette réouverture explicitement autorisée.

## Sources actives — livraison publique du 24 octobre 2026

- Les sites PC/mobile 20.0.5.2 utilisent désormais `work/experience-integration`, publié à la racine du dépôt GitHub Pages. Ne pas repartir de l’ancienne interface de `work/github-sync-import` pour une nouvelle modification publique.
- iPhone/iPad 2.0.6 build39 utilise `work/experience-ios` et les mêmes sources web préparées par `scripts/prepare-experience.cjs`, canal stable. Conserver identifiants et données locales.
- Compilation/vérification isolée : branche `ios/experience-beta`, workflow `ios-experience-beta.yml`. Promotion publique sans recompilation : workflow `ios-promote-experience.yml`, métadonnées `work/experience-ios/verified-release.json` et script `scripts/promote-experience.py`.
- Windows/Android/PS4 restent suspendus ; aucune mise à jour ni réactivation implicite.
- L’éditeur privé publie des documents de présentation par destination via RPC `au_site_editor_24`. Il ne compile pas un nouveau moteur natif. Brouillons nommés : enregistrement explicite uniquement.
- État détaillé et preuves : `outputs/creator-editor-beta-4/ETAT-20.0.5.md`. Les dossiers `site` et les aperçus générés ne sont pas la source principale.

# Livraison Avant l’Usine

- Pendant un travail en cours, un nouveau message de l’utilisateur est une précision : y répondre brièvement, intégrer la consigne puis reprendre automatiquement le travail dans le même tour. Ne pas terminer le tour après la seule réponse ; arrêter uniquement sur demande explicite ou blocage réel nécessitant une réponse.

Instruction utilisateur actualisée : les Patch Notes sont indépendantes. Publier chaque plateforme dès qu’elle est prête ; ne pas attendre l’autre plateforme pour publier la première.

- Un petit correctif conserve le numéro du patch actuel et ajoute `.2` pour sa deuxième version (exemple : `18V08.2`), au lieu de passer au numéro de patch suivant. Les versions techniques des applications restent indépendantes.

- Code Web de référence : `work/github-sync-import` ; application Windows : `work/desktop-app`.
- Préparer et tester les modifications communes à partir du même état des sources. Le site peut être publié avant l’application lorsque sa validation est terminée, même si la compilation Windows est encore en cours ou échoue.
- Actualiser les Patch Notes et les notes Windows, ainsi que `work/desktop-app/release.json` et la version du package.
- Le script `work/desktop-app/scripts/release.ps1` prépare les paquets Windows, le paquet Web et leurs empreintes avant publication.
- Annoncer la livraison avant publication. L’utilisateur a autorisé la publication autonome. À partir de la base 0.2.0, les mises à jour des fichiers du produit passent par le manifest GitHub et l’acceptation Installer. Les versions 0.1.x nécessitent une migration initiale ; un changement du moteur Electron est distinct des mises à jour de fichiers.
- Publier tous les fichiers update-assets et le manifest dans la release avant de rendre la version publique. Le bouton du site consulte automatiquement les releases : ne pas remplacer un lien versionné à chaque sortie.
- Publier séparément les distributions dès qu’elles sont prêtes, avec leurs versions et leurs historiques propres.
- À chaque patch, vérifier et actualiser « Infos, fonctionnalités & astuces ». Les ajouts doivent aller dans « Lire le reste », sauf participation explicite à la phrase cachée ; conserver la zone initiale de l’indice et le fonctionnement existant de l’Easter egg.
- Les Patch Notes publiques et les affiches promotionnelles présentent uniquement les fonctionnalités destinées au public, jamais les outils Créateur privés.
- Plus d'affiche ni de vidéo promo (choix d'Iloan, 24 décembre 2026) : n'en créer aucune, ne rien ajouter au catalogue promo. `check-promo.cjs` n'en demande plus. Les anciennes sont supprimées (elles restent dans l'historique git).

## Plateformes actives — 21 octobre 2026

Instruction prioritaire utilisateur : seuls les sites PC/mobile et iPhone/iPad restent actifs. Windows, Android et PS4 sont en pause, y compris leur utilisation en ligne. Ne pas les compiler, publier ni réactiver sans nouvelle instruction. Les serveurs communs Supabase doivent rester actifs pour les sites et iOS.

Commit de fermeture63bd5b1411c4c87fb8b39846ce92ce6cea650bee ; workflow39612474269 réussi :73releases rendues brouillons sans supprimer les assets,5workflows Windows/Android/PS4 désactivés. Le workflow pause-platforms doit être retiré ou adapté avant toute réouverture.

Migration pause_windows_android_ps4_preserve_web_ios : contrôles DataAPI par origines/agent connus, maintenance explicative. Tests HTTP réels : Windows/Android/PS4 catalogue503, web+iOS200. Cela ne désactive pas un exécutable hors ligne, un accès Archive.org direct ou tous les autres produits Supabase. Ne pas prétendre avoir éteint à distance les applications installées. Les données et comptes sont conservés.

Dynamic Island toujours non validée physiquement : bêta31 encore figée ; essai3/build34 en CI39609681732. Voir ETAT-20.0.4.md. Diagnostics centralisés et dépôt privé Créateur demandés pour un prochain patch des sites+iPhone seulement.

## Livraison 24.0 (5 novembre 2026)
- Site 24.0 en ligne (commits bfcc4f1, 7fdd78e). `_config.yml` exclut `sauvegarde-pc-2026-11-05`, `work`, `outputs` de Pages (UTF-8 invalide dans la sauvegarde).
- Compilation : run 42102017774 (release/v24-0, d8db165). Publication : run 42103817985 → releases `v0.9.0` (Windows) et `ios-v2.3.0` (iPhone/iPad, non signé, non vérifié sur appareil physique).
- Serveur : migration `patch_24_0_sync_pending_and_beta_code` (repli au_sync_source sur paroles en attente, tables au_beta_access_24 / au_beta_attempts_24) ; fonction `beta-builds` v10 (code à 6 chiffres côté serveur, limites d'essais).
- Le code des versions de test se règle dans Compte › Versions de test (aucun code défini à la livraison).
- Séparation Windows MisesAJour publiques/tests : complète seulement après une réinstallation (lanceur bootstrap.cjs figé).

## Livraison 25.0 (6 novembre 2026) — « Lumière sodium »
- Site 25.0 en ligne (b13c8e9). Nouvelle couche `design-25.css`/`design-25.js` (data-design="25") + `fonts-25.css` (Big Shoulders, Bricolage Grotesque, JetBrains Mono, OFL, intégrées en base64). `design-24.css` n'est plus chargé. Palette violet→ambre appliquée aux anciennes feuilles par `work/tools/repalette-25.py`.
- Téléphone : la nav `.au222-nav` devient barre d'onglets fixe en bas ; ne jamais remettre de backdrop-filter/transform sur `.au222-header` en mobile (bloque le position:fixed).
- Atelier refait (studio-19v00.js, bloc composition 22.2) : barre `.studio25-bar`, zone `.studio19-focus`, réglages en `<details class=studio25-fold>`, Mode concentré (`.studio25-zen`, clé `au-atelier-zen-25`).
- Correctifs : mini-lecteur mobile (transform hérité), barre Atelier iOS (relais audio natif : réveil au toucher dans lyrics-audio.js + horloge réelle dans sync-slider), « Synchroniser maintenant » (retour dans #accountStatus), icône Windows (setAppDetails, raccourcis épinglés, ie4uinit).
- Compilation run 42271382127 (release/v25-0, 4f80b70) ; publication run 42272022016 → `v0.10.0` et `ios-v2.4.0` (non signée, non vérifiée sur appareil physique). Affiche 25.0 dans Gestion promo.
- Préférence utilisateur : à la fin de chaque livraison, afficher un panneau récapitulatif qui coche tout ce qui a été fait.

## Livraison 25.1 (8 novembre 2026) — finitions issues de la version de test
- Site 25.1 en ligne (84c234d). Corrige les remarques 2 à 42 envoyées depuis /test/ (table `au_test_feedback_25`, toutes marquées traitées). Vérifié site PC (1068×595), appli iPhone, site mobile, appli PC.
- Lecteur : plus de bouton « Plus » ni de menu « ⋯ » ; Favori et Signaler une erreur dans « Autour du morceau » ; fermeture « ✕ ». En mode paroles, `#paroles` passe en grille (desktop) pour donner la hauteur aux paroles ; sur téléphone le lecteur plein écran ne réserve plus la place de la barre d'onglets.
- design-25.css : plus de bandes jaunes `::before` sur les cadres, plus de reflet `.au222-veil`, `select` sans flèche, `textarea` sans poignée ; textes des outils réservés sans fond (règle staff de styles-17v00.css neutralisée).
- design-25.js : classe `au25-glyph` pour les boutons d'une seule icône (seuls ceux-là sont agrandis), « Actualiser » de Communauté en ↻, bouton manette stylé.
- Éditeur du site (site-editor.js) : barre principale `.au25-ed-brand`/`.au25-ed-actions`, ligne `.au25-ed-draft`, ligne `.au25-ed-view`, options rares dans `details.au25-ed-more`, inspecteur replié (`au25Group`).
- Compilation run 42425910916 (release/v25-1, 84c234d), publication via .github/v25-1-release.json.
- Workflows : un nouveau branchement poussé ne déclenche pas la validation (filtre de chemins) → lancer `gh workflow run v25-1-validation.yml --ref release/v25-1`.

## Livraison 25.1.1 (8 novembre 2026) — retours iPhone
- Barres/cadres noirs des paroles sur iPhone/Safari = bug WebKit de `filter: blur()` sur les lignes dont les lettres utilisent `background-clip:text`. Corrigé dans design-25.css : sous `html.au25-webkit` (posé par design-25.js pour Safari/appli iOS) plus aucun `filter` sur les lignes, flou dessiné par `text-shadow`. Ne jamais remettre de `filter` sur `.au-lyric-line` pour WebKit.
- Zones de sécurité : `.au25-safe-top` (div fixe ajoutée par design-25.js au body et à chaque fenêtre plein écran) + en-têtes de fenêtres collants à fond plein avec `env(safe-area-inset-top)`.
- Bandeau `.au222-page-chrome` retiré des fenêtres (sur téléphone seule la barre d'onglets reste).
- Site 25.1.1, Windows 0.10.2, iOS 2.4.2 (build 49) ; workflows v25-1-1.

## Livraison 25.2 (12 novembre 2026) — Atelier + chasse aux bugs
- Atelier : sync-slider-19v03.js garde le geste même si le son n'est pas prêt ; zone de toucher agrandie (`.studio19-slider::after`), classe `au25-dragging` pendant le glissement. Tous les `input[type=range]` : gestion tactile commune dans design-25.js.
- design-25.js (bloc 25.2) : `AU_SAY_25` (message bref en bas), adoption des boutons ajoutés à l'ancien `.footer` (rouage Windows, mises à jour iOS) dans `.au222-footer`, historique navigateur (`au:routechange` → pushState `#route`, Précédent ferme d'abord la fenêtre ouverte), raccourcis clavier, remplacement des messages techniques anglais, Éditeur du site masqué sous 900 px et dans les applis mobiles.
- composition-22-2.js : `trackAction` ne quitte plus le lecteur ; bouton Favori à état (`markFavorite`) ; « Signaler une IA » ; liens du pied de page rétablis.
- Blind Test : `#blindtest [hidden]` doit rester masqué (ne pas forcer `display` sans `:not([hidden])`) ; réponses marquées `.is-correct` / `.is-wrong`. Le bouton « Skipper dû à un bug » est voulu (audio non chargé, retiré du total).
- « Morceau précédent » : retour au début si > 3 s. Fenêtre de mise à jour iOS : structure plate (les tests lisent `modal.children`), ordre par CSS `order`.
- Dans le navigateur de test (anglais), « Choose File » et les bulles de validation sont celles du navigateur : pas un bug du site.
- Site 25.2, Windows 0.10.3, iOS 2.4.3 (build 50) ; affiche promo-25v03 ; workflows v25-2.

## Livraison 25.2.1 (14 novembre 2026) — finitions de la chasse aux bugs
- design-25.css (bloc 25.2.1) : mini-lecteur opaque + cache sous lui (`.xp-mini::after`), titres réduits en fenêtre peu haute (`max-height:780px`), en-tête de volume compact, grilles Répertoire/Téléchargements, `details` fermés en `display:block`, bouton de fermeture commun `.au25-close` (le texte « Fermer » reste dans le DOM, la croix est en `::before` ; `.au222-veil::before` oblige `content` en `!important`).
- design-25.js `finishing()` : classe `au25-close`, point final des titres de fenêtres, `au25-quiet-focus` (pas d'anneau sans clavier), `au25-no-group` (Soutenir, Recherche… sans onglet surligné), reprise de la musique après le Blind Test, retour playlist depuis Recherche, bloc « Versions de test » en double masqué, titres « (feat. X) » normalisés à l'affichage.
- Non traités, à reprendre : ordre de « Réglages d'écoute », numérotation de la recherche, site mobile en paysage/tablette, pied de page mobile, « Supprimer mon compte » sur iPhone, deux gabarits de fenêtres.
- Site 25.2.1, Windows 0.10.4, iOS 2.4.4 (build 51) ; affiche promo-25v04 ; workflows v25-2-1.

## Livraison 26.0 (16 novembre 2026) — « Tout neuf. »
- Site v26 (refonte complète, `v26/`) en ligne, avec musiques importées (`v26/js/core/local.js`, même base IndexedDB `au-personal-library-18` que les applis), Atelier et Blind Test sur les musiques importées, mode sombre seul. L'ancien site reste à `ancien.html`.
- Windows 0.11.0 (release v0.11.0) : le site v26 livré « à plat » (`site/v26__js__core__dom.js`…) car le lanceur figé n'accepte que `site/<nom>` ; `product.cjs` reconstitue les dossiers. Mises à jour automatiques conservées.
- iPhone/iPad 2.5.0 build 52 (ios-v2.5.0, non signé, non vérifié sur appareil physique) et Android 0.4.0 (android-v0.4.0, clé d'origine c56f1a5c…) : v26 en mode « musiques importées uniquement » (`data-au-app`), ios.js / android.js gardés pour les mises à jour. Dynamic Island (paroles en direct) pas encore portée sur la v26.
- Serveur : `fix_release22_campaigns_ambiguous_alias`, `reopen_android_26_0` (Android rouvert ; seule la PS4 reste en pause).
- Workflows v26-0-validation / v26-0-promote, android-26-build / android-26-release (les anciens workflows Android restent désactivés par la pause). Affiche promo-26v00 dans Gestion promo. Détails : `work/refonte-26/PROCHAIN-PATCH-26.1.md`.

## Livraison 26.0.2 (23 novembre 2026) — chasse aux bugs (site seulement)
- `summary-rules-17v01.js` : `parisParts` réutilise un seul `Intl.DateTimeFormat` + mémoire des dates (« Mon année » gelait ~2 min avec 12 000 événements ; résultats identiques, ×48). Copié dans work/experience-integration et work/github-sync-import.
- `v26/js/core/stats.js` : écoute envoyée en segments de 20 s avec startPosition/endPosition (le serveur refuse > 35 s ou sans positions, et rejette tout le lot : aucune écoute comptée depuis la 26.0) ; track_end, session, login, section, usage rétablis ; plateformes web-pc / web-mobile / desktop-pc comme l'ancien site.
- Blind Test : minuteur et chrono démarrent à l'événement `playing` (ou `seeked` si l'extrait joue déjà).
- Playlists : limite de 50 vérifiée à la création (`lib.MAX_PLAYLISTS`) ; Monter/Descendre/Annuler utilisent la position réelle dans `p.keys`.
- Studio (`pages/studio/tools.js`) : `e.currentTarget` gardé avant `await` (boutons restés grisés).
- Atelier (`pages/community/studio.js`) : import de `local.js` sans double `?v=` (deuxième instance du module vide → « Morceau introuvable » pour les musiques importées). Concerne surtout les applis : à reporter dans leurs prochaines versions.
- Serveur (données) : « aux ordres » corrigé dans au_sync_published et au_genius_sync_text (1:1).
- « Amis ennemis » (1:2) n'a aucunes paroles : erreur 400 « Le créateur doit d'abord enregistrer les paroles » normale.
- « Mon année » : `songTime`/`volumeTime` du moteur sont des listes [{key,value}] (lues comme objets → « Morceau le plus écouté : 0 », « Volume 0 »). Corrigé dans my-year.js.
- Segments d’écoute datés à leur fin (`record(kind, details, at)`) avec 20 ms de marge : sinon la règle anti-chevauchement du serveur jetait un segment sur deux.
- Version 202611232000 (`bash work/refonte-26/version.sh`). Applis Windows/iPhone/Android non republiées. Pas d'affiche (accord d'Iloan requis, promo auto TikTok).

## Livraison 26.0.2 Windows 0.11.1 (23 novembre 2026) — l'appli s'ouvre de nouveau
- Cause : depuis la 0.11.0, `site/index.html` (page de redirection) envoie aussitôt vers `v26/` par `location.replace`. Electron rejette alors `loadURL('avantusine://local/')` avec ERR_ABORTED (-3) alors que la page s'ouvre ; `bootstrap.cjs` prenait ce rejet pour une panne (« Impossible d'ouvrir l'appli »). Les mises à jour automatiques ne démarrant qu'une fois la fenêtre prête, les 0.11.0 ne pouvaient pas se réparer seules : réinstallation manuelle de la 0.11.1 nécessaire.
- Correctif : `product.cjs` ignore ERR_ABORTED sur le premier chargement (toute autre erreur reste remontée) ; `main.cjs` idem. Test `work/desktop-app/test/site-26.test.cjs` (« la redirection vers la v26 ne fait plus échouer l'ouverture »).
- Validation run 45244612278 (release/v26-0-2, 1fb1509, Windows seul) ; promotion par `.github/v26-0-2-release.json` → release v0.11.1 (Installation, Portable, manifest, 179 fichiers au-*.bin). Vérifié sur le PC d'Iloan : installée par-dessus la 0.11.0, l'appli s'ouvre sur la v26, compte conservé.
- Affiche promo-26v02 (« Ça repart. ») ajoutée seulement à `work/experience-integration/promo-manifest.json` (pas au manifeste en ligne : pas de publication TikTok sans accord). Bonus « Réglages › Application Windows » non fait.

## Livraison 26.1 (30 novembre 2026) — « Au doigt et à l’œil. »
- Site 26.1 (commit 1884059) : fin de l'appli iPhone (message + guide écran d'accueil sur Applications, IPA 2.5.0 conservé ; impossible d'afficher un message dans l'appli 2.5.0 sans nouvelle version) ; manifeste (`start_url` ./v26/, nom « Avant l’usine », portrait) et balises Apple reliés dans index.html et v26/index.html ; Atelier : modes « Lettre par lettre » / « Phrase par phrase » (sync_mode blocks, accepté par studio_validate_19 et au_sync) et geste continu (glissement vers le bas = phrase suivante, doigt levé = pause ; la barre n'est jamais reconstruite pendant le geste) ; LRC fabriqué au clic (`v26/js/core/lrc.js`, LRC enrichi mot à mot, membres connectés) ; Local chargé à la demande (`readMeta` par curseur, `merge` pour les modifications, son/grandes pochettes lus au besoin, plus de limite de 60 Mo, message de place insuffisante, infos intégrées lues au-delà de 16 Mo, noms abîmés par un ZIP Windows réparés par `repairName`) ; paroles seules plein écran sur téléphone ; flèches du pied de page retirées ; Guide corrigé (phrase cachée intacte).
- Android redevient tout le site (`localOnly` = appli iPhone seulement) ; bouton « Forcer une mise à jour » dans Réglages.
- Windows 0.12.0 (v0.12.0, run 46514059964, promotion `.github/v26-1-release.json`). Android 0.5.0 (android-v0.5.0, compilation 46514060367, signée avec la clé d'origine c56f1a5c…, 34 morceaux dans work/android-app/releases, workflow android-26-release). Affiche promo-26v10 dans work/experience-integration seulement (pas de TikTok sans accord).
- PC d'Iloan : une 0.11.0 « pour tous les utilisateurs » (Program Files, réinstallée le 26 novembre) masquait la 0.11.1 (dossier utilisateur) → à désinstaller par Iloan (droits administrateur).
- Rien n'a été testé sur un vrai iPhone ni un vrai téléphone Android.

## Livraison 26.2 (3 décembre 2026) — « Lien direct. »
- Site 26.2 (9772137, version 202612030200) : liens des membres cliquables (`v26/js/ui/links.js` : http/https seulement, avertissement imposé avec l'adresse, `rel="noopener noreferrer nofollow ugc"`, liens du site/GitHub du projet/TikTok officiel sans avertissement) dans commentaires, explications, publications, messages, profils, notes de propositions ; Partager › « Télécharger ce morceau » (`core/track-download.js`, même étiquetage que « Emporter un volume » via `album-download-21.mjs`, options .txt/.lrc, ZIP « JuL - Titre.zip », feuille de partage sur iPhone, membres connectés) ; pochettes Local réparées (cause : `local.freeSpace()` appelée par imported.js mais jamais écrite en 26.1 → le choix de pochette plantait sans message ; aussi type vidéo fixé d'après l'extension, objets du lecteur qui relisent l'enregistrement, pochettes animées dans la liste) ; volumes à venir cliquables, en couleur, message imposé + date de sortie en bas si programmée ; Guide (Lire le reste) complété.
- Activé le 3 décembre par la migration `patch_26_2_info_proposals_and_volume_prep` (appliquée avec l’accord explicite d’Iloan ; testée : visiteurs refusés sur les tables et fonctions créateur, titres secrets jamais renvoyés, mode privé, sortie complète, acceptation d’une proposition — tests annulés, aucune donnée gardée) : « Modifier les infos », Studio › « Infos des morceaux » et « Volumes en préparation » (modes A/B, révélations programmées, nombre de morceaux, audio Archive.org vérifié, sortie complète qui ajoute les morceaux prêts au catalogue), UNRELEASED + Rickroll sans avertissement. Source : `work/refonte-26/serveur-26.2/migration-26.2.sql`. Détection automatique côté site (`core/prep.js`, erreur PGRST202 = pas encore installé) : aucune recompilation nécessaire.
- Atelier : code NON modifié (consigne). Proposition + maquette cliquable `work/refonte-26/maquettes/atelier-26.2.html`, en attente de l'accord d'Iloan.
- Windows 0.13.0 (v0.13.0, validation 47004775589, promotion `.github/v26-2-release.json` run 47005548180, 190 fichiers). Android 0.6.0 (android-v0.6.0, compilation 47004775562, signé c56f1a5c…, 34 morceaux, versionCode 29). Affiche promo-26v20 « Lien direct. » dans work/experience-integration seulement (pas de TikTok sans accord).
- Appli Windows : seuls les liens https s'ouvrent dans le navigateur (main.cjs/product.cjs ignorent http). Liens externes sur Android non testés sur un vrai téléphone.

## Livraison 26.2.1 (3 décembre 2026) — « Un seul geste. »
- Nouvel Atelier codé après l'accord explicite d'Iloan sur la maquette (`work/refonte-26/maquettes/atelier-26.2.html`). Code : `v26/js/pages/community/studio.js` (`renderTap` et suivantes) + bloc CSS « Atelier 26.2 » à la fin de `v26/css/app.css` (classes `.at-*`). Un seul geste : toucher le gros bouton. Phrase par phrase = une touche au début de chaque phrase ; Mot par mot (= surlignage, `sync_mode` highlight) = une touche au début de chaque mot, la touche après le dernier mot étant le premier mot de la phrase suivante. « Pause musicale » termine la phrase. Décompte 3-2-1 pendant que la musique repart un peu avant (lancé dans le geste : compatible iOS). Vitesses ×0,25 à ×1 (`au26-atelier-rate`), Entraînement (copie du travail, rien enregistré), tutoriel 3 écrans (`au26-atelier-tuto-262`), raccourcis Espace/←/R/P/↑↓. Refaire une phrase entre deux phrases déjà placées : la fin reprend l'ancienne fin (champ `was`) ou le début de la suivante ; une touche après le début de la suivante est refusée (« Trop tard »). Données et envoi inchangés (start/end/curve en %, `studioData`). L'ancienne barre à glisser reste dans le menu « ⋯ » (`au26-atelier-classic`). Sauvegarde de l'ancien fichier : `work/refonte-26/studio-26.1-sauvegarde.js`.
- Import LRC pour les musiques importées : `fromLrc()` dans `v26/js/core/lrc.js` (LRC simple → blocks, LRC enrichi <mm:ss.xx> → highlight, plusieurs temps par ligne, [offset], ligne vide = fin) ; bouton « Importer un fichier LRC » dans les options d'un morceau importé (`imported.js`, `importLrc`). Testé : aller-retour toLrc/fromLrc, morceau importé de test lu comme synchronisé puis supprimé.
- Site 26.2.1 (versions 202612030947 puis 202612030952). Windows 0.13.1 (v0.13.1, validation 47072989298 sur release/v26-2-1 4d7498f, promotion `.github/v26-2-1-release.json`, 190 fichiers). Android 0.6.1 (android-v0.6.1, compilation 47072989369, signé c56f1a5c…, versionCode 30, 34 morceaux). Applications affiche 0.13.1 et 0.6.1.
- La vérification `checkPromo` exige une affiche par releaseId : affiche promo-26v21 « Un seul geste. » ajoutée seulement à `work/experience-integration/promo-manifest.json` (pas de TikTok). Source `work/refonte-26/affiche/affiche-26-2-1.html`.
- Non testé sur vrais téléphones (toucher, décompte et audio sur iPhone/Android à confirmer).

## Livraison 26.3 (3 décembre 2026) — « Chacun sa couleur. »
- Phrase par phrase (`sync_mode` blocks) : toute la phrase s'allume d'un coup. `lyrics.js` garde maintenant `blocks`, `voices` et `artists` (fonction `pack`) ; `locate` renvoie progress 1 en blocks ; aperçu de l'Atelier (`progressAt`) idem.
- Lecteur, écran Paroles copié de la vidéo d'Iloan (`work/refonte-26/ref-26.3/`) : fond `.p-bg` (pochette très floutée qui tourne + voile prune), police Figtree 700 (Google Fonts, ajoutée à `v26/index.html`), lettres groupées par mot (`.wd`, soulèvement + lueur text-shadow, jamais de filter sur les lignes), défilement FLIP décalé (`glide`), plus de flou des lignes à venir, suivi qui reprend 4 s après un défilement à la main.
- Silences ≥ 10 s (`gapsOf`, `GAP_MIN`) : `v26/js/ui/gap-count.js` (canvas, formes qui dessinent les secondes restantes, couleur de l'artiste qui reprend), inséré entre les lignes.
- Featurings : Studio › Catalogue › « Artistes des couplets » (`v26/js/pages/studio/couplets.js`, créateur). Sans migration : les pistes `tracks` de la synchronisation publiée portent `artist: true` et `color` (studio_validate_19 ne vérifie que id/name), `line_tracks` = artiste par ligne. Publication = `au_sync submit` (correction_of) puis `review` + `approve` immédiats. Premier artiste (id `main`, JuL) à gauche en blanc, invités à droite en couleur (`ARTIST_COLORS`, modifiable). Seules les synchronisations faites avec l'Atelier v26 (studio_data) sont acceptées. Attention : une nouvelle synchronisation du morceau dans l'Atelier remplace les pistes (attribution à refaire).
- Crédits colorés : `v26/js/core/credits.js` (`credits(t, {jul, after})`, couleurs lues à l'affichage via IntersectionObserver) dans la page du morceau, les listes (`ui/track.js`, `volume.js`), le mini-lecteur et le lecteur.
- Applications : `.tile` et `.notice-strong` en `minmax(0,1fr)` + boutons qui passent à la ligne dans les cartes (le cadre iPhone et le bouton IPA débordaient sur PC/Windows).
- Guide (Lire le reste) : « Featurings », « Pauses en musique ». Phrase cachée intacte.
- Site 26.3 (commit 70dc76f, version 202612031830). Affiche promo-26v30 « Chacun sa couleur. » dans work/experience-integration seulement (pas de TikTok). Source `work/refonte-26/affiche/affiche-26-3.html` (export par un iframe caché dans l'onglet actif : un onglet en arrière-plan est bridé). Notes : `work/refonte-26/livraison-26.3/` (points.txt + notes.ps1 ; PowerShell 5 prend ’ pour une apostrophe de chaîne, d'où le fichier texte).
- Site republié (17b3557, version 202612031750) : plus de « null » écrit sur Applications quand GitHub ne répond pas, ni dans le menu « ⋯ » de l'Atelier (`replaceChildren` natif écrit null en texte, contrairement à `h()`).
- Windows 0.14.0 (v0.14.0, validation 47151238236 sur release/v26-3 ba654eb, promotion `.github/v26-3-release.json` run 47152891886, 193 fichiers). Android 0.7.0 (android-v0.7.0, compilation 47151238223, signé c56f1a5c…, versionCode 31, 34 morceaux, publication 47154092427).
- Testé dans le navigateur (horloge simulée : l'audio Archive.org ne se charge pas dans le panneau) : surlignage, côté droit en couleur, crédits colorés, décompte en formes (PC et téléphone), outil du Studio sans publier (pas de compte créateur dans le panneau). Non testé : publication réelle d'une attribution, vrais téléphones.
- Guide iPhone mis à jour pour iOS 26 (version 202612031900) : Partager est rangé dans le bouton « ⋯ » à côté de la barre d'adresse, et l'option « app web » (activée par défaut) doit rester activée. Ancienne méthode gardée pour les iOS plus anciens.
- Site 202612032030 : transitions des paroles adoucies (couleur des lettres et de la ligne en .9 s, lueur qui s'éteint en fondu, défilement 1,1 s décalé de 70 ms) ; boutons Pochette/Paroles/File et flèche de fermeture de nouveau cliquables en mode Paroles (la zone des paroles passait par-dessus : `.player[data-view=lyrics] .player-top/.p-foot` en z-index 3).
- À faire (demande d'Iloan) : intégrer ces deux correctifs du site 202612032030 dans les applis Windows et Android au prochain micro-patch (ex. 26.3.1).

## Livraison 26.4 (3 décembre 2026) — « Plus doux, plus net. »
- Chasse aux bugs de 2 h demandée par Iloan : 26 corrections, détaillées dans `work/refonte-26/CHASSE-26.4.md` (routeur qui recharge une fois si deux versions de fichiers se mélangent, `fr()` étendu : parenthèses, virgules, « · », « feat. » ; ponctuation collée au mot dans le lecteur ; erreurs de lecture affichées seulement si l'auditeur a demandé le son ; recherche sans ponctuation + « vol N » ; feuilles fermées à chaque changement de page ; raccourcis clavier ignorés quand une feuille est ouverte ; lecteur qui n'écrit plus le temps/la barre à chaque image ; le grand lecteur a sa propre étape d'historique (Retour le ferme seulement) ; téléphone à l'horizontale compact ; section « Sans compte » sur la page de connexion ; etc.).
- Inclut dans les applis les deux correctifs du site 202612032030 (paroles adoucies, boutons Pochette/Paroles/File cliquables) promis à Iloan.
- Site 202612032100 (commit 793a136). Windows 0.15.0 (v0.15.0, validation 47170416952 sur release/v26-4 793a136, promotion `.github/v26-4-release.json` run 47173232519, 193 fichiers). Android 0.8.0 (android-v0.8.0, compilation 47170423777, signé c56f1a5c…, versionCode 32, 34 morceaux, publication 47172325065). Les deux compilations ont été lancées à la main par l’API (workflow_dispatch) : le push de la nouvelle branche ne les déclenche pas. Applications affiche 0.15.0 et 0.8.0. Workflows v26-4-validation / v26-4-promote / android-26-4-build, branche release/v26-4. Notes : `work/refonte-26/livraison-26.4/`. Affiche promo-26v40 (source `work/refonte-26/affiche/affiche-26-4.html`) dans work/experience-integration seulement (pas de TikTok). Guide (Lire le reste) : « Chercher dans un volume », « Sans compte ».
- Titre « Generation õng back » corrigé en « Generation ong back » avec l’accord d’Iloan (serveur au_catalog published + draft, et collection-13v08.js ; le nom du fichier audio sur Archive.org reste inchangé). À voir : `will-change` sur les lignes proches des paroles à réessayer sur un vrai téléphone (pire dans le navigateur de test sans carte graphique).

## Livraison 26.5 (3 décembre 2026) — « Des pochettes vivantes. »
- Pochettes animées 3D vol. 1-3 (`pochette-animee-01..03.mp4`, mêmes noms, aussi dans work/experience-integration et work/github-sync-import) : script `C:\Users\User\Desktop\Avant-l-usine\pochettes-3d\animer.py` (OpenCV/NumPy dans `outils/cv-libs`, 1080 px, 30 i/s, 8 s, boucle vérifiée ; lettres détectées par la couleur du volume pour ne pas prendre la peau du front ; aucune lumière sur JuL).
- Android 0.9.0 : paroles sur l'écran de verrouillage et dans la notification (MediaSession + service `mediaPlayback`, `work/android-app/native/AuMedia*.java`, `v26/js/core/android-media.js`, chargé seulement dans l'appli Android). Non testé sur un vrai téléphone.
- Grand lecteur : « Voir la page du morceau » ouvrait le lecteur fermé sans changer de page (le popstate du lien était pris pour un Retour) → `openHash` dans `ui/shell.js`. Paroles : plus de lueur par lettre sur écran tactile (`@media (pointer:coarse)`), la lueur d'une lettre se peignait sur la précédente.
- Guide (Lire le reste) : « Paroles sur l’écran de verrouillage ».
- Site 202612032300 (commit 85488d6). Windows 0.16.0 (v0.16.0, validation 47212875697, promotion `.github/v26-5-release.json` run 47216374861, 194 fichiers). Android 0.9.0 (android-v0.9.0, compilation 47212884657, signé c56f1a5c…, versionCode 33, 35 morceaux, publication 47216374744). Compilations lancées par l'API. Affiche promo-26v50 (source `work/refonte-26/affiche/affiche-26-5.html`) dans work/experience-integration seulement (pas de TikTok). Branche essai/android-media supprimée.
- Tableau de bord privé (lecture seule, requêtes Supabase en direct) : https://claude.ai/artifact/BCSuLWQrWvPPNcLes3NrsF.

## Livraison 26.5.1 (4 décembre 2026) — « Qui chante quoi ? »
- Volume 3 : sur le serveur (au_catalog), les pistes 2 à 9 pointent vers « 2 - Révolution.mp3 »… alors que les fichiers Archive.org sont « 02 - … » (404, son jamais chargé). Corrigé côté site (`fixSrc` dans `v26/js/core/catalog.js`, remet le zéro). Les données serveur restent fausses : les corriger demande l'accord d'Iloan (écriture SQL). Volumes 1 et 2 vérifiés : les 118 adresses répondent.
- Featurings : encart « Qui chante quoi ? » en tête de l'onglet Paroles (`verses()` dans `pages/track.js`). Membres : `couplets(box, key, { single, propose })` envoie une proposition (au_sync submit seul, en attente) ; créateur : publication directe. Morceau non synchronisé : l'encart renvoie vers l'Atelier. Rétrocompatible : `fromLegacy()` convertit une ancienne synchronisation (lines/times/curves) au format studio_validate_19 (mot par mot si les courbes sont valides, sinon phrase par phrase), envoyée sans correction_of. Modération (Studio › Synchronisations) : nom et couleur de l'artiste devant chaque ligne.
- Paroles sur écran tactile : plus de background-clip:text ni de mots soulevés (`@media (pointer:coarse)` en fin de bloc 26.5 dans app.css) : taches restantes sur Android.
- Notification Android (`AuMediaCenter.java`) : phrase coupée en morceaux de ~26 signes affichés au rythme de la phrase (`piece`), « JuL  •  Vol. 3 » espacés (`SEP`, `shortAlbum`), plus de « Avant l’usine · Vol. N » en sous-texte.
- Site 202612042200 (4daebce). Windows 0.16.1 (validation 47426850906, promotion `.github/v26-5-1-release.json`). Android 0.9.1 (compilation 47426855778, signé c56f1a5c…, versionCode 34, 35 morceaux). Affiche promo-26v51 « Qui chante quoi ? » dans work/experience-integration seulement (pas de TikTok).
- Trophées : `au_trophy_collection_17v01` n'accepte d'exposer que les trophées de 2027 et après (`year>=2027`) ; ils ne sont décernés que par le résumé annuel (au_summary_generate_17v01, kind annual). La v26 n'a pas encore de bouton pour exposer. Le résumé (« Ouvrir ») affiche des données brutes (clés anglaises, identifiants) : à refaire.

## Livraison 26.5.2 (5 décembre 2026) — « Ton année en vidéo. »
- Vidéo « Mon année » : `v26/js/ui/wrapped.js` + bloc CSS « 26.5.2 » à la fin de `v26/css/app.css` (classes `.wr-*`, conteneur `container-type:size`, version compacte sous 640 px de haut). 4 styles (vinyle, neon, cassette, nuit) tirés par `styleFor(uid, année)` (même membre + même année = même style). Données : `au_stats_view_17v01` + moteur ; n°1 et top 5 classés au temps d'écoute (comme la page), lancements via `r.songPlays`. Fond sonore : n°1 à 30 % du morceau, fondu. Navigation : toucher droite/gauche, appui long = pause, flèches/Espace/Échap. Fin → `#/ma-musique/mon-annee`. Lancement auto une fois (`autoWrapped`, appelé dans main.js à la connexion ; clé `au26-wrapped-seen-<uid>-<année>` ; seulement dans les 60 jours après le 1er janvier) + bouton `.wr-launch` sur Mon année. « Partager l'image » : canvas 1080×1920 (navigator.share, sinon téléchargement ; appli Android : image affichée, appui long).
- Mon année (`pages/my-year.js`) : résumé en phrases (`readable`), trophées obtenus à exposer (au_trophy_collection exhibit) + progression de l'année par famille (facts.trophies).
- Atelier : « Dupliquer un passage » (menu ⋯ et ancienne barre) : sélection de texte libre, insertion avant une phrase ou à la fin ; phrases copiées à synchroniser.
- Serveur (accord d'Iloan) : migration `trophies_2026_exhibitable_26_5_2` (year>=2026) ; au_catalog vol. 3 adresses « 02 - … » corrigées (révision 14). summary-rules-17v01.js : publicEditionAllowed dès 2026.
- Notes de l'appli Android : `work/android-app/scripts/prepare-site.cjs` copiait histories-17v01.js depuis work/github-sync-import (figé à 20.0.4) → copie celui de work/experience-integration.
- Piège : les heredocs Bash + Python écrasent les `\r`/`\n` dans les chaînes JS (studio.js a été cassé une fois) : vérifier avec un import dans le navigateur.
- Site 202612050100 (dafb89d), vérifié en ligne. Windows 0.16.2 (v0.16.2, validation 47440725188, promotion `.github/v26-5-2-release.json` run 47441787281, 195 fichiers). Android 0.9.2 (android-v0.9.2, compilation 47440729623, signé c56f1a5c…, versionCode 35, 35 morceaux, publication 47442865630 ; notes de toutes les plateformes vérifiées dans l'APK). Branche release/v26-5-2, compilations lancées par l'API. Affiche promo-26v52 dans work/experience-integration seulement (pas de TikTok).

## Site republié (24 décembre 2026) — « Mon année » prête pour le 1er janvier (version 202612241310, site seulement)
- Bornes d'année et de mois à l'heure de Paris (`AU_SUMMARY_RULES.annualPeriod` / `parisMidnight`) dans `v26/js/ui/wrapped.js` et `v26/js/pages/my-year.js` : avec l'heure de l'appareil, le serveur refusait 2026 à l'est de Paris (« Période invalide »).
- Fin de la vidéo → `#/ma-musique/mon-annee?annee=<année>` ; en janvier-février le bouton propose l'année finie ; pas de vidéo automatique sous 60 s d'écoute ni après une fermeture ; reprise après passage en arrière-plan et musique relancée à la fin (ces deux points non testés).
- Serveur vérifié en lecture seule : cron `au_summary_tick_17v01` chaque minute, calcul annuel 1,2 s au pire (limite 8 s).
- À faire : reporter ces corrections dans les applis Windows et Android (copie embarquée du site). `au_summary_access_17v01` action `request` plante (texte + entier, il faut `||`) : inutilisée par la v26, correction SQL avec l'accord d'Iloan.

## Livraison 27.0 (24 décembre 2026) — « Comme du verre. »
- Cahier d'Iloan : `work/refonte-26/PATCH-27.0-cahier.md` (39 points, [~] = à confirmer sur un vrai appareil). Le design du lecteur est validé par Iloan : ne pas le changer.
- Site en ligne (355ca1e, version 202612241600). Windows 0.17.0 : validation 51590470385, promotion `.github/v27-0-release.json`. Android 0.10.0 (compilation 51590474020, signé c56f1a5c…, versionCode 36, 35 morceaux, workflow android-26-release). Signature faite depuis une session en ligne : APK aligné et assemblé dans le conteneur (`work/android-app/scripts/signature-distante/`), seules les deux empreintes v2/v3 signées sur le PC d'Iloan, la clé ne le quitte jamais.
- Serveur installé avec l'accord d'Iloan (migration `patch_27_0_lyrics_couplets_sync_archive_counts`) : `work/refonte-26/serveur-27.0/migration-27.0.sql` (au_lyrics_27, au_couplets_27, au_sync_archive_27, au_counts_27, avatars JPEG, liens Genius retirés). Test local : `test-local.sql`.
- Nouveaux modules : `v26/js/ui/motion.js` (toutes les animations, `holdButton`, `popMenu`, `progressButton`, `pourHeart`, onglet glissant dessiné par `.rail::before` avec --rl/--rr), `core/preview.js` (aperçu réel dans le vrai lecteur, `previewLyrics` + événement `lyrics`), `core/creator.js` (envoi direct du créateur), `core/paste.js` ([Refrain] x4), `pages/studio/sync-tools.js` (archive des synchronisations, chiffres du site).
- Effet verre : `data-glass` sur <html>, préférence `glass` (auto/on/off), automatique sur Apple (`isApple`). Jamais de filter ni backdrop-filter sur les lignes de paroles.
- Notes, versions et chaînes : `python3 work/refonte-26/livraison-27.0/preparer.py` (relançable, remplace les scripts PowerShell). Windows 0.17.0, Android 0.10.0 (versionCode 36), workflows v27-0, branche release/v27-0. Affiche promo-27v00 dans work/experience-integration seulement (pas de TikTok sans accord).
- Les corrections « Mon année » du 24 décembre sont incluses : les applis doivent sortir avant le 1er janvier 2027. La signature Android demande la clé, qui n'est que sur le PC d'Iloan.

## « Ajout spécial » (24 décembre 2026) — albums officiels (en ligne, version 202612241713)
- Dans les Patch Notes : titre « Ajout spécial », jamais de numéro de patch.
- Section Albums officiels : `v26/js/data/albums.js` (46 disques ; Deezer + MusicBrainz ; aucune adresse audio), `core/albums.js`, `ui/album.js`, `pages/albums.js`, `pages/album.js`, recherche, Accueil. Ne relier aucun son d'album officiel sans accord écrit du label ou de l'équipe de JuL (la mention « non commercial » d'une page Archive.org n'en est pas un).
- Studio › Albums officiels (répartition en CD : `sections`/`breaksOf` dans `core/albums.js` ; pochettes : `pages/studio/covers.js`) : image et version animée envoyées sans compression (50 Mo par fichier, 1 Go en tout avec l'offre Supabase gratuite) ou lien direct Archive.org. Serveur : `work/refonte-26/ajout-special/migration-pochettes-albums.sql` (installé avec l'accord d'Iloan, migration `ajout_special_album_covers_and_discs`).
- Corrections discrètes, hors notes publiques (demande d'Iloan) : chœurs longs qui ne débordent plus (`roomFor`/`openBacks` dans `ui/shell.js`), onglets et barre du bas qui se glissent au doigt ou à la souris (`slideStart` et suivantes dans `ui/motion.js`).
- Stockage Supabase vidé à la demande d'Iloan : anciennes versions de test iOS, morceaux de l'APK 0.3.3, vidéos promo (702 Mo → 0). Fonction `menage-stockage` désactivée, supprimable depuis le tableau de bord.
- Onglet « Officiel » (version 202612241852, site seulement) : six onglets dans la barre du bas (`TABS` dans `ui/shell.js`, « Musique » en bas = « Ma musique »), Volumes et albums officiels séparés. 46 disques : + collectifs (`type: collab`) et projets à l'ancienne (`type: old`, sans date ni durée, titres relevés sur le site Ovnizik, pochettes dans `v26/covers`). Écoute = lecteur officiel Deezer seulement (`deezerPlayer` dans `ui/album.js`, chargé au clic, champ `deezer`). 11 disques n'y sont pas. Site Ovnizik / Archive.org : pas une autorisation, ne rien relier.
- `albums.js` (page) : garder les boutons de filtre et changer `aria-selected` ; les recréer laisse la bulle de `motion.js` sur l'ancien. Applis : vérifier que le cadre Deezer s'affiche dans Windows/Android à leur prochaine version.
