# OnePiece.wiki : audit du site et plan de refonte

Nov 29, 2026 · ticket THI-2438

> Copie versée au dépôt le 01/12/2026 du document de travail
> (https://claude.ai/artifact/ESrme42ForGrWvxMQR5R8m). Les trois choix
> qu'il laissait ouverts sont tranchés dans `docs/REFONTE.md` et
> ADR-134 ; ce qui en découle fait foi là-bas, pas ici.

## En bref

Le site tient debout et va vite, mais il casse sa propre promesse : à « chapitre 95 », une recherche « ace » affiche le tome « The Death of Portgaz D. Ace ». La refonte doit d'abord réparer l'anti-spoil, puis donner au site des images, une navigation et du contenu, avant de toucher aux couleurs et aux animations.

Parcouru le 29/11 dans le navigateur intégré, en ordinateur (1280 px) et en téléphone (375 px), sans progression puis réglé au chapitre 95.

Les cinq constats qui comptent :

1. **L'anti-spoil fuit.** Tout ce qui n'a pas de date d'apparition reste visible : les 115 titres de tomes, les 11 sagas, 52 fruits sur 210, les sœurs Boa et Black Maria au chapitre 95.
2. **Sans progression, tout est montré.** Un débutant qui arrive par Google voit la prime de 3 milliards de Luffy, alors que l'accueil promet « seul ce qui est paru est affiché ».
3. **Le site n'a ni images ni texte.** Zéro image réelle sur les pages parcourues : des formes générées partout. La fiche de Luffy tient en cinq lignes, sans une phrase de présentation.
4. **On ne sait pas où aller.** Pas de menu : les rubriques ne s'atteignent que par les tuiles de l'accueil. Les listes partent de « A A A », pas des personnages qu'on cherche.
5. **Aucune page n'est servie du cache.** Chaque page se calcule à chaque visite, sur un serveur aux États-Unis, entre 150 et 440 ms avant le premier octet.

La deuxième passe (données, dépôt, dashboard, référencement) ajoute quatre constats aussi lourds :

- **L'import des personnages s'est arrêté à la lettre D.** Nico Robin, Franky, Brook, Jinbe, Law et Barbe Blanche n'existent pas. Entre 455 personnages, 5 liens d'équipage et 1 fruit mangé.
- **Le site est en français, ses contenus en anglais** : 37 fichiers de traduction française pour 3 950 en anglais.
- **Google ne peut pas lire le site** : `robots.txt` et `sitemap.xml` répondent par une erreur 500, aucune page n'a de description.
- **Le dernier déploiement a échoué** (20/11) : la production tourne sur le build du 10/09, et les 336 lieux n'y apparaissent pas.

Recommandation : quatre étapes, dans cet ordre. Réparer l'anti-spoil et la vitesse, puis la navigation et les listes, puis les images et les fiches, puis le système de design et le mouvement. Les couleurs ne sont pas le problème : le contenu et la confiance le sont.

## Ce qui marche, à garder

Le socle est bon : la refonte garde ces points et construit dessus.

- **Le filtrage sur les fiches.** Au chapitre 95, la fiche de Luffy cache ses quatre primes (la première date du chapitre 96) et l'onglet Galerie disparaît. Le chapitre 500 affiche « Pas encore dans ta progression » au lieu de son titre.
- **Le choix de la progression.** La fenêtre « Où en es-tu ? » propose les arcs groupés par saga, avec leurs plages de chapitres, un curseur fin, « Je débute », « Je suis à jour » et un numéro exact. C'est le meilleur écran du site.
- **L'accueil qui reprend la lecture.** Une fois la progression réglée, l'accueil dit « Reprends là où tu t'es arrêté », propose le chapitre 96 et liste les six derniers chapitres lus. Les dernières sorties montrent numéro et date, sans titre.
- **La recherche.** Elle tolère les fautes (« lufy » trouve Luffy), répond en 150 ms et dit quand elle n'a rien d'exact.
- **L'historique des valeurs.** Chaque donnée dit depuis quand elle est vraie (« 100 M Berry depuis chapitre 432 »), avec un lien vers le chapitre. Personne d'autre ne fait ça.
- **La page incomplète qui le dit.** « 3 propriétés attendues n'ont pas de valeur », nommées, avec un bouton pour compléter.
- **La technique.** 186 ko de JavaScript, pas de script tiers, aucun décalage de mise en page, pas de défilement de côté à 375 px, la vue Tableau gardée dans l'adresse (`?view=table`), une vraie page 404, `prefers-reduced-motion` respecté.

## Ce qui ne marche pas

Vingt défauts relevés, dont six graves : ils cassent la promesse anti-spoil ou font fuir un visiteur dans les dix premières secondes. Les constats « au ch. 95 » ont été faits avec la progression réglée à la fin d'Arlong Park.

| #  | Gravité | Constat                                                   | Preuve                                                                                                                                                                      |
| -- | ------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1  | Grave   | Une entité sans date d'apparition est toujours visible    | `views.ts:1595` : `first_appearance_source === null` passe le filtre. Au ch. 95 : 115 tomes, 11 sagas, 52 fruits, 62 équipages, 37 navires                                  |
| 2  | Grave   | La recherche montre des titres qui racontent la suite     | Au ch. 95, « ace » renvoie « The Death of Portgaz D. Ace » ; « lufy » renvoie « Nightmare Luffy » et « Luffy vs. Sanji »                                                    |
| 3  | Grave   | Une fiche de databook compte comme déjà lue               | Au ch. 95 : Boa Marigold, Boa Sandersonia, Black Maria, Bepo listés « depuis Fiche de databook »                                                                            |
| 4  | Grave   | Sans progression, tout est montré                         | Fiche de Luffy : prime de 3 Md (ch. 1053) visible au premier passage. Le bandeau « Éviter les spoilers » se ferme d'un « Plus tard »                                        |
| 5  | Grave   | Zéro image réelle                                         | 0 balise image sur l'accueil, la liste et les fiches. Tuiles à lettre (« É », « F », « S ») sur l'accueil : la signature d'une maquette générée que `VISION.md` §4 interdit |
| 6  | Grave   | Aucune page servie du cache                               | `x-vercel-cache: MISS` sur 15 requêtes sur 15 ; fonction en `iad1` (Virginie) pour un visiteur à Paris (`cdg1`)                                                             |
| 7  | Moyen   | Pas de menu de navigation                                 | L'en-tête n'a que recherche, langue et progression. Personnages, fruits, équipages ne s'atteignent que par les tuiles de l'accueil                                          |
| 8  | Moyen   | Les listes partent de « A A A »                           | Personnages triés A–Z sans autre ordre : « A A A », « A.O. », « Abby » en tête, Luffy introuvable sans chercher                                                             |
| 9  | Moyen   | Le premier filtre est le groupe sanguin                   | Facettes de Personnage : groupe sanguin, puis statut. Ni équipage, ni fruit, ni arc                                                                                         |
| 10 | Moyen   | Fiches très maigres                                       | Luffy : 5 données, aucune phrase, 4 membres d'équipage sur 10                                                                                                               |
| 11 | Moyen   | Données d'équipage incohérentes                           | Au ch. 95, l'équipage n'a que Luffy et Zoro : Usopp (ch. 41) et Sanji (ch. 68) manquent                                                                                     |
| 12 | Moyen   | Langues mélangées                                         | Interface en français, titres en anglais (« depuis Whitebeard of the Four Emperors »), noms mal capitalisés (« Black maria », « Boa marigold »)                             |
| 13 | Moyen   | Titres masqués ici, visibles là                           | L'accueil masque les titres de chapitres ; la liste des personnages les affiche sous chaque carte                                                                           |
| 14 | Moyen   | La fiche répète trois fois la même chose                  | Chapitre 95 : numéro, date et pages dans l'en-tête, puis dans la bande, puis dans la fiche                                                                                  |
| 15 | Moyen   | Pas de SEO de base                                        | Ni `meta description`, ni image de partage, ni données structurées sur l'accueil                                                                                            |
| 16 | Moyen   | Sur téléphone, les filtres prennent tout le premier écran | Liste des personnages à 375 px : 8 lignes de filtres avant la première carte ; le champ de recherche touche les bords                                                       |
| 17 | Faible  | Cibles tactiles trop petites                              | Lignes « Dernières sorties » à 20 px, liens du pied de page à 16 px (minimum du socle : 24 px)                                                                              |
| 18 | Faible  | Boutons sans nom pour les lecteurs d'écran                | Les 13 boutons d'arc de « Où en es-tu ? » n'ont pas de nom accessible                                                                                                       |
| 19 | Faible  | Rubriques vides mises en avant                            | Accueil : « Image 3 », « Évènement 2 », « Document in-universe 1 » au même rang que « Personnage 451 »                                                                      |
| 20 | Faible  | Lien GitHub vers l'ancien dépôt                           | Pied de page : `github.com/7IBO/one-piece-wiki-v4`                                                                                                                          |

Les six premiers se corrigent sans toucher au design : ce sont eux qu'il faut faire avant tout.

## Vitesse (THI-2361)

L'accueil dépasse le budget de peu (LCP 2,58 s pour 2,5 s, relevé du 27/11), et deux corrections simples suffisent. Le code est léger ; c'est le serveur et la police qui coûtent.

| Page                  | Temps serveur, 3 essais | Cache |
| --------------------- | ----------------------- | ----- |
| Accueil               | 250, 173, 201 ms        | MISS  |
| Liste des personnages | 325, 425, 440 ms        | MISS  |
| Fiche de Luffy        | 171, 164, 224 ms        | MISS  |
| Chapitre 95           | 191, 225, 148 ms        | MISS  |
| Recherche « zoro »    | 152, 143, 152 ms        | MISS  |

Mesuré le 29/11 depuis le navigateur du PC de Thibault, requêtes sans cache local.

Les trois causes, par effet attendu :

1. **Rien n'est en cache.** Chaque page lit le cookie `web_progress`, donc Vercel ne peut pas la garder (`cache-control: public, max-age=0`). Il faut servir la page commune du cache et calculer à part ce qui dépend de la progression, comme le dit `code/perfs.md` du socle.
2. **Le serveur est loin.** La fonction tourne en `iad1` (Virginie) pour un visiteur passé par Paris : un aller-retour transatlantique par page. Une région européenne (`cdg1` ou `fra1`) gagnerait environ 80 ms, à confirmer sur Vercel.
3. **Le LCP est un texte, pas une image.** C'est le sous-titre de l'accueil, qui attend la police Inter. Aucune police n'est préchargée (seuls deux scripts le sont). Précharger Inter et Archivo, ou caler la police de secours avec `size-adjust`.

Le reste est sain : 186 ko de JavaScript, 102 ko de HTML, aucun script tiers, aucun décalage de mise en page. La liste des personnages est la plus lente (jusqu'à 440 ms) : elle envoie 60 cartes d'un coup.

## Face aux autres sites

Aucun concurrent ne fait d'anti-spoil sérieux : c'est notre place. Mais tous ont ce qui nous manque d'abord, des images et une fiche qu'on comprend en trois secondes. Parcourus le 29/11 dans le navigateur.

| Site                                                                             | Ce qu'il fait bien                                                                                                                                                                                                                  | Ce qu'il fait mal                                                                                                                                                                                                                                                                                                               | Ce qu'on reprend                                                                                                  |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [onenoobiece.fr](https://www.onenoobiece.fr/)                                    | Un tableau de bord qui dit « Mon avancée » (TV, films, manga), un profil, des amis, un fil d'actu, des jeux (tier lists, tests). 810 personnages avec portrait, l'équipage de Luffy en tête de liste. Menu latéral toujours visible | Spoile tout : la fiche de Luffy montre la prime de 3 Md et le fruit Nika, seul le statut est caché derrière « Révéler (Spoil) ». Fiche dans une fenêtre, sans adresse propre : rien à indexer. Un « Message du staff » s'excuse de données fausses. Visite guidée qui bloque l'écran à l'arrivée, emoji, « Bienvenue Pirate ! » | L'ordre par importance, le portrait sur chaque carte, la progression comme centre de l'accueil, le menu permanent |
| [Star Wars Databank](https://www.starwars.com/databank)                          | Une rangée d'images par série (« Andor », « Ahsoka »), une grande recherche. La fiche : une grande image, un paragraphe de présentation, puis une bande de colonnes (apparitions, affiliations, lieux, espèce, armes)               | Peu de données, pas d'historique, beaucoup de place pour l'actualité                                                                                                                                                                                                                                                            | La fiche en trois temps : image, paragraphe, bande de faits ; les rangées par arc                                 |
| [League of Legends, champions](https://www.leagueoflegends.com/fr-fr/champions/) | Grille d'illustrations plein cadre, nom en grand, filtres par rôle en haut                                                                                                                                                          | Les cartes restent vides tant que les images chargent                                                                                                                                                                                                                                                                           | La grille où l'image est la carte, sans cadre autour                                                              |
| [Fandom One Piece](https://onepiece.fandom.com/fr/wiki/Monkey_D._Luffy)          | Tout le contenu, des infobox complètes                                                                                                                                                                                              | À l'arrivée : une publicité pleine largeur, puis un bandeau de consentement qui couvre la moitié de l'écran ; le titre de la page n'est pas visible au premier écran                                                                                                                                                            | Rien sur la forme. C'est le contre-modèle : notre argument est « sans pub, sans spoil, rapide »                   |

Ce que ça dit pour la refonte :

- **La boucle de onenoobiece marche** (« plus de 3 000 pirates » affichés) : progression, profil, favoris. `VISION.md` §2 le disait déjà. Notre progression est un cookie anonyme ; un compte qui la garde est la suite logique, après la refonte.
- **Leur faiblesse est notre promesse.** Il faut la rendre visible : un badge « au ch. 95 » sur chaque fiche, et des fiches qui restent riches sans rien révéler.
- **Une fiche doit se lire comme celle du Databank** : on voit qui c'est avant de lire un seul chiffre.

## Les données One Piece

Le corpus est large mais creux : 4 049 fiches, presque aucun lien entre elles, et les personnages s'arrêtent à la lettre D. C'est le premier frein du site, avant le design. Compté dans `data/universes/one-piece` le 29/11.

| Type              | Fiches | Données par fiche | Avec une date d'apparition | Nom en français |
| ----------------- | ------ | ----------------- | -------------------------- | --------------- |
| Chapitre du manga | 1 193  | 4,0               | sans objet                 | 0               |
| Épisode d'anime   | 1 178  | 2,0               | sans objet                 | 0               |
| Personnage        | 455    | 3,6               | 82 %                       | 10              |
| Lieu              | 336    | 2,6               | 78 %                       | 0               |
| Fruit du démon    | 210    | 2,2               | 78 %                       | 1               |
| Équipage          | 139    | 1,0               | 64 %                       | 1               |
| Navire            | 129    | 2,0               | 84 %                       | 0               |
| Tome              | 115    | 2,0               | 0 %                        | 0               |
| Arme              | 106    | 2,2               | 89 %                       | 0               |
| Fiche de databook | 81     | 1,1               | 0 %                        | 0               |
| Arc               | 49     | 2,0               | 6 %                        | 1               |
| Saga              | 11     | 2,0               | 9 %                        | 1               |

Ce que ça donne sur le site :

- **L'import des personnages s'est arrêté à D.** 405 des 455 personnages commencent par A, B, C ou D. Nico Robin, Franky, Brook, Jinbe, Law, Barbe Blanche, Roger et Kaido n'existent pas. Cause probable : \`docs/ACQUISITION\_PLAN.md\` note que l'inventaire des pages « Char Box » est plafonné à 500 par l'échantillonnage, sur environ 1 500 personnages.
- **Le graphe est vide.** Entre les 455 personnages : 5 appartenances à un équipage, 1 fruit mangé, 3 liens de famille. Les 210 fruits n'ont pas de mangeur, les 336 lieux pas d'habitant. Les apparitions par chapitre (`features`) sont à zéro.
- **Le français n'existe presque pas.** 37 fichiers de traduction française contre 3 950 en anglais : le site est en français, ses contenus en anglais.
- **Les dates d'import sont parfois fausses, donc spoilantes.** La prime d'Ace (550 M) est datée du chapitre 1 ; celle de Luffy saute de 100 M à 1,5 Md, sans 300, 400 ni 500 M.
- **448 personnages sur 455 sont « vivants »**, par défaut. Le filtre « Statut » ne dit donc rien.
- **Aucun texte.** Le modèle prévoit des récits (`narratives/`) ; le dossier n'existe pas.
- **Les 336 lieux sont dans les données, le site en affiche 0** (`/locations` : « Rien de catalogué »), et l'accueil ne les propose pas.

La structure, elle, est bonne : 16 types d'entités, 53 propriétés et 41 relations déclarées en schéma, quatre axes par valeur (depuis, statut épistémique, événement, source). Le cas de Sabo (cru mort au ch. 585 par Luffy et Ace, révélé vivant au ch. 731) est modélisé exactement. Il manque la matière, pas le modèle.

## Le dépôt et le projet

Le dépôt est sérieux mais pèse plus lourd que le site qu'il sert : 22 000 lignes de documentation pour un site sans utilisateur.

| Partie                   | Lignes de code | Remarque                                                                      |
| ------------------------ | -------------- | ----------------------------------------------------------------------------- |
| `apps/dashboard`         | 27 600         | Plus gros que le site public                                                  |
| `apps/web`               | 17 700         | Dont `server/views.ts` : 3 161 lignes dans un seul fichier                    |
| `packages/importers`     | 15 800         | Import Fandom, 8 workflows GitHub dédiés                                      |
| `packages/schema-engine` | 6 200          | Le cœur du modèle                                                             |
| `packages/ui`            | 88             | Le système de design n'existe pas en tant que paquet                          |
| `docs/`                  | 21 900         | Dont `DECISIONS.md` : 8 182 lignes, 133 décisions ; `STATE.md` : 2 211 lignes |

- 77 fichiers de tests, CI en un job, Bun, Turborepo, TanStack Start : la base technique est saine.
- **Le dernier déploiement de production a échoué** (20/11, adoption du socle, état `ERROR` sur Vercel). Le site tourne sur le build du 10/09.
- Il manque ce que le socle demande : `docs/regles.md` (copie datée des règles), `docs/design.md` (index du design), les mentions légales, et la page de retrait des images promise par ADR-107. Cette dernière doit exister avant d'importer la moindre image.
- Le dossier `design/` garde 4 directions rejetées à côté de la spec validée (`design/v2/`) : source de confusion pour un prochain fil.

## Le dashboard

Le dashboard est l'outil le plus abouti du projet : il montre, fiche par fiche, ce qui manque. Il charge lentement et mélange deux langues. Parcouru sur `one-piece-wiki-v4-dashboard.vercel.app`, sans connexion.

- **Ce qui marche.** Les 38 types rangés par famille (Personnages, Groupes, Lieux, Pouvoirs…), un compteur de complétude par fiche (« 2/10 », « 4/10 » en rouge dans la liste), la fiche de Luffy qui liste ses 31 propriétés et 18 relations possibles avec ce qui est rempli, l'historique de chaque valeur avec son chapitre (« C96 »), une modification qui part en pull request. Recherche à `⌘K`.
- **Ce qui ne marche pas.**
  - Trois secondes de squelette sur toute la page à chaque ouverture, alors que le socle demande un cadre réel tout de suite et un squelette par zone.
  - Les relations affichent l'identifiant brut (`straw-hat-pirates`, `gomu-gomu-no-mi`) au lieu du nom.
  - Langues mélangées : « Sign in », « Search… », « WORLD », « META » à côté de « Personnages ».
  - 19 types sur 38 sont vides, et la liste les annonce (« Types vides (19) »).
  - Le bouton « Voir / modifier les données » du site mène à `/e/character/…`, qui répond « Not Found » sur le dashboard : la bonne adresse est `/types/character/…`.
  - Luffy est marqué « pas encore sur GitHub » alors que son fichier y est. Et il est sur le mauvais domaine : \`dashboard.one-piece.wiki\` au lieu de \`dashboard.onepiece.wiki\` (404), pendant que \`one-piece.wiki\` répond par une erreur 522 au lieu de rediriger (THI-2440, confié à Marketing).

## Le référencement

Le site n'est aujourd'hui pas prêt à être trouvé par Google : ses fichiers de base répondent par une erreur serveur.

| Contrôle                                | Résultat                                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `/robots.txt`                           | Erreur 500 : la page « Something went wrong! » en anglais                                                         |
| `/sitemap.xml`                          | Erreur 500                                                                                                        |
| `/favicon.ico`, `/manifest.webmanifest` | Erreur 500                                                                                                        |
| Titre de page                           | Présent partout (« Monkey D. Luffy — One Piece Wiki ») ; le chapitre prend son titre anglais (« Spin, Pinwheel ») |
| Description                             | Absente sur les 6 pages testées                                                                                   |
| Adresse canonique, `hreflang`           | Absentes ; français et anglais partagent la même adresse                                                          |
| Image et carte de partage               | Absentes                                                                                                          |
| Données structurées                     | Absentes                                                                                                          |
| Contenu indexable                       | La liste des personnages envoie 77 000 caractères d'un bloc ; la fiche de Luffy n'a pas une phrase                |

La cause des erreurs 500 : la route `/$type` prend `robots.txt` pour un type d'entité. Et une question de fond reste ouverte : Google voit la version sans progression, donc tout, spoilers compris.

## Le responsive

Aucun défilement de côté à 375 px sur les 6 pages testées. Les défauts sont de place et de hiérarchie :

- **L'en-tête et le bandeau prennent un tiers de l'écran.** Sans progression, logo, langue, « Définir ma progression », recherche et « Éviter les spoilers » occupent 260 px sur 812, et restent collés en haut.
- **Les filtres passent avant la liste.** Huit lignes de filtres avant le premier personnage.
- **La vue Tableau ne se recharge pas** : `/characters?view=table` ouvre la grille.
- **Le champ de recherche touche les bords** de l'écran, sans marge.
- **Pas de navigation au pouce** : ni menu, ni barre en bas.
- **Cibles trop petites** : 20 px pour les dernières sorties, 16 px pour le pied de page.

## Le design actuel en détail

La direction validée (`VISION.md` §4, ADR-111) est bonne, mais le code ne l'applique qu'à moitié. Lu dans `apps/web/src/styles.css` et les composants.

- **Couleurs.** Le fond est censé être une nuit océanique ; il est codé `#0a0b0e`, un gris presque neutre (chroma 0,007). C'est le « fond gris, Inter, texte blanc » que la grille unslop appelle l'aspect gabarit. Les jetons sont propres : trois niveaux de texte avec leur contraste écrit (16,9, 6,3 et 4,1 pour 1), or `#e8c15a` en repère, vermillon `#e0553f` en action, une teinte par fiche dérivée de l'entité. Le texte le plus pâle (4,1 pour 1) est sous le seuil AA pour du petit texte.
- **Typographie.** Archivo et Inter, bon choix. Mais aucun jeton de taille : 16 tailles écrites à la main dans les composants, de `text-[9px]` à `text-[42px]`, dont 12,5, 13,5 et 15,5 px.
- **Mouvement.** Presque rien, et c'est sain : transitions de couleur en 150 ms, une seule animation (la carte de survol, 130 ms à l'entrée, 110 ms à la sortie). Mais pas de jeton de durée ni de courbe unique, et aucun retour au clic ni chargement visible entre deux pages.
- **Navigation.** Pas de menu ; pas de fil d'Ariane ; les fiches proposent « Connexions » et « Galerie » en onglets-sous-pages, bien. La recherche est en haut et marche. Le précédent et le suivant n'existent que sur les chapitres.
- **États.** La page d'erreur est celle du framework, en anglais, sans style (« Something went wrong! »). La 404 et l'état « pas encore dans ta progression » sont bien faits. L'état vide d'une liste affiche « 0 entrées » en titre.

## Linear et les tickets

Trois tickets ouverts dans le projet, un seul fini, aucune issue GitHub. La reprise tient en peu de choses.

| Ticket   | État                     | Ce qu'il dit                                                                                             |
| -------- | ------------------------ | -------------------------------------------------------------------------------------------------------- |
| THI-2348 | Pour toi, avant le 04/12 | Pause ou reprise                                                                                         |
| THI-2361 | À faire                  | Accueil en cache, LCP sous 2,5 s                                                                         |
| THI-2040 | Backlog                  | Contrôles du socle : React Doctor dans le job unique, ids et tirets, Lighthouse et axe, mentions légales |
| THI-2438 | En cours                 | Cet audit                                                                                                |

Rien dans Linear ne couvre les trois chantiers les plus lourds : finir l'import des personnages, relier le graphe, traduire en français. Je crée leurs tickets dès ta réponse sur THI-2348, si c'est une reprise.

## Mise en page

Les trois gabarits tiennent, mais aucun ne dit d'abord qui est le sujet : la place va aux cadres, pas au contenu.

| Page     | Gabarit actuel                                                                                                                                          | Ce qui coince                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Accueil  | Titre et phrase sur un fond large, liste des dernières sorties, grille de 18 tuiles, bandeau contribution                                               | Le premier écran n'a ni personnage ni image ; les 6 « Titre masqué » prennent la meilleure place ; les tuiles mettent « Document in-universe 1 » au rang de « Personnage 451 » |
| Liste    | Colonne de filtres à gauche, grille de cartes 3:4 sur 5 colonnes, « Afficher la suite » par 60                                                          | Pas de tri, pas de compteur de filtre actif, pas de recherche dans la liste ; 451 cartes presque identiques                                                                    |
| Fiche    | En-tête (plaque portrait, nom, 3 chiffres-titres), onglets, deux colonnes (fiche 4/12, affiliations 8/12), panneau « incomplète », bandeau contribution | Les chiffres de l'en-tête sont répétés dans la fiche ; au ch. 95 l'en-tête n'a plus qu'un chiffre et sonne creux ; le panneau « incomplète » pèse autant que le contenu        |
| Chapitre | En-tête, bande de l'arc (numéros 69 à 95), bande du tome, fiche                                                                                         | Numéro, titre et date affichés trois fois ; personne dans le chapitre                                                                                                          |

Ce qu'il faut viser : une colonne de lecture de 680 à 760 px pour le texte, une colonne latérale fixe pour les faits (comme une infobox), et l'image en tête. Sur téléphone, l'image, le nom, puis les faits repliés en sections.

## Images

La mécanique est prête, il ne manque que les images. `EntityImage` gère déjà le ratio par type, le chargement différé et un fondu d'entrée de 200 ms ; aucune image ne déborde du cadre.

- 3 entités image dans tout le corpus, qui pointent vers un domaine fictif. 2 personnages, 1 équipage et 1 fruit y sont reliés ; les 4 045 autres fiches n'ont rien.
- À la place, l'art génératif d'ADR-102 : disques, rayures et lettres géantes en fond. Il devait être un pis-aller ; il est devenu l'identité du site, et c'est lui qui le fait lire « maquette ».
- Il faut, dans l'ordre : la page de retrait (ADR-107), l'import TMDB des portraits, le stockage R2 (`docs/IMAGES.md`), puis une silhouette neutre par type pour ce qui reste sans image.

## Survol, sélection et clavier

Le langage d'interaction est cohérent mais trop discret sur les cartes et trop présent dans la carte de survol.

- **Survol des cartes.** Seul le nom passe en or ; la carte elle-même ne réagit pas. Sur une grille de 451 cartes, on ne sait pas où on est. Une marche de surface ou un liseré qui s'éclaircit suffit, sans changer la géométrie.
- **Carte de survol des liens.** Elle marche (130 ms, filtrée par la progression) mais elle recouvre la colonne de gauche de la fiche et, sans progression, montre « Hito Hito no Mi, modèle Nika » en survolant le fruit de Luffy.
- **Sélection.** Le texte sélectionné passe sur fond or, bien. Les filtres actifs n'ont pas de marque claire, et rien ne dit combien de filtres sont actifs.
- **Focus.** Un anneau or de 2 px partout, bien. Les 13 boutons d'arc de la fenêtre de progression n'ont pas de nom accessible.
- **Clavier.** `Ctrl K` ouvre une palette de recherche groupée par type, avec ses touches dessinées : très bien. Mais « zor » y sort 1 personnage puis 19 épisodes : le classement doit faire passer les personnages, fruits et équipages avant les épisodes.
- **Pas de retour au clic.** Ni état pressé, ni ligne de chargement entre deux pages : sur un serveur à 400 ms, le clic semble ne rien faire.

## Fonctionnalités

| Fonctionnalité                                                       | État                                                                 |
| -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Progression manga et anime, par arc ou numéro                        | Marche, c'est le cœur                                                |
| Reprise de lecture sur l'accueil                                     | Marche                                                               |
| Recherche tolérante aux fautes, palette `Ctrl K`                     | Marche ; classement à revoir ; fuit des titres                       |
| Listes par type, grille ou tableau, filtres                          | Marche ; ni tri ni recherche locale ; vue non gardée au rechargement |
| Fiches avec historique des valeurs, sous-pages Connexions et Galerie | Marche ; fiches maigres                                              |
| Carte de survol des liens                                            | Marche sur ordinateur                                                |
| Langue français et anglais                                           | Bascule présente ; 37 fichiers français seulement                    |
| Contribution par pull request via le dashboard                       | Lien cassé (`/e/…` en 404)                                           |
| Lieux                                                                | Absents du site                                                      |
| Compte, favoris, suivi entre appareils                               | Absents                                                              |
| Chronologie, comparateur, classement des primes                      | Absents ; onenoobiece a les trois                                    |
| Partage d'une fiche (image de partage)                               | Absent                                                               |
| Mentions légales, page de retrait                                    | Absentes                                                             |

## Textes et tics d'IA

Le site parle bien, mais il a les tics qu'on attribue à une IA. Compté dans le HTML de 8 pages et dans `apps/web/src/lib/chrome.ts`.

- **Tirets cadratins (`—`).** 26 dans les textes d'interface (13 par langue), plus les titres de page et deux libellés d'accessibilité, de 1 à 4 par page. Exemples : « les titres restent masqués — seul ce qui est paru est affiché », « les titres, non — ils racontent », « Ces données sont libres — », « GitHub — Contribuer », « Cette page n'existe pas — ou n'a pas encore été consignée ». Tous se récrivent en deux phrases ou avec deux-points. Le socle demande un contrôle automatique (THI-2040).
- **Titres de page avec le tiret** : « Monkey D. Luffy — One Piece Wiki ». Une barre ou un tiret court suffit.
- **Formules à effet.** « Lis sans te faire spoiler. », « ils racontent », « nommées, pas devinées », « Aucune page, aucune recherche, aucune illustration ne te montrera la suite » : la triade et l'antithèse courte sont les deux figures les plus repérées comme « écrites par une IA ».
- **Petites capitales espacées** : 17 étiquettes par fiche (voir la grille unslop).
- **Points médians** (« PERSONNAGE · FRUIT DU GUM-GUM ») : 1 à 3 par page, acceptables en métadonnée, pas en phrase.
- **Le code et la doc en sont pleins.** Les commentaires des composants et les docs (`STATE.md`, `DESIGN_PLAN.md`) multiplient les tirets et les formules ; ce n'est pas visible du public mais c'est ce qu'un relecteur voit d'abord sur GitHub.
- **Ce qui est bien** : aucun emoji, aucun point d'exclamation, aucun mot creux (« révolutionnaire », « fluide »), tutoiement constant.

## Liens internes

Les fiches sont des impasses : sur 95 fiches tirées dans 8 types, aucune ne mène vers une autre fiche, sauf celle de Luffy, saisie à la main. Elles ne renvoient qu'à des chapitres. Mesuré le 29/11 en lisant le HTML de chaque page.

| Type                       | Fiches lues | Liens vers une autre fiche | Où mènent les liens                              |
| -------------------------- | ----------- | -------------------------- | ------------------------------------------------ |
| Personnage                 | 12          | 0 sur 12                   | Chapitre d'apparition, la liste                  |
| Fruit du démon             | 12          | 0 sur 12                   | Chapitre, la liste ; aucun lien vers son mangeur |
| Équipage                   | 12          | 0 sur 12                   | Chapitre, la liste ; aucun lien vers ses membres |
| Navire, arme, organisation | 36          | 0 sur 36                   | Chapitre, la liste                               |
| Arc                        | 12          | 0 sur 12                   | 20 à 40 chapitres et épisodes, aucun personnage  |
| Saga                       | 11          | 0 sur 11                   | Ses arcs                                         |

- **391 personnages sur 451 ne sont atteignables par aucun lien.** La liste n'en sert que 60, la suite arrive par un bouton en JavaScript, et le plan du site répond par une erreur. Pour Google, ces pages n'existent pas.
- **La navigation entre chapitres marche** (précédent, suivant, bande de l'arc, bande du tome) : c'est le seul maillage dense du site.
- **Ce qu'il faut** : chaque fiche relie ce qu'elle cite (équipage, fruit, lieu, arc d'apparition), une rubrique « Dans le même arc », des listes paginées par de vrais liens, et le plan du site.

## Pages et données affichées

Une fiche affiche ce que l'import a trouvé, tel quel, même quand c'est faux ou vide. Exemples lus le 29/11 :

| Fiche             | Ce qu'elle affiche                                                                                                 | Le problème                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Abdullah          | Nom, statut « Vivant », « Première apparition · Lucy and the Statue of Kyros », puis « Cette page est incomplète » | Le panneau vide est plus long que la fiche                                                                                                                |
| Buggy Pirates     | Un nom, « Première apparition · Nami »                                                                             | « Nami » est le titre du chapitre 8, il se lit comme un personnage ; le capitaine s'appelle « Baggy » sur sa fiche française, l'équipage reste en anglais |
| Mera Mera no Mi   | « Nom : Sound of fire burning », Logia                                                                             | La traduction du nom est rangée comme un nom ; aucun lien vers Ace ou Sabo                                                                                |
| Going Merry       | « Type de navire : Inconnu »                                                                                       | Une valeur inconnue est affichée comme une donnée                                                                                                         |
| Arlong Park (arc) | 27 chapitres, leurs titres anglais                                                                                 | Aucun personnage, aucun lieu, aucun résumé                                                                                                                |

Règles d'affichage à poser : ne rien montrer d'inconnu, nommer la première apparition par « chapitre 8 » plutôt que par un titre, regrouper l'incomplétude en une ligne en bas de fiche, et donner à chaque type une phrase générée à partir de ses données (« Fruit de type Logia, mangé par Portgas D. Ace, apparu dans l'arc Alabasta ») en attendant les récits.

## Positionnement et marketing

Personne ne tient la place « encyclopédie One Piece qui ne spoile pas », et c'est une vraie place : chaque lecteur qui rattrape One Piece se fait spoiler en cherchant un nom. Mais le site ne la tient pas encore, et rien n'est écrit pour la vendre.

| Acteur                      | Ce qu'il est                                          | Son public                                                  | Anti-spoil                                      |
| --------------------------- | ----------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------- |
| Fandom One Piece (fr et en) | L'encyclopédie de référence, tout le contenu          | Tout le monde, par Google                                   | Aucun ; publicité et consentement envahissants  |
| onenoobiece.fr              | Un suivi de progression social avec des encyclopédies | Fans français réguliers, Discord, « plus de 3 000 pirates » | Un bouton « Révéler » sur le statut, c'est tout |
| AniList, MyAnimeList        | Suivi d'épisodes, tous animes                         | Fans d'anime                                                | Aucun, pas de contenu sur l'œuvre               |
| Vikidia, Manga-News         | Articles généraux, actualité                          | Curieux, presse                                             | Aucun                                           |
| OnePiece.wiki               | Encyclopédie filtrée par la position de lecture       | Celui qui rattrape, le débutant                             | Le cœur du produit                              |

**La phrase de positionnement** à proposer : « Le wiki One Piece qui s'arrête là où tu en es. » Elle dit le bénéfice, pas la technique, et aucun concurrent ne peut la reprendre.

Ce qui manque côté marketing :

- **Pas de `docs/marketing.md`** dans le dépôt, alors que le socle en fait la source qui fait foi (positionnement, public, ton, promesses). `apps.md` du socle le note « à écrire ».
- **Pas de canal d'acquisition en place** : le référencement est cassé (robots, plan du site, 391 fiches orphelines), aucune image de partage, aucune présence Discord ou réseaux.
- **Une promesse à ne pas faire avant la réparation** : tant que la recherche fuit, annoncer « sans spoil » exposerait le site à la critique qui le tuerait.
- **Le bon moment pour lancer** : une sortie d'arc ou de saison de la série Netflix, quand des milliers de gens commencent ou rattrapent l'œuvre.
- **Le lien « Soutenir » (Buy Me a Coffee) est un revenu** : d'après `decisions.md` du socle, il fait passer le site sous l'entreprise de Thibault, avec des mentions légales complètes. Il n'y en a aucune. À retirer ou à accompagner des mentions.

Je propose de confier à Marketing l'écriture de `docs/marketing.md` à partir de cette section, une fois la pause ou la reprise tranchée.

## Partager sa progression

C'est la meilleure fonctionnalité à ajouter : elle fait connaître le site par ceux qui l'utilisent, et elle exploite ce que personne d'autre n'a. Elle marche sans compte.

Ce que ça donne pour l'utilisateur :

1. Depuis l'accueil ou l'en-tête, « Partager où j'en suis ».
2. Le site fabrique une carte : « Chapitre 95, fin d'Arlong Park », l'arc, le pourcentage lu (95 sur 1 193, soit 8 %), une barre par saga. L'image publique ne montre que la position et des chiffres : un ami moins avancé la voit sans risque. Le détail (personnages croisés, plus grosse prime vue) n'apparaît sur la page que si sa propre position le permet.
3. Le lien partagé (`onepiece.wiki/p/manga-95`) affiche la carte en aperçu sur Discord, X, WhatsApp, et propose « Lire le wiki à cette position ».
4. Variante « Lis avec moi » : un ami qui ouvre le lien sans progression peut adopter la même, en un clic.

Ce qu'il faut construire : une route publique par position (mise en cache, elle ne dépend d'aucun cookie), une image de partage générée à la volée par position (1 193 + 1 178 images possibles, servies du cache), et un bouton. Pas de compte, pas de base de données. C'est aussi la solution au référencement des positions : chaque carte est une page indexable et sûre.

Avec un compte plus tard : le fil « où en sont mes amis », comme onenoobiece, mais sans jamais montrer à l'un ce que l'autre a lu de plus.

## Autres fonctionnalités

Classées par ce qu'elles apportent pour l'effort, en gardant la règle de `VISION.md` : chaque idée se juge à ce qu'elle amène de visiteurs.

| Fonctionnalité                                                         | Pour qui                          | Effort | Pourquoi                                                                                       |
| ---------------------------------------------------------------------- | --------------------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| « Nouveau depuis ta dernière position » quand on avance                | Celui qui lit                     | Petit  | Montre le cœur du produit à chaque visite : « 12 personnages et 2 fruits débloqués »           |
| Classement des primes à ta position                                    | Tous                              | Petit  | Page très cherchée ; onenoobiece l'a ; la nôtre est la seule sans spoil                        |
| Résumé « ce qui s'est passé jusqu'ici » par arc                        | Celui qui reprend après une pause | Moyen  | Sert le profil « en rattrapage » de `VISION.md` ; demande des récits écrits par nous (ADR-107) |
| Frise d'un personnage (primes, équipages, statut au fil des chapitres) | Le fan à jour                     | Moyen  | Montre l'historique, notre vraie différence ; les données existent déjà                        |
| Chronologie des arcs et des sorties                                    | Tous                              | Moyen  | Onenoobiece l'a ; la nôtre peut s'arrêter à la position                                        |
| Bot Discord (fiche, sorties, alerte spoiler)                           | Les communautés                   | Moyen  | Fait venir les serveurs Discord français, déjà noté dans `VISION.md` §5.3                      |
| Compte avec progression et favoris                                     | Le fan régulier                   | Gros   | La boucle qui fait revenir ; dans la Réserve Linear                                            |
| Quiz et tier lists à ta position                                       | Le fan régulier                   | Moyen  | Viral chez onenoobiece ; sans spoil, c'est inédit ; après le compte                            |

Ordre conseillé après la refonte : partage de progression, « Nouveau depuis ta dernière position », classement des primes. Les trois sont petits et chacun fait venir des visiteurs.

## Le site passé à la grille unslop

La grille unslop du socle (`outils/skills/unslop`, signes de `upstream/references/signs.md`) trouve sept signes « fait par une IA » sur la fiche de Luffy. Mesuré sur les styles calculés de la page, le 29/11.

| Signe                               | Mesure sur la fiche de Luffy                                                                  | Correction                                                                         |
| ----------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Petites capitales espacées partout  | 17 étiquettes en capitales à 9 px, espacement 1,62 px (« PRIME », « STATUT », « FICHE »)      | Casse normale, 12 à 13 px, couleur secondaire                                      |
| Trop de tailles de texte            | 13 tailles entre 9 et 34 px, dont 10,5, 11,5, 12,5 et 13,5 px                                 | 5 tailles : 12, 14, 16, 20, et une taille d'affichage                              |
| Titres trop gras                    | Titre en Archivo 800 ; 5 graisses sur la page (400 à 800)                                     | 400 et 500 pour le texte, une seule graisse forte pour l'affichage                 |
| Titres de section illisibles        | Les intertitres (`h2`) font 9 px                                                              | 16 à 20 px, c'est la structure de la page                                          |
| Visuel générique                    | Formes générées (disques, rayures) sur chaque carte ; lettres géantes de 315 à 746 px en fond | Le portrait de l'œuvre ; à défaut une silhouette sobre, jamais une forme au hasard |
| Grille uniforme de cartes arrondies | Accueil : 18 tuiles identiques, de « Personnage 451 » à « Document 1 »                        | Hiérarchie : 3 grandes entrées, le reste en liste                                  |
| Tirets cadratins dans le texte      | « Ces données sont libres — », « seul ce qui est paru est affiché » après un tiret            | Phrases courtes, deux-points ou point                                              |

Ce qui passe déjà : les transitions ne touchent que la couleur, en 150 ms ; 4 rayons seulement (3, 4, 6, 8 px) ; aucun emoji ; rien ne bouge à l'arrivée.

## Les critères d'un site de très bonne qualité

Un bon site, ici, se reconnaît à ceci : on comprend une fiche en trois secondes, on n'y lit jamais la suite, et rien n'y fait « maquette générée ». Chaque critère est vérifiable ; il part de la calibration de `VISION.md` §4 et des règles du socle, sans les rouvrir.

### Confiance (avant tout le reste)

- Aucune donnée, aucun titre, aucun compteur postérieur à la progression, sur aucune page, recherche comprise. Un test le prouve sur les trois cas d'aujourd'hui (sans date, fiche de databook, titre de tome).
- La position est toujours visible (« Ch. 95 » dans l'en-tête) et se change en un geste.
- Une langue par page : titres en français quand ils existent, sinon la langue d'origine marquée.

### Couleurs

- Le fond reste la nuit océanique d'ADR-111, en trois marches de surface seulement.
- Le jaune chapeau de paille sert au repère : la position, l'onglet actif, le chiffre-titre. Une ou deux fois par écran.
- La couleur vient des images de l'œuvre, pas de l'interface. Pas de dégradé décoratif : les 6 dégradés actuels ne restent que s'ils fondent une image dans le fond.
- Deux niveaux de texte plus un pour le désactivé, contraste AA écrit à côté de chaque jeton.

### Typographie

- Archivo pour l'affichage (titres, primes, numéros), Inter pour le reste. Les deux préchargées.
- 5 tailles de texte, 2 graisses de texte, chiffres tabulaires pour les primes et les numéros.
- Rien sous 12 px.

### Images

- Chaque personnage, fruit, équipage et navire a une image réelle, au ratio de son type. C'est le critère qui change le plus la sensation du site.
- Une image qui manque montre une silhouette neutre de son type, pas une forme aléatoire.
- Les images floues au-delà de la position sont interdites : une image postérieure n'existe pas.

### Navigation

- Un menu permanent : Personnages, Fruits, Équipages, Arcs, Chapitres, puis « Plus ». Sur téléphone, une barre en bas à 4 entrées plus la recherche.
- Recherche à la touche `/` et `Ctrl K`, résultats groupés par type, à la frappe.
- Listes triées par importance par défaut (nombre d'apparitions), A–Z en option. Filtres utiles d'abord (équipage, fruit, arc).
- Fil d'Ariane sur chaque fiche, liens préchargés au survol.

### Composants

- Communs et sobres : bouton (plein, contour, fantôme), champ de recherche avec sa touche, onglets avec compteur, filtre actif, carte-image, ligne de liste, infobulle, tiroir de filtres sur téléphone, palette de recherche, squelette.
- Un seul composant moins commun, parce que c'est notre différence : la **frise de progression** d'une fiche (la prime qui monte chapitre après chapitre, arrêtée à la position).
- Cibles tactiles de 44 px visées, jamais sous 24 px.

### Mouvement

- Le mouvement répond à un geste : survol (couleur, 150 ms), pression, ouverture d'un menu (200 ms), d'un tiroir (300 ms). Une seule courbe qui ralentit à la fin.
- Rien ne bouge à l'arrivée, rien ne tourne en boucle sauf un chargement. `prefers-reduced-motion` coupe tout.
- Chargement : rien sous 300 ms, puis une ligne fine, puis un squelette à la forme de la page.

### Vitesse

- LCP sous 2,5 s sur téléphone, page servie du cache (`HIT`), zéro script tiers, moins de 200 ko de JavaScript.

### Référencement

- Titre et description par page, image de partage par fiche (le portrait), données structurées, adresse propre par fiche. Une page indexable ne montre que ce qui est sûr pour un débutant.

## Plan de refonte

Quatre étapes, chacune livrable seule. Les deux premières ne changent pas l'apparence ; les deux suivantes passent d'abord par une planche que tu valides, comme le veut `code/design.md` du socle pour une direction nouvelle.

1. **Tenir la promesse anti-spoil et la vitesse.** Pas de nouveau design.
   - Une entité sans date d'apparition est cachée dès qu'une progression est réglée, ou reçoit une date dérivée (premier chapitre où elle apparaît). Les fiches de databook et les tomes ne comptent plus comme déjà lus. La recherche passe par le même filtre.
   - Accueil et pages communes servies du cache, fonction en Europe, polices préchargées (THI-2361).
   - Description, image de partage et données structurées par page. Réparer le déploiement du 20/11, servir \`robots.txt\`, \`sitemap.xml\` et le favicon, remplacer la page d'erreur du framework, réparer le lien vers le dashboard (\`/e/…\`).
   - Fini quand : un test couvre les trois fuites, l'accueil répond `HIT` avec un LCP sous 2,5 s.
2. **Rendre le site navigable.** Retouches, pas de nouvelle direction.
   - Menu permanent en haut, barre en bas sur téléphone, recherche à `/`.
   - Listes triées par importance, filtres utiles d'abord, tiroir de filtres sur téléphone.
   - Accueil hiérarchisé : la reprise de lecture, puis 3 grandes entrées (Personnages, Arcs, Fruits), puis le reste en liste. Les rubriques à moins de 10 entrées sortent de l'accueil.
   - Fini quand : chaque rubrique est à un clic de n'importe quelle page, Luffy est dans le premier écran de la liste.
3. **Donner un visage au wiki.** Images et fiches. Planche à valider.
   - Import des portraits (TMDB d'abord, ADR-107) pour les personnages, fruits, équipages et navires ; silhouette neutre par type quand il n'y en a pas.
   - Fiche en trois temps, comme le Databank : grand portrait et nom, un paragraphe sans spoil, puis la bande de faits et la frise de progression.
   - Données manquantes visibles corrigées d'abord : membres de l'équipage du Chapeau de Paille, titres français, capitalisation des noms. Puis finir l'import des personnages (de E à Z), relier le graphe (équipages, fruits, lieux, apparitions par chapitre), corriger les dates importées au chapitre 1, et traduire en français au moins les 200 fiches les plus vues.
   - Fini quand : 90 % des fiches de personnages vues en premier ont une image réelle.
4. **Le système de design et le mouvement.** Planche à valider, puis jetons dans le dépôt.
   - Passe unslop complète : 5 tailles, 2 graisses, plus de capitales espacées, intertitres lisibles.
   - Les composants de la liste des critères, dessinés une fois, avec leurs états (vide, peu, beaucoup, incomplet, chargement, erreur) à 390 et 1280 px.
   - Le mouvement décrit plus haut, en jetons de durée.
   - Fini quand : la grille unslop ne trouve plus rien, l'outil d'audit des pages passe sur chaque type de fiche.

Après la refonte, et pas avant : un compte qui garde la progression et les favoris, la boucle qui fait revenir chez onenoobiece. Je le note dans la Réserve du projet Linear, pas en ticket.

## Refonte UX, page par page

Une seule idée tient toute la refonte : **chaque page répond à « qu'est-ce que je sais, là où j'en suis ? »**. Le chapitre du lecteur est au centre, pas l'encyclopédie. Chaque bloc ci-dessous devient une planche à valider avant le code (`code/design.md` du socle), dans l'ordre donné à la fin.

### Navigation

- **En-tête fixe, quatre éléments** : le logo, la recherche toujours visible (raccourci `/` et Ctrl+K), la pastille de progression (« Ch. 1044 · Wano », un clic ouvre le choix) et la langue. Rien d'autre.
- **Menu principal, cinq entrées au plus** : Personnages, Fruits, Équipages, Lieux, Histoire (sagas, arcs, chapitres, épisodes). L'ordre vient du schéma avec des ids connus (ADR-091), et un type absent disparaît sans casser le menu.
- **Sur téléphone, une barre en bas** : Accueil, Chercher, Parcourir, Ma progression. Le pouce atteint tout, et la progression n'est jamais à plus d'un geste.
- **Fil d'Ariane sur chaque fiche** (Personnages › Monkey D. Luffy), qui sert aussi au référencement.
- **Pied de page** : à propos, sources et licences, retrait d'image sous 48 h, mentions légales.

### Première visite

Un seul écran, sans compte : « Où en es-tu ? ». Trois choix : je choisis mon arc (liste groupée par saga, comme la planche Progression), j'ai tout lu, je découvre. Le choix est gardé dans le cookie actuel et se change à tout moment par la pastille. Ce que le site montre si on ferme sans choisir reste ta décision n°2 plus bas.

### Les pages

| page                        | ce qu'elle doit faire                                                                                                                                                                               | ce qui change par rapport à aujourd'hui                                                                                                          |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Accueil                     | Reprendre où on en est : la position, l'arc suivant, les personnages vus dans l'arc en cours, les dernières sorties (numéro et date, titre masqué)                                                  | Plus de grille uniforme de tuiles ; les tuiles au-delà de la position disparaissent (fuite actuelle)                                             |
| Liste d'un type             | Parcourir avec les facettes du schéma, un tri, une bascule liste ou grille, l'état dans l'adresse                                                                                                   | Filtrée par la progression ; on affiche le nombre visible, jamais le nombre caché (règle anti-spoil) ; « afficher plus » au lieu de tout charger |
| Fiche personnage            | Portrait, nom, épithète, puis l'état **à ton chapitre** (statut, prime, équipage, fruit) ; une frise « ce qui change » accrochée aux chapitres ; apparitions en liste ; relations ; sources en note | L'état courant passe en tête ; la frise devient le cœur de la page ; le panneau « page incomplète » dit ce qui manque                            |
| Fiche fruit, équipage, lieu | Même grammaire que le personnage : en-tête, état à ton chapitre, frise, liens                                                                                                                       | Équipage : rôle en badge et période sur chaque membre ; fruit : ses utilisateurs dans le temps                                                   |
| Arc, chapitre, épisode      | Précédent et suivant, personnages présents, premières apparitions, et un bouton **« J'ai lu ce chapitre »** qui avance la progression                                                               | Le bouton est nouveau : c'est le geste qui fait revenir le lecteur après chaque lecture                                                          |
| Recherche                   | Résultats instantanés groupés par type, au clavier, filtrés par la progression                                                                                                                      | Corrige la fuite des titres ; un état vide qui propose des pistes au lieu d'une page blanche                                                     |
| Choix de progression        | Arcs groupés par saga, axes manga et anime séparés, un geste pour valider, un résumé de ce qui va s'afficher                                                                                        | Un panneau plutôt qu'une page, ouvrable de partout                                                                                               |
| Erreur, vide, 404           | Dire ce qui s'est passé en une phrase et proposer un chemin (accueil, recherche)                                                                                                                    | Remplace les pages techniques ; `robots.txt` sort enfin du gabarit des types                                                                     |

Le partage de sa progression (section plus haut) se branche sur la pastille et sur la page de choix.

### Composants et leurs états

Une courte liste, chacun avec les mêmes états : au repos, survol, focus clavier, actif, désactivé, chargement, vide, erreur.

- **Bouton** (principal or, secondaire contour, discret texte), **lien** (or souligné au survol), **onglets** (soulignement or sous l'actif).
- **Carte d'entité** : toute la carte réagit au survol (léger relèvement de la bordure et du fond), pas seulement le nom ; l'aperçu au survol reste sur ordinateur et devient un appui long sur téléphone.
- **Ligne d'apparition**, **pastille de progression**, **frise**, **panneau latéral**, **dialogue**, **message bref** (en bas, quatre secondes), **squelette**.
- Chargement : une fine ligne en haut après 300 ms, puis un squelette à la forme du contenu ; jamais de rond qui tourne (règle du socle).

### Mouvement

- Trois durées seulement : 150 ms pour un survol, 200 ms pour ouvrir un panneau, 250 ms pour un dialogue ; courbe qui ralentit à l'arrivée.
- Le mouvement suit un geste, jamais tout seul ; pas de transition entre les pages ; tout s'arrête si le système demande moins d'animations.
- Un seul moment marqué : quand la progression avance, la pastille change de valeur par un fondu de 150 ms, sans effet lumineux. C'est le seul endroit où le site « fête » quelque chose.

### Accessibilité

Contraste AA partout, focus or visible au clavier, cibles de 44 px sur téléphone, une page lisible sans souris de bout en bout.

### Ordre des planches

1. Navigation et progression (en-tête, barre du bas, première visite, choix de progression) : tout le reste en dépend.
2. Fiche personnage, la page la plus vue.
3. Accueil.
4. Liste et recherche.
5. Chapitre et épisode, avec « J'ai lu ce chapitre ».
6. Erreurs, vides et 404.

## Intégration des données : sources, API, relecture par IA

Aujourd'hui, 4 049 fiches dans `data/`, toutes importées à la main : chaque import est lancé bouton par bouton dans GitHub, et la synchro quotidienne est volontairement coupée (`fandom-sync.yml`). Les personnages s'arrêtent à la lettre D (455 sur les 2 539 pages de personnage de Fandom), parce que leur import n'a tourné qu'une fois, le 10/09, avec une limite de pages, puis n'a jamais été relancé. La base technique est bonne : le registre Fandom garde la révision de chaque page importée, ce qui permet de ne réimporter que ce qui a changé. Il manque l'automatisation, la couverture et une relecture.

### Les sources, et ce qu'on prend à chacune

| source                              | ce qu'on prend                                                                                   | ce qu'on ne prend pas                                           | état                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------ |
| L'œuvre (chapitres, databooks, SBS) | La vérité finale sur le chapitre où un fait devient vrai                                         | Rien d'automatique : c'est la référence des relectures humaines | déjà citée comme source                                |
| Fandom (API MediaWiki)              | Les faits des infobox, les liens entre pages, l'inventaire, les numéros de révision              | Aucune prose, aucune paraphrase (ADR-107)                       | importeur en place, lancé à la main et arrêté le 10/09 |
| api-onepiece                        | Des candidats à comparer, jamais écrits directement (ADR-101)                                    | L'écrasement d'une valeur existante                             | outil en ligne de commande prêt                        |
| TMDB                                | Titres français des épisodes, dates de diffusion, images d'épisodes, avec l'attribution demandée | Les résumés                                                     | aucun code, clé à créer côté Marketing                 |
| Wikidata (nouvelle piste)           | Noms officiels en plusieurs langues et identifiants externes, sous licence libre CC0             | Les descriptions                                                | à évaluer, demande une décision                        |

### La chaîne cible

Un seul chemin pour toutes les sources, qui tourne seul chaque semaine et finit toujours par une PR qu'un humain fusionne :

1. **Inventaire complet** : toutes les pages de chaque catégorie, paginées jusqu'au bout, sans plafond ni échantillon ; la liste est gardée dans `data/import/` pour reprendre là où on s'est arrêté.
2. **Détection des changements** : le registre comparé aux révisions en ligne ; seules les pages nouvelles ou modifiées repartent.
3. **Extraction** : les importeurs actuels, sans IA, avec la source sur chaque valeur.
4. **Fusion** : une valeur déjà corrigée à la main n'est jamais écrasée ; un écart devient une ligne « à trancher » dans la PR.
5. **Validation** : les schémas Zod et la validation du pipeline, comme aujourd'hui.
6. **Relecture par IA** : voir plus bas ; elle signale, elle n'écrit pas.
7. **Une PR par lot**, avec les étiquettes `import` et `via-dashboard`, relue dans la file du dashboard, fusionnée par toi.

Un point à durcir au passage : le workflow qui fusionne seul les PR du dashboard (`auto-merge-dashboard.yml`) ne s'arrête devant une PR d'import que parce que ses commits n'ont pas de co-auteur. Je propose d'exclure explicitement l'étiquette `import`, pour que la règle « rien ne fusionne sans un humain » (ADR-079) ne tienne pas à un détail.

### Ordre de remplissage

1. Relancer l'import des personnages jusqu'au bout (de E à Z).
2. Les liens qui font vivre les fiches : personnage présent dans un chapitre, membre d'un équipage, mangeur d'un fruit, lieu d'un arc. Ce sont eux qui remplissent « personnages présents » et la frise.
3. Les noms français officiels, avec leur source.
4. TMDB pour les épisodes.
5. Les types déclarés au schéma qui n'ont pas encore d'importeur (chansons, jeux, races, films, événements).

### La relecture par IA

**Son rôle : un relecteur, jamais un auteur.** Elle lit chaque lot avant toi et te dit où regarder. Elle n'écrit aucune prose et ne reformule rien de Fandom (ADR-107), elle ne touche pas aux fichiers et ne fusionne rien. Chaque remarque cite le passage de la source sur lequel elle s'appuie ; une remarque sans citation est jetée d'office.

| ce qu'elle vérifie                              | exemple                                                                            |
| ----------------------------------------------- | ---------------------------------------------------------------------------------- |
| Le chapitre d'apparition d'un fait (anti-spoil) | Un fruit daté du ch. 1 alors que la source le révèle au ch. 1044                   |
| La cohérence interne                            | Un statut « mort » puis « vivant » sans événement de révélation entre les deux     |
| Les contradictions entre sources                | Une prime différente entre Fandom et api-onepiece                                  |
| Les doublons                                    | Deux fiches pour le même personnage sous deux noms                                 |
| Les règles d'identifiants                       | Une parenthèse ou un surnom dans un id (ADR-124, ADR-126)                          |
| Les noms français                               | Une proposition seulement si une source officielle la donne, sinon « à confirmer » |

**Comment, techniquement.** L'API Claude, modèle Claude Opus 5.5, en traitement par lots (moitié prix, résultats en moins de 24 h, ce qui colle à un passage par semaine), avec une réponse au format imposé : pour chaque fiche, le champ, le verdict (bon, doute, erreur), la raison et la citation. Ce résultat est validé comme n'importe quelle donnée entrante, puis posé en commentaire sur la PR du lot sous forme de tableau, avec une étiquette « à relire » sur les fiches en doute.

**Avant de l'activer, on la mesure.** Un jeu de 100 fiches déjà relues par toi, dans lequel on glisse des erreurs connues : on compte ce qu'elle trouve et ce qu'elle signale à tort. Le coût se mesure sur ce même essai, avant tout passage à l'échelle, avec un plafond mensuel.

**Ce qu'il faut pour la lancer.** Un ADR qui borne l'IA à la relecture, puisqu'ADR-107 interdit la réécriture. Une clé d'API rangée dans les secrets GitHub du dépôt, créée et suivie par Marketing (comptes et budgets). Ton accord sur le budget mensuel.

### Les décisions de données à prendre

- La taille d'un lot (je propose 50 fiches par PR, assez pour avancer, assez peu pour relire).
- Ce qu'une réimportation a le droit de remplacer (je propose : rien de ce qui a été corrigé à la main).
- Le quota de prévisualisations Vercel : ne pas construire de prévisualisation pour une PR qui ne touche que `data/`. C'est un réglage de déploiement, à vérifier sur la plateforme et pas en local.
- La relecture par IA (oui ou non, et son budget) et Wikidata comme nouvelle source.

Les tickets de cette chaîne se créent seulement si tu décides de reprendre le projet (THI-2348).

## Analyse en profondeur des données (29/11)

Trois choses comparées le 29/11 : nos fiches sur `main`, le relevé de structure de Fandom du 27/08 (`docs/audits/`), et Fandom interrogé en direct.

### Couverture, type par type

| type                                           | chez Fandom         | chez nous          | part            |
| ---------------------------------------------- | ------------------- | ------------------ | --------------- |
| Personnages                                    | 2 539 pages         | 455                | 18 %            |
| Organisations                                  | 114                 | 17                 | 15 %            |
| Lieux                                          | 415                 | 336                | 81 %            |
| Navires                                        | 145                 | 129                | 89 %            |
| Équipages                                      | 149                 | 139                | 93 %            |
| Armes                                          | 113                 | 106                | 94 %            |
| Fruits du démon                                | 211                 | 210                | complet         |
| Chapitres                                      | jusqu'au ch. 1201   | jusqu'au ch. 1192  | 9 de retard     |
| Épisodes                                       | jusqu'à l'ép. 1180  | jusqu'à l'ép. 1178 | 2 de retard     |
| Volumes, sagas                                 | 116, 11             | 115, 11            | complet         |
| Événements                                     | 26                  | 2                  | 8 %             |
| Races, styles de combat, chansons, jeux, films | 41, 60, 214, 87, 28 | 0                  | aucun importeur |
| Images                                         | 43 168 fichiers     | 3                  | presque rien    |

### Ce qui est importé mais reste vide

Le plus gros manque n'est pas le nombre de fiches, c'est ce qu'il y a dedans. Fandom remplit des champs que nos fiches n'ont presque jamais (taux de Fandom mesurés sur 40 pages par type dans le relevé du 27/08) :

| champ                                      | Fandom                   | chez nous                            |
| ------------------------------------------ | ------------------------ | ------------------------------------ |
| Personnage : équipage ou groupe            | 97 %                     | 5 liens en tout                      |
| Personnage : lieu d'origine, de résidence  | 90 %, 62 %               | aucun lien                           |
| Personnage : métier                        | 100 %                    | 24 %                                 |
| Personnage : prime                         | 62 %                     | 17 %                                 |
| Fruit : qui l'a mangé                      | 100 %                    | 1 lien                               |
| Équipage : capitaine, navire, prime totale | 90 %, 67 %, 69 %         | seulement le nom                     |
| Chapitre : personnages présents            | presque toutes les pages | 0                                    |
| Noms en français                           |                          | 37 fichiers, contre 3 950 en anglais |

Trois causes, toutes réparables :

1. **Les liens n'ont jamais été résolus.** Un importeur ne crée un lien que si la fiche visée existe déjà. Les personnages ont été importés avant les lieux et les équipages, donc leurs liens sont tombés. La passe qui les refait (`edges`) est écrite depuis septembre, mais aucun workflow ne la lance : elle n'a jamais tourné.
2. **La récolte des apparitions dort sur une branche.** Les personnages présents dans les chapitres 1 à 100 sont sur `import/appearances-34503377009` depuis le 10/09, jamais fusionnés. Les chapitres 101 à 1201 n'ont jamais été récoltés.
3. **Le français n'a pas de source.** Aucun importeur ne lit de nom français officiel : le site en français affiche surtout des noms et des titres anglais.

Une quatrième part est voulue : les importeurs refusent une valeur ambiguë plutôt que de deviner. Sa taille se mesure sur les avertissements d'un prochain passage.

### Structure : ce que le schéma ne sait pas encore dire

- 38 types sont déclarés, 19 ont des fiches.
- Les champs utiles que nos importeurs ne lisent pas encore : sur les épisodes, les **premières apparitions dans l'anime** (clé pour le lecteur de l'anime) et les dates de diffusion ; sur les équipages, le capitaine, le navire et la prime ; sur les personnages, le fruit mangé (21 % des fiches Fandom).
- Le relevé de structure date du 27/08, avant les importeurs de septembre : il est à refaire avant de décider des nouveaux champs.

### La chaîne d'import, telle qu'elle est

- **Rien n'a tourné depuis le 10/09.** Aucune PR d'import ouverte ; 35 branches d'import ou de relevé restent sur GitHub, dont la récolte des apparitions.
- **Fandom bouge** : 398 modifications sur 222 pages la semaine dernière. Le registre suit 3 928 pages, mais sans synchro nos fiches s'écartent chaque semaine.
- **api-onepiece** : l'outil est prêt, aucun candidat n'a été produit. **TMDB** : rien.
- **Le déploiement est en panne depuis le 20/11** : même une donnée fusionnée aujourd'hui n'arriverait pas en ligne.

### Ce que ça change à l'ordre des travaux

1. Réparer le déploiement, sinon rien n'arrive en ligne.
2. Relire et fusionner la récolte des apparitions 1 à 100, puis récolter jusqu'au ch. 1201.
3. Donner un workflow à la passe des liens et la lancer type par type. C'est le plus gros gain pour le moins de travail : la donnée est déjà dans les pages que nous lisons.
4. Relancer l'import des personnages en lots qui s'enchaînent jusqu'aux 2 539, puis les organisations.
5. Rattraper les chapitres 1193 à 1201 et les épisodes 1179 et 1180, puis rallumer la synchro chaque semaine.
6. Refaire le relevé de structure, puis ouvrir les types manquants (races, styles de combat, chansons, films, événements).
7. Les noms français officiels, par TMDB et les sources éditoriales.
8. Supprimer les branches mortes une fois fusionné ce qui compte, avec ton accord.

## Les cas particuliers, et la réponse de la refonte

Une refonte se juge sur les cas qui sortent du chemin prévu. Voici ceux qu'il faut tenir, groupés par famille. Les chiffres viennent des données du 29/11.

### Les lecteurs

| cas                                                       | ce qui doit se passer                                                                                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arrivée depuis Google sur une fiche, sans progression     | La fiche montre ce qui est vrai à la première apparition, puis une invitation dans la page : « Dis où tu en es pour voir la suite ». C'est ma proposition pour ta décision n°2. |
| Le résumé affiché par Google                              | La description de chaque page ne parle que du début (nom, première apparition), jamais du dernier statut ni de la dernière prime : sinon le spoil arrive avant même le clic.    |
| Lecteur de l'anime seulement                              | Sa position est un épisode. Un fait daté seulement par un chapitre passe par le lien d'adaptation chapitre vers épisode ; sans ce lien, le fait reste caché par prudence.       |
| Lecteur en avance dans l'anime et en retard dans le manga | Un fait s'affiche dès qu'un des deux axes l'atteint. À confirmer avec toi.                                                                                                      |
| Lien envoyé par un ami plus avancé                        | Le lien n'emporte jamais la position de celui qui l'envoie. Le lecteur garde la sienne ; s'il n'en a pas, on la lui demande avant d'afficher.                                   |
| Lecteur à jour                                            | Rien n'est filtré, mais les titres des dernières sorties restent masqués sur l'accueil pour ceux qui le liront plus tard.                                                       |
| Lecteur qui recule sa position (relecture)                | Tout se réduit sans message ni alerte.                                                                                                                                          |

### Les révélations

| cas                                                           | ce qui doit se passer                                                                                                                              |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fausse mort (Sabo, déjà dans les données)                     | Entre le ch. 585 et le ch. 730 : « présumé mort, selon Luffy et Ace ». À partir du ch. 731 : « vivant », avec « révélé au ch. 731 » dans la frise. |
| Identité cachée                                               | Avant la révélation, seule la fiche de l'alias existe, et chercher l'alias ne mène qu'à elle. Après, l'alias renvoie vers la vraie fiche.          |
| Ce que croient les personnages, ou le monde                   | Une formulation à part (« le monde le croit mort »), jamais présentée comme un fait.                                                               |
| Correction de l'auteur (retcon)                               | On montre la valeur vraie à la position du lecteur ; l'ancienne reste dans la frise, marquée « corrigée plus tard » seulement après la correction. |
| Image qui spoile (portrait d'après l'ellipse, nouvelle forme) | Une image porte sa date comme une valeur ; la fiche choisit la plus récente avant la position du lecteur.                                          |

**Deux fuites trouvées en préparant cette liste.** 14 personnages ont un nom daté du chapitre 1, dont Sabo, Ace et Sanji : un lecteur au ch. 1 voit donc qu'ils existent. Ce sont les dix fiches écrites à la main au début, qui ont mis le ch. 1 par défaut. Et 83 personnages n'ont pas de date du tout, donc sont toujours visibles. La règle proposée : une valeur sans date est cachée dès qu'il y a une progression, et part dans la file de relecture.

### Les données manquantes

| cas                 | aujourd'hui                                                                    | ce qui doit se passer                                                                                 |
| ------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Fiche presque vide  | Beaucoup de personnages n'ont que nom et statut                                | Une mise en page courte, sans sections vides, et le panneau « page incomplète » qui dit ce qui manque |
| Fiche sans liens    | 6 personnages sur 455 ont des liens ; 138 équipages sur 139 n'ont aucun membre | La section disparaît ; le manque est dit une fois, dans le panneau                                    |
| Nom français absent | 10 personnages sur 455 ont une traduction française                            | Le nom d'origine s'affiche, avec une seule mention par page, pas une par élément                      |
| Fiche sans image    |                                                                                | Un monogramme sobre au bon format, pas un avatar générique                                            |

### Les contenus limites

- **Noms longs et noms multiples** : jamais coupés dans un titre, retour à la ligne propre ; les autres noms vont sous le titre, pas dans le titre.
- **Grandes primes** : un seul format partout (« 3 000 000 000 ฿ »), lisible sur téléphone.
- **Hors manga** (films, épisodes ajoutés par l'anime, SBS) : un badge discret « anime seulement » ou « film » sur le fait concerné, comme le prévoit le modèle des canons.

### Les appareils et les contextes

- **Rien de caché ne part dans le HTML.** Un fait masqué seulement à l'écran reste lisible par un lecteur d'écran, par le code source de la page et par Google. À vérifier page par page avec le test automatique décrit plus bas.
- **Téléphone de 320 px** : les tableaux défilent dans leur cadre, jamais la page entière.
- **Connexion lente** : la fine ligne de chargement, puis le squelette ; les pages déjà vues reviennent du cache.
- **Sans JavaScript, et pour les robots** : les pages se lisent, rendues par le serveur.
- **Ancien lien, nom de page changé** : redirection permanente vers la nouvelle adresse, grâce à l'historique des noms.
- **Clavier seul** : tout se fait sans souris, y compris le choix de progression et l'aperçu au survol.

## Plan d'analyses : savoir ce qui marche

Chaque analyse a une question, une mesure, un outil, un rythme et un seuil qui déclenche une action. Une mesure qui ne mène à rien ne se lance pas. Les seuils de départ se règlent après le premier mois de données.

### Les contrôles automatiques

| analyse                      | ce qu'elle vérifie                                                                                                                                               | rythme                                                           | ce qui déclenche une action                                 |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| Test anti-spoil              | Pour chaque arc comme position, l'accueil, les listes, la recherche de 20 noms et 30 fiches : aucun fait daté après la position dans le HTML                     | À chaque PR qui touche le site ou les données, et chaque semaine | Une seule fuite bloque la PR                                |
| Qualité des données          | Fiches par type, valeurs sans date, dates suspectes (ch. 1 pour un personnage arrivé plus tard), fiches sans liens, part traduite en français, doublons          | Chaque semaine                                                   | Une hausse des valeurs sans date, ou un doublon             |
| Exploration complète du site | Chaque adresse du plan du site : code de réponse, liens internes cassés, redirections en chaîne, pages sans lien entrant, titre et description présents          | Chaque semaine                                                   | Toute erreur 500 ou 404 interne                             |
| Vitesse et accessibilité     | Lighthouse et axe sur six pages clés (THI-2042), budgets du socle                                                                                                | À chaque PR                                                      | LCP au-delà de 2,5 s, ou un défaut d'accessibilité bloquant |
| Captures avant et après      | Six pages, trois largeurs, comparées à la version précédente                                                                                                     | À chaque PR qui touche l'interface                               | Un changement non annoncé dans la PR                        |
| Textes                       | Tirets longs, signes de texte généré, attribution (THI-2041)                                                                                                     | À chaque PR                                                      | Un signe trouvé                                             |
| Disponibilité                | Deux sondes Better Stack, santé et accueil, comme le demande le socle ; alerte si un déploiement échoue (le dernier a échoué le 20/11 sans que personne le voie) | En continu                                                       | Une sonde rouge, un déploiement raté                        |

### Les mesures d'usage

Sans bannière de cookies : une mesure d'audience sans cookie (je propose Vercel Web Analytics, déjà chez notre hébergeur ; c'est une décision d'outil), plus la vitesse mesurée chez les vrais visiteurs.

| question                                | mesure                                                                                    | ce qui déclenche une action                                        |
| --------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Le premier écran marche-t-il ?          | Part des premières visites qui choisissent leur position                                  | Moins d'une sur deux : revoir l'écran                              |
| Le site donne-t-il envie de continuer ? | Part des visites qui voient une deuxième page                                             | Une page d'entrée où tout le monde repart                          |
| Revient-on ?                            | Part des visiteurs revenus dans les 7 jours ; usage de « J'ai lu ce chapitre »            | Pas de retour après le bouton : il n'est pas assez visible         |
| La recherche trouve-t-elle ?            | Recherches suivies d'un clic ; liste des recherches sans résultat                         | Chaque recherche sans résultat fréquente devient une fiche à créer |
| Le partage marche-t-il ?                | Liens de progression partagés, puis ouverts                                               | Des partages qui ne sont jamais ouverts                            |
| Le site est-il rapide pour de vrai ?    | LCP, INP et CLS chez les visiteurs                                                        | Au-delà des seuils « bon » de Google                               |
| Google nous trouve-t-il ?               | Search Console chaque mois : pages indexées, requêtes, taux de clic, résumés qui spoilent | Une page clé non indexée, un résumé qui révèle une fin             |

### Les analyses humaines

- **Tests avec des lecteurs**, cinq par profil : celui qui découvre par l'anime, celui qui lit en cours de route, celui qui est à jour. Les mêmes tâches avant et après la refonte : régler sa position, savoir qui est un personnage sans se faire spoiler, trouver le fruit d'un personnage, partager sa progression. On note la réussite, le temps et chaque spoil subi.
- **Test de cinq secondes sur l'accueil** : ce que les gens ont retenu de ce qu'est le site.
- **Test du menu** : retrouver dix choses avec les cinq entrées, sans le reste du site.
- **Bouton « Signaler une erreur ou un spoil »** sur chaque fiche, qui alimente la file du dashboard ; le nombre de signalements par semaine est suivi.
- **20 fiches tirées au hasard chaque mois**, relues contre l'œuvre : le taux d'erreur dit si la relecture tient.
- **Concurrents chaque trimestre** : onenoobiece, Fandom et deux autres, sur les mêmes tâches que les tests lecteurs.

### Le calendrier

| quand                                | quoi                                                                   |
| ------------------------------------ | ---------------------------------------------------------------------- |
| À chaque PR                          | Anti-spoil, vitesse et accessibilité, captures, textes                 |
| Chaque lundi                         | Exploration du site, qualité des données, un court rapport dans le fil |
| Chaque mois                          | Usage, Search Console, 20 fiches relues                                |
| Chaque trimestre                     | Tests lecteurs, concurrents                                            |
| Avant et après chaque planche livrée | Les mesures de la page concernée, comparées                            |

Ce qui se lance sans code : l'exploration du site, la qualité des données et une vérification anti-spoil dans le navigateur peuvent tourner chaque lundi dès maintenant, sur le site en ligne. Le reste demande du code, donc la reprise du projet (THI-2348).

## Ce que tu dois trancher

Trois choix, dans l'ordre où ils bloquent.

1. **Reprendre ou mettre en pause** (THI-2348, avant le 04/12). La refonte n'a de sens que si l'app reprend. Mon avis : l'étape 1 vaut le coup même en pause, parce qu'un site qui spoile en promettant le contraire nuit à la marque.
2. **Que montrer à un visiteur sans progression ?** Aujourd'hui, tout (ADR-123, choix assumé). Trois options : tout montrer avec un bandeau plus visible ; ne montrer par défaut que East Blue jusqu'à ce qu'il choisisse ; lui demander sa position à la première fiche ouverte. Ma recommandation : la troisième, avec « Tout afficher » en un clic, parce qu'elle protège le débutant venu de Google sans gêner le lecteur à jour.
3. **Jusqu'où vont les animations ?** Le socle interdit les transitions de page et le mouvement à l'arrivée (`code/interface.md`). Le plan reste dans ce cadre. Si tu veux plus, par exemple la carte qui s'agrandit en fiche au clic, il faut changer la règle du socle pour toutes les apps.
