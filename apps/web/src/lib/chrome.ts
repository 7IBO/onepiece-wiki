/**
 * Chrome microcopy for the public wiki app: the ONLY strings the app
 * hardcodes (navigation, headings, states). Every content label
 * (entity types, properties, vocabularies, relation directions) comes
 * from the schema catalogue or the SQLite artifact, resolved
 * server-side in `server/views.ts`. Writing rules: docs/REFONTE.md.
 */
export type Locale = 'en' | 'fr';

const STRINGS = {
  siteName: { en: 'onepiece.wiki', fr: 'onepiece.wiki' },
  searchPlaceholder: {
    en: 'Search the wiki',
    fr: 'Rechercher dans le wiki',
  },
  search: { en: 'Search', fr: 'Rechercher' },
  searchNoResult: {
    en: 'Nothing matches up to your position.',
    fr: 'Rien ne correspond jusqu’à ta position.',
  },
  searchHint: {
    en: 'Names, epithets, chapter titles. Nothing past your position is searched.',
    fr: 'Noms, surnoms, titres de chapitre. Rien après ta position n’est cherché.',
  },
  searchHintAll: {
    en: 'Names, epithets, chapter titles.',
    fr: 'Noms, surnoms, titres de chapitre.',
  },
  searchNoResultAll: { en: 'Nothing matches.', fr: 'Rien ne correspond.' },
  searchAll: { en: 'All results', fr: 'Tous les résultats' },
  searchResults: { en: 'Results', fr: 'Résultats' },
  searchTitle: { en: 'Search', fr: 'Recherche' },
  searchCount: { en: '{n} results up to your position', fr: '{n} résultats jusqu’à ta position' },
  searchCountApprox: {
    en: '{n} close results up to your position',
    fr: '{n} résultats proches jusqu’à ta position',
  },
  searchCountAll: { en: '{n} results', fr: '{n} résultats' },
  searchCountOne: { en: 'One result up to your position', fr: 'Un résultat jusqu’à ta position' },
  searchCountOneAll: { en: 'One result', fr: 'Un résultat' },
  searchCountOneApprox: {
    en: 'One close result up to your position',
    fr: 'Un résultat proche jusqu’à ta position',
  },
  searchCountOneApproxAll: { en: 'One close result', fr: 'Un résultat proche' },
  searchCountTop: {
    en: 'The {n} best results up to your position',
    fr: 'Les {n} meilleurs résultats jusqu’à ta position',
  },
  searchCountTopAll: { en: 'The {n} best results', fr: 'Les {n} meilleurs résultats' },
  searchCountApproxAll: { en: '{n} close results', fr: '{n} résultats proches' },
  paletteKeys: {
    en: '↑ ↓ to move · Enter to open · Esc to close',
    fr: '↑ ↓ pour choisir · Entrée pour ouvrir · Échap pour fermer',
  },
  skip: { en: 'Skip to content', fr: 'Aller au contenu' },
  close: { en: 'Close', fr: 'Fermer' },
  menuOpen: { en: 'Wiki sections', fr: 'Sections du wiki' },
  menuClose: { en: 'Close the sections', fr: 'Fermer les sections' },
  railLabel: { en: 'The wiki', fr: 'Le wiki' },
  home: { en: 'Home', fr: 'Accueil' },
  groupWorld: { en: 'World', fr: 'Univers' },
  groupStory: { en: 'Story', fr: 'Histoire' },
  groupWiki: { en: 'The wiki', fr: 'Le wiki' },
  credits: { en: 'Image credits', fr: 'Crédits des images' },
  takedown: { en: 'Removing an image', fr: 'Retrait d’une image' },
  legal: { en: 'Legal notice', fr: 'Mentions légales' },
  design: { en: 'Design system', fr: 'Design system' },
  footerLabel: { en: 'Every section', fr: 'Toutes les rubriques' },
  footerNote: {
    en: 'A fan site, not affiliated with Eiichiro Oda, Shueisha or Toei Animation.',
    fr: 'Site de fans, sans lien avec Eiichiro Oda, Shueisha ou Toei Animation.',
  },
  tagCharacters: { en: 'Captains, marines, civilians', fr: 'Capitaines, marines, civils' },
  tagCrews: { en: 'Who sails with whom', fr: 'Qui navigue avec qui' },
  tagFruits: { en: 'Powers and their users', fr: 'Pouvoirs et utilisateurs' },
  tagLocations: { en: 'Islands, towns and seas', fr: 'Îles, villes et mers' },
  tagShips: { en: 'From small boats to galleons', fr: 'De la barque au galion' },
  tagStory: { en: 'Arc by arc, manga and anime', fr: 'Arc par arc, manga et animé' },
  homeBegins: { en: 'The story begins here', fr: 'L’histoire commence ici' },
  homeSeeStory: { en: 'See the whole story', fr: 'Voir toute l’histoire' },
  // The reader's position
  positionNone: { en: 'Set my position', fr: 'Dire où j’en suis' },
  positionNoneShort: { en: 'My position', fr: 'Où j’en suis' },
  positionChapter: { en: 'Ch. {n}', fr: 'Ch. {n}' },
  positionEpisode: { en: 'Ep. {n}', fr: 'Ép. {n}' },
  positionAria: { en: 'Your position: {where}. Change', fr: 'Ta position : {where}. Changer' },
  positionTitle: { en: 'Where are you?', fr: 'Où en es-tu ?' },
  positionAxis: { en: 'I follow', fr: 'Je suis' },
  manga: { en: 'Manga', fr: 'Manga' },
  anime: { en: 'Anime', fr: 'Animé' },
  lastChapter: { en: 'Last chapter read', fr: 'Dernier chapitre lu' },
  lastEpisode: { en: 'Last episode watched', fr: 'Dernier épisode vu' },
  positionApply: { en: 'Read the wiki up to there', fr: 'Lire le wiki jusque-là' },
  positionLatest: { en: 'I am up to date, hide nothing', fr: 'Je suis à jour, ne rien cacher' },
  positionClear: { en: 'Forget my position', fr: 'Oublier ma position' },
  positionLatestShort: { en: 'I am up to date', fr: 'Je suis à jour' },
  positionNote: {
    en: 'Kept on this device. A shared link never carries your position.',
    fr: 'Gardé sur cet appareil. Un lien partagé n’emporte jamais ta position.',
  },
  positionOutOf: { en: 'of {n}', fr: 'sur {n}' },
  arcHint: { en: '{arc} arc, {since}', fr: 'Arc {arc}, {since}' },
  unitChapter: { en: 'ch.', fr: 'ch.' },
  unitEpisode: { en: 'ep.', fr: 'ép.' },
  firstSightChapter: {
    en: 'This page stops at chapter {n}.',
    fr: 'Cette fiche s’arrête au chapitre {n}.',
  },
  firstSightEpisode: {
    en: 'This page stops at episode {n}.',
    fr: 'Cette fiche s’arrête à l’épisode {n}.',
  },
  firstSightBoth: {
    en: 'This page stops at chapter {ch} and episode {ep}.',
    fr: 'Cette fiche s’arrête au chapitre {ch} et à l’épisode {ep}.',
  },
  firstSightMore: {
    en: 'Say where you are: the page will show everything up to there, nothing after.',
    fr: 'Dis où tu en es : la fiche montrera tout jusque-là, rien après.',
  },
  // The chronology
  chronology: { en: 'Chronology', fr: 'Chronologie' },
  chronoLeadManga: {
    en: 'Every arc in its place, up to your chapter.',
    fr: 'Chaque arc à sa place, jusqu’à ton chapitre.',
  },
  chronoLeadAnime: {
    en: 'Every arc in its place, up to your episode.',
    fr: 'Chaque arc à sa place, jusqu’à ton épisode.',
  },
  chronoLeadAll: {
    en: 'Every arc in its place in the chapters and episodes.',
    fr: 'Chaque arc à sa place dans les chapitres et les épisodes.',
  },
  chronoMore: {
    en: 'Say where you are: the chronology will stop there.',
    fr: 'Dis où tu en es : la chronologie s’arrêtera là.',
  },
  chronoAxis: { en: 'Follow the manga or the anime', fr: 'Suivre le manga ou l’animé' },
  chronoColArc: { en: 'Arc', fr: 'Arc' },
  chronoColSpan: { en: 'Chapters and episodes', fr: 'Chapitres et épisodes' },
  chronoColSpanAnime: { en: 'Episodes and chapters', fr: 'Épisodes et chapitres' },
  chronoColChapters: { en: 'Chapters', fr: 'Chapitres' },
  chronoColEpisodes: { en: 'Episodes', fr: 'Épisodes' },
  spanChapters: { en: 'ch. {from} to {to}', fr: 'ch. {from} à {to}' },
  spanEpisodes: { en: 'ep. {from} to {to}', fr: 'ép. {from} à {to}' },
  sinceChapter: { en: 'since ch. {n}', fr: 'depuis le ch. {n}' },
  sinceEpisode: { en: 'since ep. {n}', fr: 'depuis l’ép. {n}' },
  sinceChapterEpisode: {
    en: 'since ch. {ch} and ep. {ep}',
    fr: 'depuis le ch. {ch} et l’ép. {ep}',
  },
  sinceEpisodeChapter: {
    en: 'since ep. {ep} and ch. {ch}',
    fr: 'depuis l’ép. {ep} et le ch. {ch}',
  },
  chronoHere: { en: 'you are here', fr: 'tu es là' },
  chronoAfterChapter: {
    en: 'After chapter {n}: nothing is shown until you read further.',
    fr: 'Après le chapitre {n} : rien d’affiché tant que tu n’as pas avancé.',
  },
  chronoAfterEpisode: {
    en: 'After episode {n}: nothing is shown until you watch further.',
    fr: 'Après l’épisode {n} : rien d’affiché tant que tu n’as pas avancé.',
  },
  chronoAnimeOnly: {
    en: 'Anime-only arcs are not on this page.',
    fr: 'Les arcs propres à l’animé ne figurent pas sur cette page.',
  },
  chronoEmpty: { en: 'No arc to place yet.', fr: 'Aucun arc à placer pour l’instant.' },
  chronoLatestChapter: {
    en: 'Chapter {n} is the latest out.',
    fr: 'Le chapitre {n} est le dernier paru.',
  },
  chronoLatestEpisode: {
    en: 'Episode {n} is the latest out.',
    fr: 'L’épisode {n} est le dernier paru.',
  },
  // References
  chapterShort: { en: 'ch. {n}', fr: 'ch. {n}' },
  episodeShort: { en: 'ep. {n}', fr: 'ép. {n}' },
  volumeShort: { en: 'vol. {n}', fr: 'tome {n}' },
  chapterTitle: { en: 'Chapter {n}', fr: 'Chapitre {n}' },
  episodeTitle: { en: 'Episode {n}', fr: 'Épisode {n}' },
  volumeTitle: { en: 'Volume {n}', fr: 'Tome {n}' },
  nounChapter: { en: 'chapter', fr: 'chapitre' },
  nounEpisode: { en: 'episode', fr: 'épisode' },
  nounArc: { en: 'arc', fr: 'arc' },
  nounVolume: { en: 'volume', fr: 'tome' },
  rankOf: { en: '{ord} {noun} of {of}', fr: '{ord} {noun} sur {of}' },
  rankOpen: { en: '{ord} {noun}', fr: '{ord} {noun}' },
  rankPlain: { en: '{noun} no. {n}', fr: '{noun} n° {n}' },
  rankInSaga: { en: '{ord} {noun} of the saga', fr: '{ord} {noun} de la saga' },
  nounChapters: { en: 'chapters', fr: 'chapitres' },
  nounEpisodes: { en: 'episodes', fr: 'épisodes' },
  nounArcs: { en: 'arcs', fr: 'arcs' },
  nounVolumes: { en: 'volumes', fr: 'tomes' },
  countOf: { en: '{n} {noun}', fr: '{n} {noun}' },
  countSoFar: { en: '{n} {noun} so far', fr: '{n} {noun} jusqu’ici' },
  factInAnime: { en: 'In the anime', fr: 'Dans l’animé' },
  factBasedOn: { en: 'Based on', fr: 'D’après' },
  fromToVowel: { en: '{from} to {to}', fr: 'de l’{from} à l’{to}' },
  between: { en: 'between {from} and {to}', fr: 'entre le {from} et le {to}' },
  betweenVowel: { en: 'between {from} and {to}', fr: 'entre l’{from} et l’{to}' },
  since: { en: 'since {ref}', fr: 'depuis le {ref}' },
  saidIn: { en: 'according to {ref}', fr: 'd’après {ref}' },
  saidInCard: { en: 'databook card {n}', fr: 'la fiche de databook {n}' },
  saidInSbs: { en: 'the SBS of volume {n}', fr: 'le SBS du tome {n}' },
  until: { en: 'until {ref}', fr: 'jusqu’au {ref}' },
  fromTo: { en: '{from} to {to}', fr: 'du {from} au {to}' },
  // Home
  homeTitle: { en: 'The One Piece wiki that waits for you', fr: 'Le wiki One Piece qui t’attend' },
  homeLead: {
    en:
      'Every fact is dated by the chapter or episode it comes from. Say where you are, and nothing past it shows.',
    fr:
      'Chaque fait est daté par le chapitre ou l’épisode d’où il vient. Dis où tu en es, et rien après ne s’affiche.',
  },
  homeResume: { en: 'Where you are', fr: 'Où tu en es' },
  language: { en: 'Language', fr: 'Langue' },
  homeTitlesPast: {
    en: 'Titles past your position stay hidden: a title can tell what happens.',
    fr: 'Les titres après ta position restent cachés : un titre peut raconter ce qui arrive.',
  },
  homeInArcChapter: { en: '{arc}, chapter {n}', fr: '{arc}, chapitre {n}' },
  homeInArcEpisode: { en: '{arc}, episode {n}', fr: '{arc}, épisode {n}' },
  homeAtChapter: { en: 'You are at chapter {n}', fr: 'Tu en es au chapitre {n}' },
  homeAtEpisode: { en: 'You are at episode {n}', fr: 'Tu en es à l’épisode {n}' },
  homeStops: {
    en: 'The whole wiki stops there: nothing that follows is sent to your browser.',
    fr: 'Tout le wiki s’arrête là : rien de ce qui suit n’est envoyé à ton navigateur.',
  },
  readNextChapter: { en: 'I read the next chapter', fr: 'J’ai lu le chapitre suivant' },
  readNextEpisode: { en: 'I watched the next episode', fr: 'J’ai vu l’épisode suivant' },
  readThisChapter: { en: 'I read this chapter', fr: 'J’ai lu ce chapitre' },
  readThisEpisode: { en: 'I watched this episode', fr: 'J’ai vu cet épisode' },
  homeChange: { en: 'Change my position', fr: 'Changer de position' },
  roadAria: {
    en: 'Your road: {unit} {n}. What follows is not shown.',
    fr: 'Ta route : {unit} {n}. La suite n’est pas affichée.',
  },
  roadTo: { en: 'to', fr: 'à' },
  homeNext: { en: 'Next: {title}', fr: 'Ensuite : {title}' },
  homeCrossed: { en: 'Just behind you', fr: 'Juste derrière toi' },
  homeReleases: { en: 'Latest releases', fr: 'Dernières sorties' },
  homeBrowse: { en: 'Browse the wiki', fr: 'Parcourir le wiki' },
  withheld: { en: 'Title hidden until you get there', fr: 'Titre caché jusqu’à ce que tu y sois' },
  pages: { en: '{n} pages', fr: '{n} fiches' },
  page: { en: '1 page', fr: '1 fiche' },
  // Lists
  listCount: { en: '{n} pages up to your position', fr: '{n} fiches jusqu’à ta position' },
  listCountOne: { en: '1 page up to your position', fr: '1 fiche jusqu’à ta position' },
  listCountAll: { en: '{n} pages', fr: '{n} fiches' },
  listCountAllOne: { en: '1 page', fr: '1 fiche' },
  listEmptyFilter: {
    en: 'No page matches this filter.',
    fr: 'Aucune fiche ne correspond à ce filtre.',
  },
  listEmpty: {
    en: 'Nothing here yet up to your position.',
    fr: 'Rien ici jusqu’à ta position.',
  },
  filterAll: { en: 'All', fr: 'Tous' },
  filterReset: { en: 'Clear the filters', fr: 'Effacer les filtres' },
  filterLabel: { en: 'Filter', fr: 'Filtrer' },
  filterName: { en: 'Filter by name', fr: 'Filtrer par nom' },
  pagination: { en: 'Pages of the list', fr: 'Pages de la liste' },
  pageOf: { en: 'Page {n} of {total}', fr: 'Page {n} sur {total}' },
  sortLabel: { en: 'Order of the list', fr: 'Ordre de la liste' },
  sortPresence: { en: 'By presence', fr: 'Par présence' },
  sortArrival: { en: 'By arrival', fr: 'Par arrivée' },
  sortName: { en: 'A to Z', fr: 'De A à Z' },
  showMore: { en: 'Show {n} more', fr: 'Afficher {n} de plus' },
  // Fiche
  tabOverview: { en: 'Overview', fr: 'Présentation' },
  tabRelations: { en: 'Relations', fr: 'Relations' },
  linkFamily: { en: 'Family', fr: 'Famille' },
  graphNote: {
    en: 'Solid line: a link of this page. Dashed: a link between two other pages.',
    fr: 'Trait plein : un lien de cette fiche. Pointillé : un lien entre deux autres fiches.',
  },
  graphNoteSolid: {
    en: 'Each line is a link of this page.',
    fr: 'Chaque trait est un lien de cette fiche.',
  },
  graphLeft: {
    en: 'The first {n} pages of the list, out of {total}.',
    fr: 'Les {n} premières fiches de la liste, sur {total}.',
  },
  graphBetween: { en: 'Links between these pages', fr: 'Liens entre ces fiches' },
  graphPair: { en: '{from}, {label}: {to}', fr: '{from}, {label} : {to}' },
  tabAppearances: { en: 'Appearances', fr: 'Apparitions' },
  tabSources: { en: 'Sources', fr: 'Sources' },
  seeAll: { en: 'See all {n}', fr: 'Voir les {n}' },
  labelled: { en: '{label}: {value}', fr: '{label} : {value}' },
  dataTitle: { en: 'Every value on this page', fr: 'Toutes les valeurs de la fiche' },
  colProperty: { en: 'Field', fr: 'Champ' },
  colValue: { en: 'Value', fr: 'Valeur' },
  colSince: { en: 'Since', fr: 'Depuis' },
  colUntil: { en: 'Until', fr: 'Jusqu’au' },
  colStatus: { en: 'Checked', fr: 'Vérification' },
  statusShortReviewed: { en: 'Checked', fr: 'Vérifié' },
  statusShortToVerify: { en: 'To verify', fr: 'À vérifier' },
  statusShortFlagged: { en: 'Flagged', fr: 'Signalé' },
  sourcesAll: { en: 'All the sources', fr: 'Toutes les sources' },
  tabFormerMembers: { en: 'Former members', fr: 'Anciens membres' },
  tabFormerUsers: { en: 'Former users', fr: 'Anciens détenteurs' },
  tabsLabel: { en: 'Parts of the page', fr: 'Parties de la fiche' },
  infobox: { en: 'At a glance', fr: 'En bref' },
  firstAppearance: { en: 'Known from', fr: 'Connu à partir de' },
  inTruth: { en: 'In truth: {value}', fr: 'En vérité : {value}' },
  members: { en: 'Members', fr: 'Membres' },
  formerMembers: { en: 'Former members', fr: 'Anciens membres' },
  users: { en: 'Users', fr: 'Détenteurs' },
  formerUsers: { en: 'Former users', fr: 'Anciens détenteurs' },
  crewOthers: { en: '{n} other members at your position', fr: '{n} autres membres à ta position' },
  inArc: { en: 'In the arc', fr: 'Dans l’arc' },
  inVolume: { en: 'In the volume', fr: 'Dans le tome' },
  cast: { en: 'Who appears', fr: 'Qui apparaît' },
  availableOn: { en: 'Where to read or watch', fr: 'Où le lire ou le voir' },
  appearsIn: {
    en: '{count} of {total} up to your position',
    fr: '{count} sur {total} jusqu’à ta position',
  },
  previous: { en: 'Previous', fr: 'Précédent' },
  next: { en: 'Next', fr: 'Suivant' },
  missingTitle: { en: 'Missing from this page', fr: 'Ce qui manque à cette fiche' },
  missingLead: {
    en: 'The sources we imported say nothing yet about:',
    fr: 'Les sources importées ne disent encore rien de :',
  },
  suggestFix: { en: 'Suggest a fix', fr: 'Proposer une correction' },
  sourcesLine: {
    en:
      'Facts drawn from the One Piece Wiki on Fandom (CC BY-SA) and checked against One Piece API.',
    fr: 'Faits repris du Wiki One Piece sur Fandom (CC BY-SA) et confrontés à One Piece API.',
  },
  emptySection: { en: 'Nothing here up to your position.', fr: 'Rien ici jusqu’à ta position.' },
  gatedTitle: { en: 'Not yet in your story.', fr: 'Pas encore dans ton histoire.' },
  gatedLead: {
    en: '{name} comes later than where you are. Move your position forward to open this page.',
    fr: '{name} arrive plus loin que ta position. Avance ta position pour ouvrir cette fiche.',
  },
  gatedUndatedTitle: {
    en: 'This page is not placed in the story yet.',
    fr: 'Cette fiche n’est pas encore placée dans l’histoire.',
  },
  gatedUndated: {
    en: 'It may come after your position. You can open it at chapter {ch} and episode {ep}.',
    fr:
      'Elle peut venir après ta position. Tu pourras l’ouvrir au chapitre {ch} et à l’épisode {ep}.',
  },
  gatedUndatedChapter: {
    en: 'It may come in the manga after your position. You can open it at chapter {ch}.',
    fr: 'Elle peut venir dans le manga après ta position. Tu pourras l’ouvrir au chapitre {ch}.',
  },
  gatedUndatedEpisode: {
    en: 'It may come in the anime after your position. You can open it at episode {ep}.',
    fr: 'Elle peut venir dans l’animé après ta position. Tu pourras l’ouvrir à l’épisode {ep}.',
  },
  gatedNoAnime: {
    en: 'You have not said which episode you are at. Say it to open this page.',
    fr: 'Tu n’as pas dit à quel épisode tu en es. Dis-le pour ouvrir cette fiche.',
  },
  // A value's record
  valueDetail: { en: 'About this value: {label}', fr: 'Détails de la valeur : {label}' },
  statusReviewed: { en: 'Checked by a person', fr: 'Vérifié par une personne' },
  statusToVerify: {
    en: 'To verify: imported, not checked yet',
    fr: 'À vérifier : importé, pas encore relu',
  },
  statusNotReviewed: {
    en: 'To verify: proposed, not checked yet',
    fr: 'À vérifier : proposé, pas encore relu',
  },
  statusFlagged: { en: 'Flagged: a person doubts it', fr: 'Signalé : une personne en doute' },
  detailSaidIn: { en: 'Source', fr: 'Source' },
  detailSince: { en: 'Since', fr: 'Depuis' },
  detailUntil: { en: 'Until', fr: 'Jusqu’au' },
  detailEvent: { en: 'Event', fr: 'Événement' },
  detailCanon: { en: 'Canon', fr: 'Canon' },
  detailStatus: { en: 'Status', fr: 'Statut' },
  // Images
  pageImages: { en: 'Images on this page', fr: 'Images de cette page' },
  imagePrevious: { en: 'Previous image', fr: 'Image précédente' },
  imageNext: { en: 'Next image', fr: 'Image suivante' },
  imageFrom: { en: 'Shown from', fr: 'Montrée à partir du' },
  imageRights: { en: 'Rights', fr: 'Droits' },
  imageKind: { en: 'Kind', fr: 'Nature' },
  imageSource: { en: 'Taken from', fr: 'Provenance' },
  imagePage: { en: 'Page', fr: 'Fiche' },
  imageCount: { en: '{n} of {total}', fr: '{n} sur {total}' },
  creditsSources: { en: 'Where the images come from', fr: 'D’où viennent les images' },
  creditsFrom: { en: 'taken from {site}', fr: 'pris sur {site}' },
  creditsOne: { en: '{n} image', fr: '{n} image' },
  creditsCount: { en: '{n} images', fr: '{n} images' },
  imageTakedown: { en: 'Ask for its removal', fr: 'Demander son retrait' },
  // Errors
  notFoundTitle: { en: 'This page does not exist', fr: 'Cette page n’existe pas' },
  notFoundLead: {
    en: 'The address may be wrong, or the page may have moved. Search the wiki or go back home.',
    fr:
      'L’adresse est peut-être fausse, ou la page a changé de place. Cherche dans le wiki ou reviens à l’accueil.',
  },
  errorTitle: { en: 'This page did not load', fr: 'Cette page ne s’est pas chargée' },
  errorLead: {
    en: 'The error has been reported. Try again in a moment.',
    fr: 'L’erreur a été signalée. Réessaie dans un instant.',
  },
  retry: { en: 'Try again', fr: 'Réessayer' },
  backHome: { en: 'Back home', fr: 'Retour à l’accueil' },
  // SEO
  seoHome: {
    en:
      'A One Piece encyclopedia that hides what comes after the chapter or episode you have reached: characters, crews, Devil Fruits, arcs, episodes.',
    fr:
      'Une encyclopédie One Piece qui cache ce qui vient après le chapitre ou l’épisode où tu en es : personnages, équipages, fruits du démon, arcs, épisodes.',
  },
  seoTypeList: {
    en:
      'One Piece {label}: {count} pages to browse without spoilers past the chapter or episode you have reached.',
    fr:
      '{label} de One Piece : {count} fiches à parcourir sans spoiler au-delà du chapitre ou de l’épisode où tu en es.',
  },
  seoEntity: {
    en:
      'facts, connections and appearances, shown only up to the chapter or episode you have reached.',
    fr:
      'faits, liens et apparitions, montrés seulement jusqu’au chapitre ou à l’épisode où tu en es.',
  },
  seoUndated: {
    en: 'not placed in the story yet.',
    fr: 'pas encore placée dans l’histoire.',
  },
  seoGated: {
    en: 'shown once your progress reaches this page.',
    fr: 'affichée quand ta progression atteint cette fiche.',
  },
  seoSearch: { en: 'Search the One Piece wiki', fr: 'Chercher dans le wiki One Piece' },
  seoChronology: {
    en:
      'Every One Piece arc in its place in the chapters and episodes, with nothing past your position.',
    fr:
      'Chaque arc de One Piece à sa place dans les chapitres et les épisodes, sans rien après ta position.',
  },
} as const satisfies Record<string, Record<Locale, string>>;

export type ChromeKey = keyof typeof STRINGS;

export function t(locale: Locale, key: ChromeKey): string {
  const text = STRINGS[key][locale];
  return locale === 'fr' ? frenchSpaces(text) : text;
}

/** No line starts with « : » or « ? »: the space before them, and inside « », does not break. */
export function frenchSpaces(text: string): string {
  return text.replace(/ (?=[:;?!»])/g, '\u00a0').replace(/« /g, '«\u00a0');
}

/** A string with `{name}` slots filled in. */
export function tf(
  locale: Locale,
  key: ChromeKey,
  values: Readonly<Record<string, string | number>>,
): string {
  return t(locale, key).replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = values[name];
    return value === undefined ? whole : String(value);
  });
}

/** Figures in the reader's language (narrow spaces in French). */
export function formatCount(locale: Locale, n: number): string {
  return new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-US').format(n);
}
