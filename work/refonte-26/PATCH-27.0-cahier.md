# Patch 27.0 — cahier d'Iloan (24 décembre 2026)

État : [ ] à faire · [x] fait et testé dans le navigateur · [~] fait, à confirmer sur un vrai appareil · [S] demande un changement du serveur

## Lecteur et paroles
1. [~] Bonne pochette dans les commandes du système (écran verrouillé, Windows…) pour les musiques importées.
2. [x] Fin des paroles : elles disparaissent, il ne reste que le fond aux couleurs de la pochette.
3. [~] Transitions entre phrases plus douces, sans saccade (deux modes) ; brillance du surlignage moins agressive et étalée sur une plus longue distance.
4. [x] Décompte des passages sans paroles : autre design.
5. [x] Fin des paroles + instru restante : bouton « morceau suivant ».
6. [x] Backs : plus alignés ni visibles à l'avance ; fondu d'entrée 1 s avant, jeu, fondu de sortie ; deux modes.
7. [x] Bouton pour aller au volume du morceau en cours, titre mis en surbrillance à l'arrivée.

## Atelier
8. [x] Phrase par phrase : la phrase ne change plus de taille quand on arrive dessus.
9. [~] Bouton « pause » très visible, à maintenir : relâcher = fin de la pause ; pendant la pause les paroles deviennent grises (sans disparaître).
10. [~] Décompte de 3 s : pas de son avant la fin.
11. [x] Petite barre de progression pendant la synchronisation.
12. [x] Quitter en pleine synchronisation : choix d'enregistrer ou non.
13. [x] Retrouver ses brouillons (sans perdre ceux qui existent déjà).

## Couplets et featurings
14. [x] Attribution beaucoup plus simple ; musiques importées aussi ; proposable sur un morceau non synchronisé ; artiste non crédité / inconnu possible.

## Paroles et contributions
15. [x] « Le titre a déjà les paroles » bloque l'envoi d'une modification, et s'affiche même quand il n'y a pas de paroles.
16. [x] Coller des paroles avec [Refrain] x4, [Pré-couplet] x5 : répétition automatique + message.
17. [x] Retirer l'intégration Genius : paroles à la main ou par copier-coller seulement.
18. [x] Publier une explication : « Le service n'a pas pu répondre ».
19. [x] Compte créateur : tout ce qu'il envoie est approuvé et publié directement, message « (tu es le créateur, donc c'est déjà approuvé) ».

## Studio créateur
20. [x] Voir le rendu réel avant de valider (synchronisations et le reste).
21. [x] Supprimer la synchronisation d'un morceau en un bouton → archive des synchronisations supprimées.
22. [x] Une demande approuvée ou refusée disparaît de la liste.
23. [x] Onglet chiffres : morceaux, avec/sans paroles, synchronisés ou non, highlight / classique ; nombres du site toujours calculés en direct.

## Site
24. [x] Statistiques du résumé : elles sortent de l'écran et sont difficiles à comprendre.
25. [x] Ajouter l'appli télé partout où il faut (plateformes du résumé, etc.).
26. [~] Photo de profil : toujours « trop lourde ».
27. [~] Liquid Glass sur iPhone, Mac et iPad (question à l'entrée si l'appareil n'est pas détectable).
28. [x] Supprimer partout « Avant les albums, déjà tout un univers. 118 morceaux… » sans rien à la place.
29. [x] Bouton Actualiser sur les pages qui peuvent changer.
30. [x] Musiques importées : séparer un morceau d'un album, sans la mention « sans album ».

## Animations (deux listes copiées de TikTok)
31. [x] Maintenir pour confirmer (suppressions).
32. [x] Bouton magnétique (souris).
33. [x] Onglet glissant, interrupteur élastique.
34. [x] Chargement qui passe le relais au contenu.
35. [x] Bouton qui devient une barre de progression puis revient.
36. [x] Menu qui sort du bouton touché.
37. [x] Recherche qui se déplie depuis la loupe.
38. [x] Inclinaison selon la vitesse de la souris.
39. [x] Cœur liquide des favoris.

À savoir : les points 14, 15, 17, 20 à 23 et 26 ne marchent en ligne qu'une fois `serveur-27.0/migration-27.0.sql` installée (accord d'Iloan). L'appli télé est nommée dans les statistiques, mais son code n'est pas dans ce dépôt.
