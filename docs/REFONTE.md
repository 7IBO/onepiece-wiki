# Refonte du site public : direction et conditions de qualité

> **26/12/2026.** La direction visuelle de ce fichier (palette, typo,
> jetons de `styles.css`) est remplacée par celle que Thibault a suivie
> du 16 au 26/12 : `docs/design-system.md` et `apps/web/src/app/globals.css`
> (ADR-141). Ses conditions de qualité d'une PR restent valables. Là où
> il parle de couleur, de typo ou de `styles.css`, `design-system.md` gagne.

Tranché le 01/12/2026, d'après l'audit du site et des données du 29/11
(`docs/audits/2026-11-29-audit-site-et-refonte.md`). La décision de fond
est ADR-134.

Ce fichier fait foi pour tout travail sur `apps/web`. Il s'appuie sur la
calibration du goût de `VISION.md` §4 sans la remplacer. Pour la
couleur, ADR-112 et l'en-tête du bloc `@theme` de
`apps/web/src/styles.css` font foi : le passage de `VISION.md` §4 qui
fait du vermillon la couleur interactive date d'ADR-111 et est dépassé.
Là où ce fichier et `VISION.md` §4 divergent sur autre chose, `VISION.md`
gagne et ce fichier se corrige.

## 1. La direction

**Le wiki qui sait où tu en es.** Chaque page répond d'abord à « qu'est-ce
que je sais, là où j'en suis ? ». La position du lecteur est la colonne
vertébrale du site, pas un réglage dans un coin.

### Ce qui ne change pas

L'acquis de `VISION.md` §4 et des planches `design/v2`, sauf leurs
libellés en capitales espacées (voir « Ce qui est refusé ») :

- l'image est l'interface ; fond sombre, mode sombre seul ;
- Archivo pour la voix de marque, Inter pour la donnée ;
- les trois rôles de couleur d'ADR-112 : l'or pour ce qui est vrai pour
  le lecteur maintenant (valeur courante, onglet actif, action
  principale), l'or désaturé pour les liens, le vermillon réservé à la
  rupture (mort, contradiction, correction) ;
- la teinte par entité (ADR-103, ADR-111, ADR-112), qui colore
  l'ambiance et jamais le sens ;
- pas de barre de progression dans l'en-tête.

### Ce qui change

1. **La position se voit et se règle partout.** Un bouton dans l'en-tête
   (« Ch. 1044 · Wano »), un premier écran « Où en es-tu ? » à la
   première visite, et un bouton « J'ai lu ce chapitre » sur chaque
   chapitre et chaque épisode, qui avance la position.
2. **Sans position déclarée, rien ne dit plus que la première
   apparition.** Une fiche montre l'état à la première apparition de son
   entité, puis invite à dire où on en est. Les listes, l'accueil et la
   recherche gardent toutes les entités (ADR-123), mais leurs cartes
   n'affichent ni statut ni épithète. Détail et raisons dans ADR-134.
3. **Rien de caché ne part dans la page.** Ni dans le HTML, ni dans les
   données envoyées au navigateur pour l'hydratation. Ce qui est masqué
   n'existe pas pour ce lecteur.
4. **Ce que rien ne date se cache dès qu'une position est déclarée**,
   jusqu'à ce que le lecteur soit au dernier chapitre et au dernier
   épisode (tranché le 27/12, ADR-142, Thibault peut le rouvrir). Les
   unes et les autres iront dans la file de relecture du dashboard :
   - une fiche de l'histoire sans date sort des listes, de la recherche,
     des liens et des compteurs ; sa page dit qu'elle n'est pas encore
     placée dans l'histoire et à quel chapitre et quel épisode elle
     s'ouvre. Les fiches du monde réel (une plateforme, une société, une
     référence) et les cartes de databook, connues par leur seul numéro,
     restent ouvertes ;
   - la valeur d'une propriété marquée `spoiler_sensitive` (statut,
     prime, classe, profession) que rien ne place dans l'histoire, sans
     date ou datée par une carte de databook, ne s'ouvre qu'au dernier
     chapitre et au dernier épisode, même sur une fiche ouverte sans
     position, qui s'arrête à un chapitre (ADR-143) ; datée par un SBS,
     elle s'ouvre au dernier chapitre de son volume. Une valeur sans date
     qui ne dit rien de l'histoire (un nom, un anniversaire, une date de
     sortie) reste affichée.
5. **Une navigation courte.** L'en-tête porte quatre éléments (logo,
   recherche, position, langue). Le menu a cinq entrées au plus
   (Personnages, Fruits, Équipages, Lieux, Histoire), ordonnées par des
   ids connus sous ADR-091 : sur ordinateur, une rangée de liens sous
   l'en-tête ; sur téléphone, l'entrée « Parcourir » d'une barre en bas
   (Accueil, Chercher, Parcourir, Ma progression).
6. **Une page par question.** L'accueil sert à reprendre (position, arc
   suivant, personnages de l'arc en cours, sorties récentes au titre
   masqué) ; la fiche met l'état à ta position en tête et la frise « ce
   qui change » au centre ; le chapitre montre qui est présent et
   propose d'avancer.

### Ce qui est refusé

- L'ADN « web app à composants » que `VISION.md` §4 nomme : cartes
  arrondies flottantes, pastilles partout, grilles uniformes, accents
  lumineux.
- Les libellés en capitales espacées (« PRIME », « STATUT ») : les
  planches `design/v2` en portent, ce point des planches est abandonné.
- Les transitions de page, les ronds qui tournent, les animations qui
  partent seules.
- Le cache-spoiler cliquable ou flouté : un contenu caché n'est pas
  envoyé, il n'est pas voilé.
- Tout compteur de ce qui est caché (« 312 personnages masqués »).

## 2. Les conditions de qualité

Une PR qui touche `apps/web` les tient. Une condition marquée
**bloquant** refuse la PR à partir du moment où son contrôle existe ;
avant, la relecture la vérifie à la main.

### Anti-spoil

- **Bloquant**, dès que le test existe (partie 4, étape 4). Un test
  automatique rend l'accueil, une liste par type, la recherche de dix
  noms et une fiche par type, sans position et à trois positions qui
  précèdent chacune une révélation connue : ch. 50, ch. 580 (avant
  l'apparition de Sabo) et ch. 1043 (avant Nika). Il vérifie que la réponse du
  serveur, données d'hydratation et balise `description` comprises, ne
  contient aucun fait daté après la position, ou après la première
  apparition de l'entité quand il n'y a pas de position.
- Un lien partagé n'emporte jamais la position de celui qui l'envoie.
- Une image porte sa date comme une valeur ; une fiche affiche la plus
  récente avant la position.

### Vitesse

Budgets du socle (`socle:rules`, performance), mesurés par Lighthouse en mobile sur
4G lente, sur la prévisualisation de la PR : l'accueil, une liste et une
fiche.

- **Bloquant.** La PR ne dégrade pas le LCP de ces trois pages. Une fois
  l'accueil servi du cache, la condition devient : LCP sous
  2,5 s.
- CLS sous 0,05 ; INP sous 200 ms chez les vrais visiteurs, une fois la
  mesure en place.
- Rien ne s'affiche en attente avant 300 ms ; ensuite une fine ligne en
  haut, puis un squelette à la forme du contenu.

### Accessibilité

- **Bloquant**, dès qu'axe tourne dans Playwright en CI.
  Aucune nouvelle violation « serious » ou « critical » sur les pages
  touchées.
- Contraste AA partout ; focus or visible au clavier ; cibles de 44 px
  sur téléphone.
- Tout se fait au clavier, y compris le choix de position et l'aperçu au
  survol (qui devient un appui long sur écran tactile).

### États, largeurs et captures

- Chaque page tient ses états : vide, peu, beaucoup, incomplet,
  chargement, erreur. La grille pages × états vit dans `docs/design.md`,
  créé avec la première planche.
- **Bloquant.** Une PR qui change une page montre ses captures avant et
  après, à 390 et 1280 px (`code/review.md` du socle).
- Un tableau défile dans son cadre, jamais la page entière.
- Une fiche n'affiche aucune section vide : le panneau « page
  incomplète » dit une fois ce qui manque.

### Mouvement

- Trois durées : 150 ms pour un survol, 200 ms pour ouvrir un panneau,
  250 ms pour un dialogue ; courbe qui ralentit à l'arrivée.
- Le mouvement suit un geste. Tout s'arrête sous
  `prefers-reduced-motion`.
- Quand la position avance, le bouton de l'en-tête change de valeur par
  un fondu de 150 ms, sans effet lumineux.

### Textes

- **Bloquant**, dès que le contrôle des textes tourne en CI.
  La PR n'ajoute aucun tiret long et aucun libellé en capitales espacées
  dans l'interface. Au 01/12, `apps/web/src/lib/chrome.ts` porte 26
  tirets longs (13 par langue), plus celui des titres de page
  et deux libellés d'accessibilité ; le code
  porte encore huit libellés en capitales.
- Un nom français officiel quand il existe. Sinon le nom d'origine
  s'affiche, et une seule note par page dit que les noms français
  manquent, au lieu d'un signe sur chaque nom.

### Référencement

- Chaque page a un titre, une description et une adresse canonique (au
  29/11, aucune n'a de description ni d'adresse canonique).
- `sitemap.xml` et `robots.txt` répondent 200 (500 au 29/11 : la route
  `/$type` les prend pour des types).
- Fil d'Ariane sur chaque fiche ; une adresse qui change redirige.

## 3. Comment une refonte visible avance

1. Une planche sur la toile « Propositions » avant le code : avant et
   après, 390 et 1280 px, les états touchés (`code/design.md` du socle).
2. Le code suit la planche et tient les conditions ci-dessus.
3. Thibault valide ce qui part en production.

Ordre des planches : navigation et position (en-tête, menu, barre du
bas, premier écran, choix de position) ; fiche personnage ; accueil ;
liste et recherche ; chapitre et épisode avec « J'ai lu ce chapitre » ;
erreurs, vides et 404.

## 4. Ordre des travaux

1. Réparer le déploiement du site : en échec depuis le 20/11, rien de
   fusionné n'arrive en ligne.
2. La passe des liens (équipages, fruits, lieux) et la récolte des
   apparitions : la donnée est dans les pages Fandom déjà lues, mais
   aucun workflow ne la lance.
3. L'accueil servi du cache, LCP sous 2,5 s.
4. Les contrôles du socle, puis le test
   anti-spoil de la partie 2.
5. Les fuites relevées le 29/11 : fiches de Sabo et d'Ace ouvertes au
   ch. 50, noms présents dans les données d'hydratation, noms datés à
   tort du ch. 1 (Sabo, Ace, Sanji et d'autres), 83 personnages sans
   date.
6. Le nettoyage des textes : tirets longs, libellés en capitales.
7. Les planches, dans l'ordre de la partie 3, puis leur code.
8. Les données : import des personnages jusqu'au bout, rattrapage des
   chapitres et des épisodes, synchro chaque semaine, relevé de
   structure à refaire, noms français.

## 5. La mesure

Une tâche planifiée relit chaque lundi les données, le site en ligne, les
fuites sur trois positions et le dernier déploiement, et poste un court
rapport. Le plan d'analyses complet (usage, tests avec des lecteurs,
Search Console) est dans l'audit, partie « Plan d'analyses ».
