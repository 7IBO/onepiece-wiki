# Déploiement

Comment les deux applications arrivent en ligne, et ce qui ne peut se
vérifier que sur la plateforme.

> **Règle du projet** (`/CLAUDE.md`, définition du « done », point 7) : la
> configuration de déploiement : `vercel.json`, preset nitro,
> `NITRO_PRESET` : **ne peut pas être vérifiée en local**. Elle ne se
> prouve que sur la plateforme. Ne jamais la merger à l'aveugle : la
> production se vérifie juste après le merge (`docs/regles.md`). Rappel
> de l'incident #23 : un changement de `buildCommand` passait tous les
> checks locaux et cassait le déploiement Vercel.

## 1. État actuel

| Application      | Déployée ? | Runtime | Notes                                                |
| ---------------- | ---------- | ------- | ---------------------------------------------------- |
| `apps/dashboard` | oui        | Node    | projet `one-piece-wiki-v4-dashboard`, TanStack Start |
| `apps/web`       | oui        | Node    | projet `one-piece-wiki-v4-web`, Next.js (ADR-141)    |

Chaque application a son projet Vercel, dont la racine est son dossier :
le site lit `apps/web/vercel.json`, le dashboard `apps/dashboard/vercel.json`,
qui ne fixe que l'installation et laisse le reste aux réglages du projet.
Le `vercel.json` de la racine du dépôt n'est lu par aucun des deux.

Les deux installent avec la version de Bun du dépôt et sans toucher au
lockfile (`bunx bun@<version> install --frozen-lockfile`) : Vercel ignore
`packageManager` et prend sinon son propre Bun. La version se change au
même moment dans `package.json` (`@types/bun` compris), `ci.yml` et ces
deux fichiers. Elle ne
vaut que pour l'installation : la construction garde le Bun de Vercel.

## 2. Le runtime : Node, depuis Next.js

Depuis ADR-141 (26/12), le site est une application Next.js : Next se
construit et se sert sous Node, et `apps/web/vercel.json` ne déclare plus
`bunVersion` : les deux applications tournent sous Node. La base se lit avec
`node:sqlite`, sans option depuis Node 22.13, sans dépendance native ;
le projet Vercel tourne en Node 24.x, épinglé dans le code par
`engines.node` de `apps/web/package.json` (un réglage du tableau de bord
ne le change donc plus en silence) ;
sous Bun (tests, scripts), `bun:sqlite` prend le relais
(`apps/web/server/sqlite.ts`). Le build de la base (`packages/db-builder`)
reste sous Bun. La contingence `better-sqlite3` d'ADR-012 reste au
placard.

## 3. Embarquer la base dans le bundle : résolu

Deux défauts se cachaient l'un derrière l'autre. Les deux sont corrigés.

### 3.0 La base n'était même pas construite

Le premier `buildCommand` posé dans `vercel.json` était
`bun run -F @onepiece-wiki/web build`. **`bun run -F` court-circuite
turbo** : il exécute le script du paquet et ignore le graphe de tâches,
donc la dépendance déclarée
(`@onepiece-wiki/web#build` → `@onepiece-wiki/db-builder#build:db`)
ne s'exécutait jamais. Sur Vercel, `dist/onepiece.db` n'était pas
seulement mal embarqué : **il n'existait pas**.

En local le défaut était invisible, la base traînant d'un
`bun run build:db` antérieur.

Le `buildCommand` passe donc par turbo, qui honore la dépendance :

```
cd ../.. && bunx turbo run build --filter=@onepiece-wiki/web
```

### 3.1 L'artefact n'était pas embarqué

Nitro trace les `import`. `server/db.ts` localise la base par une
**remontée d'arborescence à l'exécution** (`resolveDbPath`), invisible
pour tout bundler. Le `.db` n'était donc pas tracé dans le déploiement,
et le serveur mourait sur :

```
SQLite artifact not found at /var/task/dist/onepiece.db
```

Depuis ADR-141, `next.config.ts` le déclare à Next
(`outputFileTracingIncludes`, avec les fichiers de schéma), qui le copie
dans la fonction à la même place sous la racine du dépôt : la remontée
existante le trouve, aucune variable d'environnement n'est nécessaire,
`ONEPIECE_DB_PATH` reste une échappatoire optionnelle. (Avant, sous
nitro, `scripts/bundle-db.ts` le copiait à côté de l'entrée serveur.)

### 3.2 L'artefact n'était pas autonome

Découvert en testant 3.1 : `dist/onepiece.db` faisait **4 Ko et
contenait zéro table**. Le db-builder ouvrait la base en
`journal_mode = WAL` et ne checkpointait jamais, donc les 543 Ko de
données vivaient dans `dist/onepiece.db-wal`.

Tout fonctionnait en local **uniquement parce que le fichier annexe se
trouvait à côté**. Le premier transport du seul `.db` livrait une base
vide : c'est ce qui s'est produit au premier essai de bundling.

`packages/db-builder/src/writer.ts` termine désormais par
`wal_checkpoint(TRUNCATE)` puis `journal_mode = DELETE` : l'artefact
est un fichier unique et autonome, sans annexes. WAL n'apportait rien à
une base lue en seule lecture.

**Vérifié de bout en bout** : base de la racine masquée, serveur
construit démarré, `/`, `/search?q=luffy`, `/character/monkey-d-luffy`
et `/manga-chapter/chapter-1044` répondent tous 200 avec du vrai
contenu.

### ⚠️ Le raccourci à ne surtout pas prendre

Copier `dist/onepiece.db` dans `apps/web/public/` le rendrait
**téléchargeable publiquement**. La base contient l'intégralité du
corpus, tous curseurs confondus : n'importe qui pourrait l'ouvrir et
lire ce qui se passe mille chapitres plus loin. Le filtrage anti-spoil
n'a de valeur que parce qu'il est fait côté serveur.

## 4. Ce que le mainteneur doit faire sur la plateforme

Ces étapes ne sont pas scriptables depuis le dépôt :

1. **Créer un second projet Vercel** sur `7IBO/one-piece-wiki-v4`. ✅ fait
2. Régler sa **Root Directory** sur `apps/web`, et activer **« Include
   files outside the root directory »** : le build a besoin des
   workspaces et de `/data`. ✅ fait
3. **Laisser les trois overrides ÉTEINTS** (Build Command, Output
   Directory, Install Command) : `apps/web/vercel.json` fournit les
   commandes et fait autorité. Un override **activé mais vide** n'est
   pas neutre : Vercel l'interprète comme « la sortie est la Root
   Directory » et a publié `apps/web/` **en statique**, servant le code
   source et renvoyant 404 sur toutes les routes.
4. Brancher le domaine sur ce projet, **pas** sur celui du dashboard.
   ✅ fait : `onepiece.wiki` sert la production (`www` et l'adresse
   `vercel.app` y redirigent en 301, constaté le 09/12/2026) ; c'est
   l'origine des adresses canoniques et du sitemap (`docs/SEO.md`).
   L'ancien domaine `one-piece.wiki` et son `www` redirigent en 301
   vers `onepiece.wiki` (réglage des domaines Vercel, constaté le
   26/12/2026).
5. Le dashboard répond sur `dashboard.onepiece.wiki` depuis le
   26/12/2026. `DASHBOARD_PUBLIC_URL` du projet dashboard donne l'URL de
   rappel OAuth GitHub et l'adresse où l'on revient après la connexion ;
   il est lu au démarrage, donc un changement ne vaut qu'au déploiement
   suivant. L'origine CORS du bucket R2 ne suit pas cette variable :
   elle est posée à part (`bun run setup:r2-cors`, qui remplace toute la
   liste) et compte aujourd'hui les deux adresses du dashboard.
   `dashboard.one-piece.wiki` et `one-piece-wiki-v4-dashboard.vercel.app`
   servent encore le dashboard sans redirection ; le cookie de session
   ne vaut que pour l'adresse où il a été posé.
   Retour arrière : remettre l'ancienne valeur de `DASHBOARD_PUBLIC_URL`
   et redéployer ; l'ancienne URL de rappel reste enregistrée dans
   l'application GitHub tant que les anciennes adresses sont branchées.

`ONEPIECE_DB_PATH` n'est **pas** nécessaire : le traçage de Next place
l'artefact là où la résolution le cherche déjà.

## 5. Fermé aux moteurs jusqu'au lancement

Tranché le 10/12, Thibault peut le rouvrir : un site pas fini
n'est pas indexé. Les deux projets Vercel (`apps/web` et
`apps/dashboard`) le disent de la même façon, dans le code :

- un en-tête `X-Robots-Tag: noindex, nofollow` sur toutes les réponses :
  sur le site, par `headers()` dans `apps/web/next.config.ts` ; sur le
  dashboard, par une `routeRules` de nitro dans `vite.config.ts` ;
- sur le site, un `robots.txt` en 200 qui laisse explorer (`Allow: /`,
  sans sitemap), par la route `src/app/robots.txt/route.ts` (`docs/SEO.md`). Un
  `Disallow` empêcherait Google de relire les pages et d'y voir le
  `noindex` : l'accueil déjà indexé de `one-piece.wiki` y resterait ;
- sur le dashboard, `public/robots.txt` répond `Disallow: /` (tranché
  le 13/12, Thibault peut le rouvrir) : un outil
  d'administration n'a rien à indexer, et les robots y faisaient 98 %
  des appels de fonction du 4 au 13/12.

Pas de `sitemap.xml` sur le site : tant que `SITEMAP_OPENING.start`
(`apps/web/server/sitemap.ts`) vaut `null`, l'adresse répond 404 et
`robots.txt` ne nomme aucun sitemap.

Le jour du lancement : retirer le `noindex` de `next.config.ts` (les
en-têtes de sécurité y restent), donner à
`SITEMAP_OPENING.start` la date du jour (les fiches s'ouvrent alors par
paliers, `docs/SEO.md`), ajouter la propriété Search Console et y
envoyer le sitemap.

Vérifier après chaque déploiement :
`curl -sI https://onepiece.wiki/ | grep -i x-robots` et
`curl -s https://onepiece.wiki/robots.txt`.

### En-têtes de sécurité

Les deux applications envoient les mêmes sur chaque réponse : pas de
devinette du type de fichier, pas de cadre, caméra, micro et position
fermés, l'adresse d'origine seule vers un autre site, et une politique de
contenu réduite à `object-src`, `base-uri` et `frame-ancestors`. Elle ne
limite pas les scripts : Next et TanStack Start écrivent les leurs dans la
page. La liste est dans `security-headers.ts` de chaque application, et
un test compare les deux. HSTS vient de Vercel. Seule exception, lue sur
l'aperçu du 29/12 : les fichiers `/assets/` du dashboard n'ont que leur
règle de cache, que nitro écrit avant la nôtre.

### Journal SEO

Une ligne par variable changée, avec la date et la valeur avant et après.

| Date  | Variable                  | Avant                   | Après                                    |
| ----- | ------------------------- | ----------------------- | ---------------------------------------- |
| 10/12 | Indexation (deux projets) | ouverte, robots.txt 500 | `noindex, nofollow`, robots 200          |
| 13/12 | robots.txt du dashboard   | `Allow: /`              | `Disallow: /`                            |
| 29/12 | robots.txt du site        | un seul groupe          | robots d'IA ralentis, outils SEO refusés |

## 6. Contrainte de fond à garder en tête

Le corpus est lu depuis un fichier SQLite embarqué dans le déploiement.
C'est parfait pour de la donnée de référence qui ne change qu'au build,
ce qui est exactement notre modèle (`/data` en JSON est la source de
vérité ; SQLite est dérivé et jetable ; on n'écrit jamais dedans à
l'exécution).

En revanche, dès qu'on ajoutera des **comptes utilisateurs** (progression
personnelle, favoris, profil : cf. `VISION.md` §5.3), cette donnée-là
sera _mutable et par utilisateur_. Elle ne peut pas vivre dans un
artefact de build en lecture seule, ni dans `/data`. Il faudra un
véritable stockage d'exécution, et ce sera une décision d'architecture à
part entière, à consigner en ADR.

## 7. Fluid compute, région, base

Tranché le 13/12, Thibault peut le rouvrir :

- `apps/web/vercel.json` déclare `"fluid": true` : Fluid compute
  facture le CPU actif et partage une instance entre requêtes. Le
  dashboard suit le réglage de son projet, éteint au 29/12 ;
- les fonctions restent à `iad1`, et il n'y a pas de pool de connexions
  à borner : aucune base de données n'est derrière. Le site lit le
  SQLite embarqué dans son bundle (une seule ouverture en lecture par
  instance, `apps/web/server/db.ts`), le dashboard lit et écrit par
  l'API de GitHub, servie depuis les États-Unis.
