PATCH 26.2 — Liens, téléchargements, Atelier, pochettes Local et gestion anticipée des volumes

Objectif général

Préparer et réaliser la mise à jour Patch 26.2 d’Avant l’usine en respectant toutes les fonctionnalités existantes.

Avant toute modification, analyser le fonctionnement actuel du site et des applications afin de comprendre précisément l’origine des problèmes et de ne pas provoquer de régressions.

Ne supprimer, ne remplacer et ne dégrader aucune fonctionnalité existante qui n’est pas directement concernée par les demandes ci-dessous.

⸻

0. Versions et plateformes concernées

0.1. Organisation actuelle des plateformes

Avant l’implémentation, tenir compte de l’organisation actuelle d’Avant l’usine.

iPhone / iOS

Il n’existe plus d’application iOS dédiée.

L’accès à Avant l’usine sur iPhone se fait désormais par le site web, que l’utilisateur peut installer sur son écran d’accueil.

Il faut donc traiter cette version comme une application web installée (PWA ou fonctionnement équivalent), et non comme une ancienne application iOS native.

Vérifier particulièrement :

* Le fonctionnement depuis Safari.
* Le fonctionnement depuis l’icône installée sur l’écran d’accueil.
* La navigation entre les pages.
* L’ouverture des liens externes.
* La conservation des données après fermeture et réouverture.
* Le comportement des lecteurs audio et des fichiers importés.

Android

L’application Android est de nouveau disponible.

Elle doit être pleinement prise en compte dans le Patch 26.2.

Ne plus considérer Android comme une plateforme exclue par défaut. Vérifier les fonctionnalités réellement accessibles dans l’application et les intégrer lorsqu’elles sont compatibles avec son fonctionnement actuel.

Windows

L’application Windows reste organisée comme actuellement.

Le site est entièrement accessible depuis l’application Windows. Il faut donc conserver cette compatibilité et vérifier que les nouvelles fonctionnalités sont utilisables depuis l’application, comme depuis le site web.

0.2. Versions à mettre à jour

* Site web : version 26.2.
* Application Windows : passer à la version suivante par rapport à la version actuellement installée.
* Application Android : passer à la version suivante par rapport à la version actuellement installée.
* iPhone : mettre à jour le site installé sur l’écran d’accueil, sans créer ni prévoir une application iOS native.
* Mettre à jour les numéros de version affichés sur les plateformes concernées.
* Mettre à jour les notes de mise à jour propres à chaque plateforme.

0.3. Répartition des fonctionnalités

Fonctionnalité\tSite web / iPhone\tAndroid\tWindows
Liens cliquables dans la communauté\tOui\tOui\tOui
Téléchargement individuel depuis Partager\tOui\tÀ vérifier et intégrer si accessible\tOui
Analyse et amélioration de l’Atelier\tOui\tOui\tOui
Correction des pochettes Local\tOui\tOui\tOui
Propositions de correction des informations\tOui\tOui\tOui
Préparation anticipée des volumes\tOui\tOui\tOui
Révélations progressives programmées\tOui\tOui\tOui

Aucune fonctionnalité ne doit être exclue d’une plateforme sans avoir vérifié son fonctionnement et les éventuelles limitations techniques.

Important : les tests doivent porter sur les trois environnements actuels. Ne pas effectuer de tests sur une ancienne application iOS native qui n’existe plus.

⸻

1. Rendre les liens de la communauté cliquables

Problème constaté

Lorsqu’un utilisateur publie un lien dans un commentaire, un message ou un autre espace communautaire, celui-ci n’est actuellement pas toujours cliquable.

Cela concerne les liens publiés par les utilisateurs, et non les liens officiels déjà présents sur le site.

Comportement attendu

Rendre les liens cliquables partout où les utilisateurs peuvent écrire du contenu communautaire :

* Commentaires.
* Messages.
* Profils.
* Propositions.
* Publications.
* Autres espaces de texte public ou communautaire.

Identifier et répertorier précisément tous les emplacements concernés afin de ne pas en oublier.

Avertissement avant ouverture

Lorsqu’un utilisateur clique sur un lien externe, afficher une fenêtre de confirmation avant de quitter Avant l’usine.

Texte à afficher :

« Attention, tu vas quitter Avant l’usine pour un site externe. Rien ne garantit que ce site soit sûr. »

Afficher également l’adresse complète de destination.

Deux boutons doivent être disponibles :

* Continuer : ouvre le lien externe.
* Annuler : ferme la fenêtre sans quitter Avant l’usine.

Les liens internes et les liens officiels d’Avant l’usine ne doivent pas déclencher cet avertissement.

Sécurité

* Seuls les liens commençant par http:// ou https:// doivent devenir cliquables.
* Les autres protocoles, notamment javascript:, data: et les protocoles non autorisés, doivent rester du texte ordinaire.
* Protéger systématiquement les contenus publiés contre les injections HTML et JavaScript.
* Ne jamais permettre à un lien ou à un contenu utilisateur d’exécuter du code.
* Les liens externes doivent utiliser les protections adaptées, notamment rel="noopener noreferrer nofollow ugc".

Cas particulier : iPhone et écran d’accueil

Lorsqu’un utilisateur ouvre Avant l’usine depuis l’icône installée sur son écran d’accueil, les liens externes doivent s’ouvrir dans le navigateur du téléphone, notamment Safari.

Ils ne doivent pas s’ouvrir dans la fenêtre de l’application web si cela empêche l’utilisateur de revenir correctement en arrière.

Vérifier également le comportement dans l’application Android et dans l’application Windows.

⸻

2. Télécharger un seul morceau depuis le bouton Partager

Objectif

Ajouter une possibilité de télécharger individuellement un morceau depuis son bouton Partager, sans devoir télécharger un volume entier.

Cette fonctionnalité ne doit pas modifier le fonctionnement actuel de l’option « Emporter un volume ».

Fonctionnement attendu

Ajouter une nouvelle option dans le menu Partager :

Télécharger ce morceau

Avant le téléchargement, proposer les fichiers complémentaires disponibles :

* Paroles au format .txt, si elles existent.
* Fichier de synchronisation validé au format .lrc, s’il existe.

Chaque élément doit être sélectionnable indépendamment.

Si un fichier complémentaire n’existe pas, ne pas proposer une option inutilisable. Il est également possible de l’afficher désactivée avec une courte explication.

Format des téléchargements

Le fichier audio doit conserver les mêmes informations de métadonnées que les fichiers audio présents dans les ZIP de l’option « Emporter un volume » :

* Titre du morceau.
* Artiste.
* Pochette.

Deux situations :

Audio uniquement :

* Télécharger directement un seul fichier audio.

Audio avec fichiers complémentaires :

* Créer une petite archive ZIP contenant uniquement le morceau et les fichiers sélectionnés.
* Utiliser un nom explicite, par exemple Jul - Titre du morceau.zip.

Sur iPhone, si cela améliore l’expérience, étudier la possibilité d’utiliser la feuille de partage native du système.

Conditions d’accès

* Un utilisateur connecté peut télécharger le morceau.
* Un visiteur non connecté peut voir l’option, mais doit être invité à se connecter avant de poursuivre.
* Vérifier que le catalogue et le système de compte permettent bien cette opération sur Android.
* Si la fonctionnalité est accessible sur Android, l’intégrer sans dégrader les autres fonctionnalités.
* Ne pas modifier le fonctionnement actuel de « Emporter un volume ».

⸻

3. Atelier : analyser et proposer une amélioration avant de coder

Problème constaté

Le nouveau système de synchronisation de l’Atelier est actuellement difficile à utiliser.

Les deux modes sont concernés :

* Le mode classique, avec synchronisation phrase par phrase.
* Le mode surlignage.

Plusieurs difficultés ont été constatées :

* Le geste consistant à garder le doigt appuyé puis à glisser pour passer à la phrase suivante est difficile à effectuer.
* Le rythme est trop rapide.
* L’utilisateur n’a pas suffisamment de temps pour suivre correctement la musique.
* L’interface et les manipulations ne sont pas suffisamment intuitives.
* Un nouvel utilisateur risque de ne pas comprendre comment utiliser l’Atelier sans explication extérieure.

Consigne impérative : ne pas coder immédiatement

Pour cette partie, ne modifier aucun code de l’Atelier dans un premier temps.

Commencer par analyser précisément les difficultés rencontrées sur téléphone et sur PC, dans les deux modes.

Ensuite, proposer une version améliorée de l’interface et du fonctionnement.

La proposition devra comprendre :

1. Une explication courte des problèmes identifiés.
2. Les améliorations recommandées.
3. Une maquette visuelle HTML permettant de prévisualiser le nouvel Atelier.
4. Une explication du fonctionnement de cette nouvelle interface.

Attendre mon accord explicite avant de commencer à coder ou à modifier l’Atelier.

Pistes d’amélioration à étudier

Ces idées sont des pistes à analyser, pas des obligations si une solution plus simple existe.

* Ajouter un tutoriel intégré lors de la première utilisation.
* Permettre de régler une vitesse beaucoup plus lente, par exemple ×0,25.
* Faciliter le retour à une phrase précédente.
* Permettre de refaire une phrase sans devoir recommencer toute la chanson.
* En mode classique, étudier la possibilité d’utiliser un grand bouton tactile pour valider chaque phrase.
* Rendre le geste d’appui prolongé et de glissement facultatif ou le remplacer par une manipulation plus simple.
* Ajouter un mode d’entraînement qui ne soumet pas automatiquement le travail.

Fonctionnalités à préserver

Ne pas supprimer :

* Le mode classique.
* Le mode surlignage.
* Le processus de soumission.
* La validation par le Studio.
* La publication de la synchronisation.
* La génération et l’utilisation des fichiers LRC.

L’objectif est de rendre l’Atelier beaucoup plus simple à comprendre et à utiliser, sans supprimer les possibilités actuelles.

⸻

4. Corriger l’importation des pochettes dans Local

Problème constaté

Lorsqu’un utilisateur importe sa propre musique dans la section Local, l’importation de la pochette ne fonctionne plus correctement.

Cela concerne les pochettes fixes et animées. Dans certains cas, aucune pochette ne s’affiche après l’importation.

Analyse préalable

Trouver précisément la cause du problème.

Vérifier en priorité si le dysfonctionnement est lié aux modifications apportées dans la version 26.1, notamment :

* La suppression de la limite de 60 Mo.
* Les changements concernant le chargement et la conservation des fichiers en mémoire.
* Les éventuelles modifications apportées au traitement des fichiers importés.

Ne pas appliquer un correctif approximatif : identifier d’abord la cause réelle.

Résultat attendu

Les pochettes fixes et animées doivent être correctement importées et affichées dans toute la section Local, notamment :

* Dans la liste des morceaux.
* Dans le lecteur.
* Dans les interfaces où la pochette du morceau est utilisée.
* Après fermeture puis réouverture du site ou de l’application.

Les pochettes doivent également rester correctement associées à leur morceau.

Formats à tester

Tester notamment :

* JPG.
* PNG.
* WEBP.
* GIF.
* MP4.
* MOV.
* WEBM.

Tester des fichiers légers et lourds, y compris des pochettes animées en 4K.

Vérifier également :

* L’export ZIP des morceaux Local.
* Les effets visuels qui récupèrent les couleurs de la pochette.
* La persistance des pochettes après redémarrage.
* L’affichage dans toutes les interfaces concernées.

Plateformes à vérifier

* Site web sur PC.
* Safari sur iPhone.
* Site installé sur l’écran d’accueil de l’iPhone.
* Application Android.
* Application Windows.

⸻

5. Proposer des corrections des informations d’un morceau

Objectif

Permettre à n’importe quel utilisateur de proposer une correction des informations d’un morceau, même s’il n’en est pas le créateur.

Nouvelle interface

Sur la page d’informations du morceau actuellement écouté, ajouter un deuxième bouton directement sous le bouton existant « Proposer une date ».

Nouveau bouton :

Modifier les infos

Ce bouton doit être accessible à tous les utilisateurs.

Informations modifiables

L’utilisateur doit pouvoir proposer une correction concernant :

Titre du morceau

Exemples :

* Corriger une faute de frappe.
* Corriger un titre incorrect.
* Proposer un titre qui correspond mieux aux informations officielles.

Featurings et crédits

Exemples :

* Ajouter un featuring manquant.
* Supprimer un featuring incorrect.
* Corriger le nom d’un artiste.
* Corriger une information concernant les crédits ou les artistes associés au morceau.

L’interface doit permettre de comprendre clairement quelle information est actuellement affichée et quelle information est proposée à sa place.

Gestion dans Creator Studio

Dans Creator Studio, dans la section existante « En attente de ta décision », ajouter une catégorie spécifique aux propositions de modification des informations des morceaux.

Pour chaque proposition, afficher :

* Le morceau concerné.
* Le type de modification.
* L’information originale.
* L’information proposée.
* L’utilisateur à l’origine de la proposition, si cette information est déjà disponible dans le système.

Le créateur doit pouvoir :

* Accepter la modification.
* Refuser la modification.

Règle fondamentale

Aucune proposition ne doit modifier automatiquement les informations du morceau.

Le créateur conserve toujours la décision finale.

Une modification n’est appliquée qu’après son acceptation explicite.

⸻

6. Préparation anticipée des volumes et révélations progressives

Objectif général

Ajouter un système permettant aux créateurs de préparer leurs futurs volumes à l’avance, même lorsque leur sortie officielle est encore lointaine.

Le système doit également permettre de révéler progressivement le contenu d’un volume avant sa sortie.

Le créateur doit conserver un contrôle total sur les informations visibles publiquement et sur leur calendrier de publication.

6.1. Affichage public d’un volume pas encore sorti

Lorsqu’un visiteur consulte un volume qui n’est pas encore sorti, il doit pouvoir :

* Voir sa pochette en couleur.
* Ouvrir sa page.
* Comprendre qu’il s’agit d’un volume en préparation.

Afficher le message suivant :

« Rien n’est encore prêt pour ce volume. Aucune date de sortie n’est prévue pour le moment. »

Ajouter immédiatement après ce message la précision suivante :

« (Si une date de sortie a déjà été définie par le créateur, vous pouvez la retrouver en bas de cette page.) »

Affichage de la date de sortie programmée

Si le créateur a déjà défini une date de sortie dans Creator Studio, cette date doit être affichée publiquement en bas de la page du volume.

Cela doit fonctionner même si :

* Aucun morceau n’est encore prêt.
* Aucun titre n’a encore été révélé.
* La tracklist est encore entièrement secrète.
* Le volume est toujours en préparation.

La date de sortie doit être récupérée depuis la programmation enregistrée par le créateur.

Si aucune date de sortie n’a été définie, ne pas afficher de date en bas de page.

Ne jamais afficher une date inventée ou une ancienne date qui ne correspond plus à la programmation actuelle.

Si le créateur modifie ou annule la date dans Creator Studio, l’affichage public doit être mis à jour en conséquence.

Le message et la date doivent donc être indépendants : le message explique que le volume n’est pas encore prêt, tandis que la date affichée en bas indique éventuellement quand sa sortie est prévue.

Ce message concerne l’affichage public.

Le créateur connecté à son compte Creator doit, lui, disposer d’une interface spéciale de préparation et de gestion du volume.

6.2. Préparer toute la tracklist en privé

Dans Creator Studio, permettre au créateur de préparer à l’avance l’intégralité de la tracklist d’un futur volume.

Exemple : pour un volume de 39 morceaux, le créateur doit pouvoir créer et préparer les 39 emplacements avant la sortie.

Il doit pouvoir renseigner les informations de chaque morceau sans que celles-ci soient automatiquement visibles par le public.

Le système doit distinguer :

* Les emplacements de morceaux.
* Le nombre total de morceaux.
* Les titres des morceaux.
* Les dates de révélation.
* Les dates de disponibilité audio.
* La date de sortie officielle du volume.

Ces éléments doivent pouvoir être gérés indépendamment.

6.3. Révélation progressive des morceaux

Permettre au créateur de choisir, pour chaque morceau, l’une des possibilités suivantes :

* Révéler le titre immédiatement.
* Programmer la révélation à une date et une heure précises.
* Modifier une révélation programmée.
* Annuler une révélation programmée.
* Garder le titre secret jusqu’à la sortie officielle du volume.

Le créateur doit pouvoir révéler un morceau sans révéler les titres des autres morceaux.

Il doit également pouvoir choisir indépendamment quand le nombre total de morceaux devient visible.

Exemple :

* Le public découvre d’abord qu’un volume est en préparation.
* Le nombre total de morceaux peut être révélé plusieurs jours plus tard.
* Certains titres peuvent être révélés individuellement.
* D’autres peuvent rester secrets jusqu’à la sortie officielle.

Le système doit permettre une campagne de révélations progressive sur plusieurs jours ou plusieurs semaines.

6.4. Affichage public des morceaux non révélés

Tant qu’un titre n’a pas été révélé, afficher dans la tracklist publique :

UNRELEASED

Le numéro du morceau doit rester visible.

Exemple :

* 01 — UNRELEASED
* 02 — UNRELEASED
* 03 — Titre révélé
* 04 — UNRELEASED

Lorsque le créateur révèle le titre, le texte UNRELEASED doit être automatiquement remplacé par le véritable titre.

Le titre secret ne doit jamais être visible avant sa date de révélation.

6.5. Easter egg sur les morceaux UNRELEASED

Ajouter un easter egg :

Lorsqu’un visiteur clique sur un morceau affiché comme UNRELEASED dans la tracklist publique, il est redirigé vers le Rickroll de Rick Astley :

Never Gonna Give You Up

Cette redirection concerne uniquement les visiteurs qui cliquent sur un morceau encore secret depuis la page publique du volume.

Le créateur connecté à Creator Studio doit conserver un accès normal à ses propres morceaux secrets afin de pouvoir les modifier et les préparer.

Cette fonctionnalité ne doit en aucun cas révéler :

* Le véritable titre.
* Le fichier audio.
* Les informations privées du morceau.
* Les métadonnées confidentielles.

6.6. Deux modes de préparation

Le système doit permettre deux utilisations distinctes.

Mode A — Révélations progressives

Le créateur prépare son volume et choisit progressivement ce qui devient public :

* Révélation du nombre total de morceaux.
* Révélation individuelle des titres.
* Conservation de certains titres secrets jusqu’à la sortie.
* Programmation de différentes dates de révélation.

Mode B — Préparation entièrement privée

Le créateur prépare tous les morceaux à l’avance, mais ne révèle rien au public.

Dans ce mode :

* La tracklist reste entièrement privée.
* Le nombre total de morceaux reste masqué.
* Les titres restent secrets.
* Le créateur peut préparer les informations et les fichiers de chaque morceau.
* Il peut ensuite programmer directement la sortie complète du volume.

Les deux modes doivent pouvoir être utilisés sans obliger le créateur à publier progressivement les informations.

6.7. Gestion de la disponibilité audio morceau par morceau

Lors de la préparation des informations d’un morceau dans Creator Studio, ajouter une option permettant au créateur d’indiquer si l’audio est déjà prêt.

Deux choix :

* Non, l’audio n’est pas encore prêt.
* Oui, l’audio est déjà prêt.

Ce choix doit être indépendant pour chaque morceau.

Si l’audio n’est pas encore prêt

Le créateur peut quand même programmer la révélation du titre.

À la date prévue :

* Le titre devient public.
* Le morceau apparaît normalement dans la tracklist.
* Le morceau reste indisponible à l’écoute.
* Aucun lecteur audio fonctionnel ne doit être proposé pour ce morceau.

Afficher le message suivant :

« Ce morceau n’est pas encore disponible. Il sera accessible lors de la sortie complète du volume. »

Le morceau doit rester indisponible jusqu’à ce que l’audio soit effectivement disponible, selon le calendrier prévu.

Si l’audio est déjà prêt

Le créateur doit pouvoir associer le lien Archive.org correspondant au morceau.

Le lien doit être vérifié avant de considérer le morceau comme prêt.

À la date de révélation programmée :

* Le titre devient public.
* Le morceau apparaît dans la tracklist.
* Le lecteur audio devient immédiatement utilisable.
* La lecture utilise le lien Archive.org associé au morceau.

La disponibilité audio doit être gérée indépendamment pour chaque titre.

La révélation d’un morceau ne doit jamais révéler automatiquement les autres morceaux.

6.8. Utilisation d’Archive.org pour les fichiers audio

Important : Avant l’usine ne possède pas de serveur de stockage audio interne. Le fonctionnement actuel repose déjà sur Archive.org. Il faut impérativement conserver cette architecture.

Ne pas créer un nouveau système de stockage audio interne.

Lorsque le créateur sélectionne « Oui, l’audio est déjà prêt », afficher un champ obligatoire lui permettant de coller le lien Archive.org du morceau.

Le fonctionnement attendu :

1. Le créateur colle le lien Archive.org.
2. Le site vérifie que le lien est accessible et exploitable par le système de lecture existant.
3. Le lien est associé au morceau concerné.
4. Le système conserve cette association après fermeture et réouverture du site ou de l’application.
5. À la date de révélation, le lecteur utilise directement le lien Archive.org selon le mécanisme de lecture déjà en place.

Ne pas télécharger une deuxième copie du fichier sur les serveurs d’Avant l’usine.

Ne pas créer de stockage audio parallèle.

Si le lien est invalide, supprimé ou inaccessible :

* Ne pas considérer le morceau comme prêt.
* Ne pas publier une disponibilité audio qui ne fonctionne pas.
* Afficher une erreur compréhensible au créateur.
* Lui permettre de corriger le lien.

Préserver autant que possible le système Archive.org actuellement utilisé par les morceaux déjà publiés.

6.9. Programmation de la sortie complète du volume

Permettre au créateur de définir à l’avance une date et une heure de sortie officielle pour son volume.

À cette date :

* Le volume devient officiellement disponible.
* La tracklist complète est révélée.
* Tous les titres encore masqués deviennent visibles.
* Les morceaux dont l’audio est prêt deviennent écoutables.
* Les morceaux dont l’audio n’est pas encore disponible restent indisponibles jusqu’à ce que leur audio soit effectivement fourni et associé.

La date de sortie officielle du volume doit rester indépendante des révélations individuelles.

La révélation anticipée d’un morceau ne doit donc pas modifier la date officielle de sortie du volume.

La date programmée doit également être celle qui apparaît en bas de la page publique du volume, conformément à la section 6.1.

6.10. Sauvegarde automatique et persistance sur toutes les plateformes

Toutes les informations préparées dans Creator Studio doivent être sauvegardées automatiquement.

Cela concerne notamment :

* Les emplacements de morceaux.
* Les titres.
* Les informations des morceaux.
* Les liens Archive.org.
* L’état de préparation audio.
* Les dates de révélation.
* Les programmations.
* La date de sortie officielle.
* Les choix de visibilité.

La sauvegarde doit fonctionner de manière cohérente sur le site web, l’application Android, l’application Windows et le site installé sur l’écran d’accueil de l’iPhone.

Après fermeture puis réouverture :

* Le créateur doit retrouver tous ses volumes en préparation.
* Les titres et informations déjà saisis doivent être conservés.
* Les liens Archive.org doivent toujours être associés aux bons morceaux.
* Les programmations doivent être conservées.
* Les réglages de visibilité doivent rester identiques.
* Aucune donnée ne doit disparaître simplement parce que l’utilisateur a fermé l’application.

Les données doivent être correctement synchronisées avec le compte du créateur, et non dépendre uniquement de la mémoire temporaire du navigateur ou de l’application.

Le créateur doit pouvoir commencer à préparer un volume sur une plateforme et retrouver son travail sur une autre après connexion au même compte.

6.11. Confidentialité et sécurité des informations non révélées

C’est un point essentiel.

Les titres secrets et les informations privées des morceaux ne doivent pas être simplement masqués visuellement.

Ils doivent rester protégés côté serveur.

Un visiteur ne doit pas pouvoir récupérer un titre non révélé en inspectant :

* Les requêtes réseau.
* Les réponses de l’API.
* Le code HTML.
* Les données JavaScript.
* Les données publiques du volume.
* Les autres ressources accessibles depuis le navigateur.

Tant qu’une révélation n’a pas eu lieu, le véritable titre ne doit pas être transmis au client public.

Même principe pour les liens audio et les informations confidentielles.

Les dates et heures de révélation doivent respecter les fuseaux horaires et être traitées de manière cohérente afin d’éviter les publications prématurées ou retardées.

⸻

7. Consignes générales de développement

Préservation de l’existant

* Préserver toutes les fonctionnalités déjà présentes.
* Ne pas supprimer les fonctionnalités qui ne sont pas directement concernées.
* Ne pas casser les synchronisations existantes.
* Préserver les brouillons.
* Préserver les morceaux importés par les utilisateurs.
* Préserver les données des comptes et des créateurs.
* Ne pas modifier le fonctionnement d’Archive.org déjà en place.
* Ne pas modifier le fonctionnement de « Emporter un volume ».

Cohérence entre les plateformes

Les fonctionnalités ajoutées doivent rester cohérentes entre les différents environnements.

Une action effectuée depuis le site web doit être retrouvée depuis Android ou Windows lorsque l’utilisateur utilise le même compte.

De la même manière, une modification effectuée dans l’application Android ou Windows doit être correctement synchronisée avec le site web.

Ne pas créer des systèmes de sauvegarde séparés qui entraîneraient des différences entre les plateformes.

Pour iPhone, tenir compte du fonctionnement particulier du site installé sur l’écran d’accueil.

Interface et ergonomie

* Respecter la direction artistique actuelle d’Avant l’usine.
* Appliquer le DA actuel aux nouvelles fenêtres, interfaces et avertissements.
* Garder une cohérence visuelle avec le reste du site.
* Adapter les nouvelles interfaces aux écrans mobiles.
* Prévoir des boutons suffisamment grands et espacés.
* Éviter les chevauchements, les textes coupés et les éléments difficiles à toucher.
* Vérifier que les nouvelles interfaces restent utilisables sur PC et téléphone.

Analyse avant modification

Si une demande présente une difficulté technique, une contradiction avec l’architecture existante ou un risque de régression :

1. Identifier précisément le problème.
2. Expliquer pourquoi il se produit.
3. Présenter la solution recommandée.
4. Signaler les éventuelles conséquences.
5. Attendre mon accord lorsqu’une décision importante est nécessaire.

Ne pas contourner silencieusement une demande et ne pas remplacer une fonctionnalité par une autre sans explication.

⸻

8. Ordre de travail et validation

Étape 1 — Analyse de l’existant

Avant de commencer :

* Examiner l’architecture actuelle.
* Identifier les fichiers et composants concernés.
* Vérifier le fonctionnement actuel des liens communautaires.
* Examiner le système de téléchargement existant.
* Analyser l’Atelier sans le modifier.
* Identifier la cause du problème des pochettes Local.
* Examiner le fonctionnement de Creator Studio.
* Comprendre le système de lecture Archive.org.
* Examiner les possibilités actuelles de gestion des volumes et des tracklists.
* Vérifier les différences entre le site web, Android et Windows.
* Vérifier le fonctionnement du site installé sur l’écran d’accueil de l’iPhone.

Ne pas commencer par réécrire des systèmes qui fonctionnent déjà.

Étape 2 — Présentation de la proposition pour l’Atelier

Présenter la maquette HTML et les explications demandées.

Attendre mon accord explicite avant de coder cette partie.

Les autres fonctionnalités peuvent être préparées indépendamment, sans modifier l’Atelier avant validation.

Étape 3 — Développement

Développer les fonctionnalités validées en respectant les exigences de chaque section.

Faire particulièrement attention à :

* La sécurité des liens externes.
* La persistance des pochettes Local.
* La gestion des comptes pour les téléchargements.
* La validation manuelle des corrections d’informations.
* La confidentialité des titres non révélés.
* La programmation des révélations.
* La disponibilité audio indépendante de chaque morceau.
* La conservation du fonctionnement Archive.org.
* La synchronisation des données entre les plateformes.
* La sauvegarde après fermeture et réouverture des applications.

Étape 4 — Tests et vérifications

Effectuer des tests sur tous les environnements concernés.

iPhone / site installé sur l’écran d’accueil

Vérifier :

* L’ouverture des liens externes dans Safari.
* Le retour correct vers Avant l’usine.
* Les téléchargements et l’ouverture des fichiers.
* L’importation et l’affichage des pochettes.
* La sauvegarde des données.
* La persistance après fermeture et réouverture.
* Le fonctionnement de Creator Studio et des programmations.
* L’affichage de la date de sortie programmée en bas de la page du volume.

Android

Vérifier :

* L’accès aux fonctionnalités du site dans l’application.
* Le fonctionnement des liens externes.
* Les téléchargements si accessibles.
* L’importation des pochettes.
* La sauvegarde des données.
* La persistance après fermeture et réouverture.
* La synchronisation avec les autres plateformes.
* La gestion des volumes et les révélations programmées.
* L’affichage de la date de sortie programmée en bas de la page du volume.

Windows

Vérifier :

* L’accès complet au site depuis l’application.
* Le fonctionnement des liens externes.
* Les téléchargements.
* L’importation des pochettes.
* La sauvegarde des données.
* La persistance après fermeture et réouverture.
* La gestion des volumes et les révélations programmées.
* L’affichage de la date de sortie programmée en bas de la page du volume.

Tests communs

Vérifier notamment :

* Les téléchargements avec et sans fichiers complémentaires.
* L’importation des pochettes fixes et animées.
* La persistance des données après redémarrage.
* Les propositions de correction et leur validation dans Creator Studio.
* La préparation privée des volumes.
* Les révélations individuelles.
* Les programmations de dates et heures.
* Le remplacement automatique de UNRELEASED par le titre réel.
* Le comportement de l’easter egg.
* La protection des titres secrets dans les requêtes réseau.
* La lecture des morceaux hébergés sur Archive.org.
* La disponibilité des morceaux dont l’audio est prêt ou non prêt.
* La sortie complète programmée d’un volume.
* La synchronisation des données entre les différentes plateformes.
* L’affichage correct de la date programmée, même lorsque la tracklist est entièrement secrète.
* La disparition ou la mise à jour de la date publique lorsque le créateur modifie ou annule sa programmation.

Étape 5 — Rapport final

À la fin, fournir un rapport précis comprenant :

1. Les modifications réalisées.
2. Les fonctionnalités corrigées.
3. Les fonctionnalités ajoutées.
4. Les tests effectués.
5. Les plateformes testées.
6. Les éventuels problèmes encore présents.
7. Les éventuelles limitations techniques.
8. Les risques de régression identifiés.
9. Les points nécessitant encore une vérification manuelle.

Ajouter une liste de vérification manuelle spécifique pour iPhone, Android et Windows.

Ne jamais déclarer une fonctionnalité testée ou fonctionnelle si elle n’a pas réellement été vérifiée.

⸻

Consigne finale

Le Patch 26.2 doit améliorer Avant l’usine sans dégrader ce qui existe déjà.

La priorité est de comprendre l’architecture actuelle, de corriger proprement les problèmes et de développer les nouvelles fonctionnalités de manière cohérente.

L’organisation des plateformes doit impérativement être respectée :

* iPhone : site web installé sur l’écran d’accueil, sans application iOS native.
* Android : application de nouveau disponible et à prendre en charge.
* Windows : application actuelle avec accès complet au site.

Les données doivent être sauvegardées et retrouvées après fermeture et réouverture, avec une synchronisation cohérente entre les plateformes.

L’Atelier constitue une exception : aucune modification de son code avant présentation de la maquette et validation explicite.

Pour toutes les autres fonctionnalités, respecter précisément les comportements décrits dans ce cahier des charges et signaler toute difficulté avant de prendre une décision qui modifierait le fonctionnement demandé."}
