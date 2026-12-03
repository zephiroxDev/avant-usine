# Chasse aux bugs du 3 décembre 2026 (18 h 24 → 20 h 24)

Méthode : aperçu local (port 8126), contrôle automatique `qa.js` sur 33 pages en 1366×800 puis 375 px, puis essais à la main (lecteur, recherche, playlists, favoris, Blind Test, file, partage, réglages, Atelier, musiques importées).

## Trouvés et corrigés
1. Routeur : erreur « Cannot read properties of null (reading 'replaceChildren') » quand un ancien fichier gardé en cache charge un deuxième routeur jamais démarré (versions mélangées après une mise à jour). → `router.js` recharge une fois le site (garde `au26-reload-mix`).
2. Page du morceau, paroles : espaces normales avant « ? ! : ; » (les paroles n'étaient pas passées par `fr()`), donc un « ? » pouvait tomber seul en début de ligne. → `track.js` applique `fr()`.
3. Lecteur, paroles : même problème, le « ? » formait un mot à part. → `shell.js` colle la ponctuation au mot d'avant par une espace fine insécable.
4. Accueil : « Ce morceau ne se charge pas » s'affichait au chargement du site sans rien avoir lancé (reprise silencieuse du dernier morceau). → `player.js` : une erreur ne s'affiche que si l'auditeur a demandé le son (`wanted`) ; après un échec, Lecture retente le chargement au lieu de dire « Appuie sur lecture ».
5. Bulles de message trop étroites (une phrase courte sur trois lignes) : `left:50%` ne laissait que la moitié de l'écran. → `.toast{width:max-content}`.
6. Recherche : deux croix dans le champ (celle du navigateur + celle du site). → croix du navigateur masquée.
7. Rangées d'onglets sur téléphone (Ma musique, Communauté…) : l'onglet choisi restait coupé au bord. → `router.js` le ramène au centre.
8. Blind Test sur téléphone : après une réponse, le résultat et « Morceau suivant » restaient sous l'écran. → défilement automatique.
9. Titres avec espaces dans les parenthèses (« ( bonus track ) »). → `fr()` les retire partout.
10. Réglages › Minuteur de sommeil : le choix (15 min, 30 min…) n'était pas mis en évidence. → `aria-pressed` selon `sleepState().pick`.
11. Lecteur, paroles : quand une phrase s'éteignait alors que ses dernières lettres étaient « en train de s'allumer » (lignes qui se chevauchent), ces lettres disparaissaient puis revenaient en fondu (trous dans la phrase). → `fillLine` les passe d'abord en allumées.
12. Fenêtres (feuilles) : une fenêtre ouverte restait affichée par-dessus la page suivante après un changement de page (ex. « Date de… » de la Chronologie au-dessus de Ma musique). → `overlay.js` ferme la feuille à chaque changement de page.
13. Titres « feat.Saiah » sans espace (musiques importées). → `fr()` ajoute l'espace.
14. Recherche : la ponctuation bloquait (« qu est » ne trouvait pas « Qu’est-c’tu… ») ; « vol 2 » mélangeait tous les titres contenant « 2 » avant ceux du Volume 2. → recherche sans ponctuation + « vol N / volume N » filtre le volume.
15. Connexion : le titre de l'onglet du navigateur restait « Se connecter » sur « Créer un compte » et « Mot de passe oublié ». → `account.js`.
16. Téléphone à l'horizontale : lecteur en mode Paroles avec seulement deux lignes visibles. → écrans peu hauts : paroles en 22 px, rangée ♡ + ⇪ masquée en mode Paroles.
17. Téléphone à l'horizontale : barre du haut + mini-lecteur + onglets prenaient plus de la moitié de l'écran. → barres compactes (onglets icône + texte sur une ligne).
18. Espaces avant les virgules dans les paroles (« si 2012 , ») sur la page du morceau. → `fr()`.
19. Un « · » pouvait commencer une ligne (« Avant l’usine / · Vol. 2 »). → espace insécable avant « · » dans `fr()`.
20. Clavier : dans l'Atelier, Espace (toucher) lançait aussi la musique du lecteur principal par-dessus (raccourci général du site). → `main.js` ignore les raccourcis quand une fenêtre est ouverte.
21. Lecteur : à chaque image (60 fois/s), le temps, la durée et la barre étaient réécrits même sans changement → recalcul de tout le lecteur (2 500+ lettres). Mesuré : 10 blocages de ~55 ms en 3 s à l'arrêt → 0. → `shell.js` n'écrit que ce qui change.
   Essai non retenu : `will-change` sur les lignes proches (×8 plus rapide sur le glissement seul, mais pire pendant la lecture dans le navigateur de test, sans carte graphique) — à réessayer sur un vrai téléphone.
   Info : le titre « Generation õng back » (Volume 2) a un caractère étrange « õ » dans le catalogue ; non modifié sans l'avis d'Iloan.
22. Volume à venir : la pastille « Bientôt » contenait le point de séparation (« · Bientôt »). → `.facts>.badge::before{content:none}`.
23. Changement de page : le retour en haut se faisait une fois la page chargée ; sur Applications (qui attend GitHub), quelqu'un qui avait commencé à lire était ramené en haut, et l'onglet affichait encore le titre de la page d'avant. → `router.js` remonte et remet le titre dès le changement.
24. Bouton/geste « Retour » avec le grand lecteur ouvert (site dans le navigateur) : fermait le lecteur ET changeait de page. → le lecteur ouvert a sa propre étape dans l'historique (`shell.js`) ; fermer par la flèche retire cette étape sans reconstruire la page. (L'appli Android avait déjà son propre bouton retour.)
25. Playlist renommée : le titre de l'onglet du navigateur gardait l'ancien nom. → `playlist.js`.
26. Sans compte, les Réglages (minuteur de sommeil, animations) et la Sauvegarde (favoris/playlists) n'étaient accessibles depuis aucune page, alors qu'ils marchent sans compte et que le Guide en parle. → section « Sans compte » sous le formulaire de connexion (`account.js`).
