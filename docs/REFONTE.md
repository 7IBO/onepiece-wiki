# Refonte du site public : direction et conditions de qualité

Tranché le 01/12/2026, d'après l'audit du site et des données du 29/11
(document « OnePiece.wiki : audit du site et plan de refonte »,
https://claude.ai/artifact/ESrme42ForGrWvxMQR5R8m). La décision de fond
est ADR-134.

Ce fichier fait foi pour tout travail sur `apps/web`. Il ne remplace pas
la calibration du goût de `VISION.md` §4 : il s'appuie dessus. Là où les
deux semblent diverger, `VISION.md` §4 gagne et ce fichier se corrige.

## 1. La direction

**Le wiki qui sait où tu en es.** Chaque page répond d'abord à « qu'est-ce
que je sais, là où j'en suis ? ». La position du lecteur est la colonne
vertébrale du site, pas un réglage dans un coin.

### Ce qui ne change pas

Tout l'acquis de `VISION.md` §4 et des planches `design/v2` :

- l'image est l'interface ; fond sombre, mode sombre seul ;
- Archivo pour la voix de marque, Inter pour la donnée ;
- les trois rôles de couleur de `styles.css` : l'or pour ce qui est vrai
  pour le lecteur maintenant (valeur courante, onglet actif, action
  principale), l'or désaturé pour les liens, le vermillon réservé à la
  rupture (mort, contradiction, correction) ;
- la teinte par entité (ADR-103, ADR-111), qui colore l'ambiance et
  jamais le sens ;
- pas de barre de progression dans l'en-tête.

### Ce qui change

1. **La position se voit et se règle partout.** Un bouton dans l'en-tête
   (« Ch. 1044 · Wano »), un premier écran « Où en es-tu ? » à la
   première visite, et un bouton « J'ai lu ce chapitre » sur chaque
   chapitre et chaque épisode, qui avance la position.
2. **Sans position déclarée, une fiche montre l'état à la première
   apparition de l'entité**, puis invite à dire où on en est. Les listes
   et la recherche gardent la règle d'ADR-123. Détail et raisons dans
   ADR-134.
3. **Rien de caché ne part dans la page.** Ni dans le HTML, ni dans les
   données envoyées au navigateur pour l'hydratation. Ce qui est masqué
   n'existe pas pour ce lecteur.
4. **Une valeur sans date est cachée dès qu'une position est déclarée**,
   et part dans la file de relecture du dashboard.
5. **Une navigation courte.** En-tête à quatre éléments (logo, recherche,
   position, langue) ; menu à cinq entrées au plus (Personnages, Fruits,
   Équipages, Lieux, Histoire), ordonné par des ids connus sous ADR-091 ;
   barre en bas sur téléphone (Accueil, Chercher, Parcourir, Ma
   progression).
6. **Une page par question.** L'accueil sert à reprendre (position, arc
   suivant, personnages de l'arc en cours, sorties récentes au titre
   masqué) ; la fiche met l'état à ta position en tête et la frise « ce
   qui change » au centre ; le chapitre montre qui est présent et
   propose d'avancer.

### Ce qui est refusé

- L'ADN « web app à composants » que `VISION.md` §4 nomme : cartes
  arrondies flottantes, pastilles partout, grilles uniformes, accents
  lumineux.
- Les transitions de page, les ronds qui tournent, les animations qui
  partent seules.
- Le cache-spoiler cliquable ou flouté : un contenu caché n'est pas
  envoyé, il n'est pas voilé.
- Tout compteur de ce qui est caché (« 312 personnages masqués »).

## 2. Les conditions de qualité

Une PR qui touche `apps/web` les tient. Celles marquées **bloquant**
refusent la PR.

### Anti-spoil

- **Bloquant.** Un test automatique règle la position sur trois arcs
  (début, milieu, fin de l'œuvre), rend l'accueil, une liste par type, la
  recherche et une fiche par type, et vérifie qu'aucun fait daté après la
  position n'apparaît dans la réponse du serveur, données d'hydratation
  comprises.
- **Bloquant.** La description d'une page (balise `description`, partage)
  ne parle que de la première apparition : jamais le dernier statut, la
  dernière prime ou un nom révélé plus tard.
- Un lien partagé n'emporte jamais la position de celui qui l'envoie.
- Une image porte sa date comme une valeur ; une fiche affiche la plus
  récente avant la position.

### Vitesse

Budgets du socle, mesurés par Lighthouse en mobile sur 4G lente, sur
l'accueil, une liste et une fiche :

- **Bloquant.** LCP sous 2,5 s.
- INP sous 200 ms et CLS sous 0,1 chez les vrais visiteurs, une fois la
  mesure en place.
- Rien ne s'affiche en attente avant 300 ms ; ensuite une fine ligne en
  haut, puis un squelette à la forme du contenu.

### Accessibilité

- **Bloquant.** Aucun défaut bloquant d'axe sur les pages touchées.
- Contraste AA partout ; focus or visible au clavier ; cibles de 44 px
  sur téléphone.
- Tout se fait au clavier, y compris le choix de position et l'aperçu au
  survol (qui devient un appui long sur écran tactile).

### États et largeurs

- Chaque page tient ses états : vide, peu, beaucoup, incomplet,
  chargement, erreur. La grille pages × états vit dans `docs/design.md`,
  créé avec la première planche.
- Vérifié à 390 et 1280 px. Un tableau défile dans son cadre, jamais la
  page entière.
- Une fiche n'affiche aucune section vide : le panneau « page
  incomplète » dit une fois ce qui manque.

### Mouvement

- Trois durées : 120 ms pour un survol, 200 ms pour ouvrir un panneau,
  250 ms pour un dialogue ; courbe qui ralentit à l'arrivée.
- Le mouvement suit un geste. Tout s'arrête sous
  `prefers-reduced-motion`.
- Un seul moment marqué : la position qui avance (bref éclat or sur le
  bouton de l'en-tête).

### Textes

- **Bloquant.** Aucun tiret long ni signe de texte généré dans
  l'interface (`apps/web/src/lib/chrome.ts` en compte 14 au 29/11).
- Pas de libellé en capitales espacées.
- Un nom français officiel quand il existe ; sinon le nom d'origine, avec
  une seule mention par page.

### Référencement

- Chaque page a un titre, une description et une adresse canonique.
- `sitemap.xml` et `robots.txt` répondent 200 (500 au 29/11, parce que la
  route `/$type` les prend pour des types).
- Fil d'Ariane sur chaque fiche ; une adresse qui change redirige.

## 3. Comment une refonte visible avance

1. Une planche sur la toile « Propositions » avant le code : avant et
   après, 390 et 1280 px, les états touchés (`code/design.md` du socle).
2. Le code suit la planche et tient les conditions ci-dessus.
3. Thibault valide ce qui part en production.

Ordre des planches : navigation et position (en-tête, barre du bas,
premier écran, choix de position) ; fiche personnage ; accueil ; liste et
recherche ; chapitre et épisode avec « J'ai lu ce chapitre » ; erreurs,
vides et 404.

## 4. Ordre des travaux

1. Réparer le déploiement du site : en échec depuis le 20/11, rien de
   fusionné n'arrive en ligne.
2. La passe des liens (équipages, fruits, lieux) et la récolte des
   apparitions : la donnée est dans les pages Fandom déjà lues, mais
   aucun workflow ne la lance.
3. L'accueil servi du cache, LCP sous 2,5 s.
4. Les contrôles du socle, puis le test anti-spoil de la partie 2.
5. Les fuites relevées le 29/11 : fiches de Sabo et d'Ace ouvertes au
   ch. 50, noms présents dans les données d'hydratation, 14 noms datés du
   ch. 1 (dont Sabo, Ace et Sanji, à tort), 83 personnages sans date.
6. Les planches, dans l'ordre de la partie 3, puis leur code.
7. Les données : import des personnages jusqu'au bout, rattrapage des
   chapitres et épisodes, synchro chaque semaine, relevé de structure à
   refaire, noms français.

## 5. La mesure

Une tâche planifiée relit chaque lundi les données, le site en ligne, les
fuites sur trois positions et le dernier déploiement, et poste un court
rapport. Le plan d'analyses complet (usage, tests avec des lecteurs,
Search Console) est dans le document d'audit.
