# Chasse aux bugs du 27 décembre 2026 (site 202612270300)
Faite pendant la nuit, à la demande d'Iloan : lecture du code de la v26 + essais dans un vrai navigateur, comptes et serveur simulés. Site seulement, aucune écriture sur le serveur. Rien n'a été essayé sur un vrai téléphone.

## Favoris, playlists, compte
- `core/library.js` refait côté synchronisation : un changement pendant un envoi n'était jamais renvoyé ; un changement hors ligne était effacé à la connexion suivante ; deux appareils en même temps bloquaient tout enregistrement (aucun écran n'écoutait le conflit). Maintenant : dernière version connue gardée (`base`), fusion des deux côtés, renvoi au retour du réseau.
- Une seule donnée refusée par le serveur (musique importée en favori, nom de plus de 60 lettres, identifiant avec un point venu d'une sauvegarde) empêchait tout enregistrement : nettoyé avant l'envoi. Limites 50 playlists / 500 morceaux affichées.
- Événement `member` (la personne change) distinct de `account` (un détail du profil arrive) : les formulaires (profil, connexion, réglages, messages, Studio) ne s'effacent plus ; une page ouverte avant la reconnaissance du compte se redessine.
- Restaurer une sauvegarde : Ajouter / Remplacer / Annuler (fermer la fenêtre ajoutait quand même).

## Écoute
- Reprise de position appliquée au mauvais morceau ; Précédent sans effet au début d'une liste aléatoire.
- Paroles : une coupure de réseau n'est plus gardée comme « pas de paroles » (bouton Réessayer) ; paroles réservées aux membres rechargées après la connexion.
- Liens ZIP des volumes perdus après « Actualiser ».
- Statistiques (`core/stats.js`) : une mesure refusée faisait perdre tout le lot (réponse au Blind Test sans écouter) ; une coupure perdait tout.

## Musiques importées
- Pochettes MP3 reprises quel que soit l'encodage (seul UTF-8 marchait), infos des M4A lues, fichiers désynchronisés, plusieurs artistes. Mémoire des pochettes rendue après chaque modification.

## Pages
- « null » écrit à l'écran (profil sans bannière, connexion, volumes, membres, appareil, Studio) : `core/dom.js` filtre pour tout le site `append`, `prepend`, `replaceChildren`.
- Blind Test : extrait qui partait tout seul après « passer », bouton de lancement pas à jour, plantage avec 0 morceau.
- « Mon année » : ✕ et Échap pendant la préparation, reprise après « Partager l'image », résultats mélangés en changeant vite d'année.
- Messages : plus de retour en bas toutes les 15 s, brouillon gardé. Chronologie : la fenêtre ne se rouvre plus après l'enregistrement.
- Studio : outil ouvert conservé, heure des campagnes dupliquées, titres intacts dans la préparation d'albums, recherches et morceaux changés vite.
