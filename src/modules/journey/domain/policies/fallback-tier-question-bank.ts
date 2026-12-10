import {
  GeneratedTierQuestionSpec,
  QuestionCategory,
  QuestionType,
} from '../entities/journey-types';

interface BankEntry {
  key: string;
  chapterNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  prompt: string;
  withFaithPrompt?: string;
  helperText?: string;
  options?: string[];
  withFaithOptions?: string[];
}

const BANK_ENTRIES: readonly BankEntry[] = [
  // Chapter 1 (tiers 1..5): Brise-glace & Humour
  {
    key: 'CH1_ALARM_STYLE',
    chapterNumber: 1,
    category: 'HUMOR_AND_FUN',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Votre relation avec le réveil le matin ressemble plutôt à :',
    options: [
      'Un ninja debout avant la sonnerie',
      'Trois rappels de 5 minutes négociés fermement',
      'Un démarrage silencieux avant le premier café',
      'Un saut direct du lit quand il y a un bon projet',
    ],
  },
  {
    key: 'CH1_KITCHEN_DISASTER',
    chapterNumber: 1,
    category: 'HUMOR_AND_FUN',
    questionType: 'CHOICE_WITH_NOTE',
    prompt: 'Dans un concours de cuisine improvisé avec des restes du frigo, vous êtes :',
    helperText: 'Quel plat improvisez-vous le mieux ?',
    options: [
      'Chef créatif qui transforme tout en festin',
      'Sous-chef motivé mais un peu désordonné',
      'Arbitre officiel et goûteur enthousiaste',
    ],
  },
  {
    key: 'CH1_ROADTRIP_ROLE',
    chapterNumber: 1,
    category: 'SCENARIOS_AND_DILEMMAS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Lors d’un long trajet en voiture ou en train, quel est votre rôle naturel ?',
    options: [
      'DJ officiel et lanceur de débats drôles',
      'Copilote vigilant qui gère les pauses gourmandes',
      'Contemplatif qui observe le paysage et lance des idées',
    ],
  },
  {
    key: 'CH1_GIFT_MEMORABLE',
    chapterNumber: 1,
    category: 'DAILY_LIFE',
    questionType: 'OPEN_TEXT',
    prompt: 'Quel est le cadeau le plus simple ou le plus drôle qui vous ait marqué(e) ?',
  },
  {
    key: 'CH1_TIME_MACHINE',
    chapterNumber: 1,
    category: 'SCENARIOS_AND_DILEMMAS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Vous trouvez une machine à voyager dans le temps pour 24h seulement : direction…',
    options: [
      'Visiter notre futur dans 15 ans pour voir nos fous rires',
      'Découvrir une grande époque historique en spectateur',
      'Revoir un souvenir d’enfance joyeux en version cinéma',
    ],
  },
  {
    key: 'CH1_SPONTANEOUS_LAUGH',
    chapterNumber: 1,
    category: 'HUMOR_AND_FUN',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quel genre d’humour vous fait rire presque à chaque fois ?',
    options: [
      'L’autodérision bienveillante sur les petits ratés',
      'Les jeux de mots absurdes placés au bon moment',
      'Les histoires vraies racontées avec exagération',
      'Les regards complices sans même parler',
    ],
  },
  {
    key: 'CH1_PERFECT_EVENING',
    chapterNumber: 1,
    category: 'DAILY_LIFE',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Un vendredi soir sans contrainte ni fatigue, vous votez pour :',
    options: [
      'Jeux de société ou quiz drôle à deux ou entre amis',
      'Balade nocturne suivie d’une bonne table',
      'Film, plaid et discussions qui partent dans tous les sens',
    ],
  },
  {
    key: 'CH1_WEATHER_MOOD',
    chapterNumber: 1,
    category: 'COMMUNICATION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quand vous êtes très enthousiaste sur un sujet, comment le remarque-t-on ?',
    options: [
      'Je parle vite avec plein de gestes',
      'J’envoie des messages remplis de détails et d’idées',
      'Je souris en silence puis je propose de le faire tout de suite',
    ],
  },
  {
    key: 'CH1_SMALL_TALENT',
    chapterNumber: 1,
    category: 'HUMOR_AND_FUN',
    questionType: 'OPEN_TEXT',
    prompt: 'Quel petit talent inattendu ou insolite possédez-vous (même modeste) ?',
  },
  {
    key: 'CH1_CELEBRATION_STYLE',
    chapterNumber: 1,
    category: 'VALUES',
    questionType: 'CHOICE_WITH_NOTE',
    prompt: 'Pour célébrer une bonne nouvelle inattendue, quel est votre premier réflexe ?',
    withFaithPrompt:
      'Pour célébrer une bonne nouvelle inattendue, quel est votre premier réflexe de gratitude ?',
    options: [
      'Appeler tout de suite les personnes qui comptent',
      'Marquer le coup avec un repas ou un moment choisi',
      'Savourer intérieurement avant de partager',
    ],
  },

  // Chapter 2 (tiers 6..10): Quotidien & Lifestyle
  {
    key: 'CH2_GROCERY_HABIT',
    chapterNumber: 2,
    category: 'DAILY_LIFE',
    questionType: 'SINGLE_CHOICE',
    prompt: 'En faisant les courses ensemble, quelle est votre stratégie ?',
    options: [
      'Liste précise rayée rayon par rayon',
      'Liste de base + 3 coups de cœur improvisés',
      'Inspiration totale selon ce qui donne envie',
    ],
  },
  {
    key: 'CH2_HOUSE_MUSIC',
    chapterNumber: 2,
    category: 'HUMOR_AND_FUN',
    questionType: 'SINGLE_CHOICE',
    prompt: 'L’ambiance sonore idéale à la maison le week-end ?',
    options: [
      'Playlist joyeuse qui donne envie de chanter faux',
      'Calme apaisant ou musique douce en fond',
      'Podcast inspirant pendant qu’on cuisine',
    ],
  },
  {
    key: 'CH2_HEALTH_ENERGY',
    chapterNumber: 2,
    category: 'DAILY_LIFE',
    questionType: 'CHOICE_WITH_NOTE',
    prompt: 'Comment prenez-vous soin de votre énergie physique et mentale ?',
    options: [
      'Sport régulier ou marche active',
      'Sommeil protégé et rythme posé',
      'Temps créatif, lecture ou prière/méditation',
    ],
  },
  {
    key: 'CH2_MESSY_TOLERANCE',
    chapterNumber: 2,
    category: 'HUMOR_AND_FUN',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Face à une tasse oubliée sur la table depuis deux jours, votre réaction honnête :',
    options: [
      'Impossible, elle est déjà lavée et rangée',
      'Je la regarde avec humour avant de m’en occuper',
      'Ça dépend qui a préparé le prochain café !',
    ],
  },
  {
    key: 'CH2_WEEKEND_SURPRISE',
    chapterNumber: 2,
    category: 'SCENARIOS_AND_DILEMMAS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'On vous offre deux billets surprise pour demain matin : plutôt…',
    options: [
      'Une journée nature / bord de mer hors de la ville',
      'Un atelier manuel ou cours de cuisine drôle à deux',
      'Une visite culturelle suivie d’un restaurant inconnu',
    ],
  },
  {
    key: 'CH2_PHONE_NOTIFICATIONS',
    chapterNumber: 2,
    category: 'COMMUNICATION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quel est votre rapport aux messages en journée quand vous êtes occupé(e) ?',
    options: [
      'Je réponds vite dès que j’ai 30 secondes',
      'Je préviens et je réponds posément en fin de journée',
      'Je préfère un court appel le soir plutôt que 20 textos',
    ],
  },
  {
    key: 'CH2_SPEND_SMALL',
    chapterNumber: 2,
    category: 'VALUES',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Sur quel petit plaisir du quotidien refusez-vous de faire des économies ?',
    options: [
      'De bons produits frais et des repas conviviaux',
      'Des livres, concerts ou expériences culturelles',
      'Des attentions offertes aux gens que j’aime',
    ],
  },
  {
    key: 'CH2_HOSTING_FRIENDS',
    chapterNumber: 2,
    category: 'DAILY_LIFE',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quand vous invitez du monde chez vous, vous préférez :',
    options: [
      'Un dîner en petit comité où tout le monde se parle',
      'Une grande tablée vivante où chacun ramène un plat',
      'Des retrouvailles improvisées autour d’un thé/café',
    ],
  },
  {
    key: 'CH2_MORNING_RITUAL',
    chapterNumber: 2,
    category: 'DAILY_LIFE',
    questionType: 'OPEN_TEXT',
    prompt: 'Décrivez une habitude de votre semaine qui vous fait vraiment du bien.',
  },
  {
    key: 'CH2_FUTURE_HABIT',
    chapterNumber: 2,
    category: 'FUTURE_PLANS',
    questionType: 'OPEN_TEXT',
    prompt: 'Quel nouveau rituel ou loisir aimeriez-vous tester à deux cette année ?',
  },

  // Chapter 3 (tiers 11..15): Scénarios & Dilemmes
  {
    key: 'CH3_ISLAND_THREE_ITEMS',
    chapterNumber: 3,
    category: 'SCENARIOS_AND_DILEMMAS',
    questionType: 'CHOICE_WITH_NOTE',
    prompt: 'Scénario naufrage doux : on vous laisse choisir UN luxe inutile sur une île calme :',
    options: [
      'Une machine à café illimitée',
      'Une enceinte solaire avec toute notre musique',
      'Une bibliothèque infinie de romans et carnets',
    ],
  },
  {
    key: 'CH3_LOTTERY_RULE',
    chapterNumber: 3,
    category: 'SCENARIOS_AND_DILEMMAS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Vous gagnez une belle somme inattendue avec obligation d’en donner la moitié : vers quoi ?',
    withFaithPrompt:
      'Vous recevez une bénédiction financière inattendue : vers quelle cause dirigez-vous le partage ?',
    options: [
      'Aider discrètement des familles ou proches en besoin',
      'Financer l’éducation ou un projet local durable',
      'Créer un fonds pour des initiatives solidaires',
    ],
  },
  {
    key: 'CH3_SWAP_LIVES_DAY',
    chapterNumber: 3,
    category: 'HUMOR_AND_FUN',
    questionType: 'OPEN_TEXT',
    prompt: 'Si on échangeait nos journées de travail pendant 24h, qu’est-ce qui vous surprendrait ou vous amuserait dans la vôtre ?',
  },
  {
    key: 'CH3_UNEXPECTED_RAIN',
    chapterNumber: 3,
    category: 'SCENARIOS_AND_DILEMMAS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Une averse tombe pile pendant votre pique-nique organisé depuis deux semaines :',
    options: [
      'On transforme la voiture ou le salon en camping chic',
      'On court s’abriter en riant et on improvise un café chaud',
      'J’avais prévu un plan B secret dans mon sac !',
    ],
  },
  {
    key: 'CH3_MOVIE_SCRIPT',
    chapterNumber: 3,
    category: 'HUMOR_AND_FUN',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Si votre duo devenait un film, quel genre lui irait le mieux ?',
    options: [
      'Comédie d’aventure pleine de rebondissements',
      'Film chaleureux et sincère sur les belles rencontres',
      'Road-movie drôle avec dialogues cultes',
    ],
  },
  {
    key: 'CH3_DECISION_DEADLOCK',
    chapterNumber: 3,
    category: 'COMMUNICATION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quand on hésite tous les deux sur le choix d’un restaurant ou d’une sortie, on fait comment ?',
    options: [
      'Chacun propose 2 options et l’autre tranche',
      'On laisse le hasard (ou Oanyeh !) décider pour rire',
      'On alterne : une fois ton choix, une fois le mien',
    ],
  },
  {
    key: 'CH3_CHALLENGE_48H',
    chapterNumber: 3,
    category: 'SCENARIOS_AND_DILEMMAS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Défi à relever en équipe en 48 heures : lequel vous enthousiasme ?',
    options: [
      'Organiser une fête surprise réussie pour un proche',
      'Construire ou rénover un meuble/espace ensemble',
      'Apprendre les bases d’une danse ou recette complexe',
    ],
  },
  {
    key: 'CH3_SECRET_SUPERTEAM',
    chapterNumber: 3,
    category: 'RELATIONSHIP_VISION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quelle qualité ferait de nous une vraie équipe complémentaire ?',
    options: [
      'Allier calme réfléchi et audace joyeuse',
      'Partager le même humour même sous pression',
      'Savoir se soutenir sans écraser l’autre',
    ],
  },
  {
    key: 'CH3_STRANGER_KINDNESS',
    chapterNumber: 3,
    category: 'VALUES',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Vous voyez quelqu’un galérer avec ses paquets sous la pluie :',
    options: [
      'Je propose mon aide spontanément sans hésiter',
      'J’offre un parapluie ou un coup de main rapide',
      'Je motive le groupe pour agir tout de suite',
    ],
  },
  {
    key: 'CH3_FUNNY_TRADITION',
    chapterNumber: 3,
    category: 'HUMOR_AND_FUN',
    questionType: 'OPEN_TEXT',
    prompt: 'Quelle tradition un peu originale ou drôle aimeriez-vous inventer à deux ?',
  },

  // Chapter 4 (tiers 16..20): Valeurs & Communication
  {
    key: 'CH4_HARD_TRUTH',
    chapterNumber: 4,
    category: 'COMMUNICATION',
    questionType: 'CHOICE_WITH_NOTE',
    prompt: 'Comment préférez-vous qu’on vous dise une vérité un peu délicate ?',
    options: [
      'Avec franchise, calme et en face à face',
      'D’abord avec douceur puis des exemples concrets',
      'Au moment opportun, pas devant tout le monde',
    ],
  },
  {
    key: 'CH4_STRESS_SIGNAL',
    chapterNumber: 4,
    category: 'COMMUNICATION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quand vous êtes stressé(e), quel est le meilleur geste qu’un proche puisse avoir ?',
    options: [
      'Me laisser souffler 30 minutes puis écouter',
      'M’aider concrètement à résoudre une tâche pratique',
      'Me faire rire pour relâcher la pression',
    ],
  },
  {
    key: 'CH4_TRUST_PACT',
    chapterNumber: 4,
    category: 'VALUES',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Qu’est-ce qui rend une promesse crédible à vos yeux ?',
    options: [
      'La constance dans les petites choses quotidiennes',
      'Prévenir honnêtement dès qu’un imprévu survient',
      'Ne promettre que ce qu’on compte vraiment tenir',
    ],
  },
  {
    key: 'CH4_PRIDE_FORGIVENESS',
    chapterNumber: 4,
    category: 'RELATIONSHIP_VISION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Après un malentendu, est-ce facile pour vous de faire le premier pas ?',
    withFaithPrompt:
      'Après un malentendu, quelle attitude guide votre démarche de paix et de réconciliation ?',
    options: [
      'Oui, la paix compte plus que d’avoir le dernier mot',
      'Après un temps de calme, j’y vais volontiers',
      'J’ai besoin d’être rassuré(e) que l’autre écoute aussi',
    ],
  },
  {
    key: 'CH4_HUMOR_DURING_TENSION',
    chapterNumber: 4,
    category: 'HUMOR_AND_FUN',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Dans un débat sérieux, placer une touche d’humour vous semble :',
    options: [
      'Précieux si cela montre de l’affection sans fuir le sujet',
      'Risqué sur le moment, mieux vaut en rire après',
      'Mon arme secrète pour rappeler qu’on est dans le même camp',
    ],
  },
  {
    key: 'CH4_PROTECTING_DUO',
    chapterNumber: 4,
    category: 'RELATIONSHIP_VISION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quand l’extérieur critique ou commente vos choix, comment protégez-vous votre lien ?',
    options: [
      'On en parle toujours entre nous avant tout',
      'On pose des limites claires avec respect',
      'On garde nos projets précieux discrets jusqu’à maturité',
    ],
  },
  {
    key: 'CH4_APPRECIATION',
    chapterNumber: 4,
    category: 'COMMUNICATION',
    questionType: 'OPEN_TEXT',
    prompt: 'Quel compliment sincère vous touche le plus chez quelqu’un qui apprend à vous connaître ?',
  },
  {
    key: 'CH4_GRATITUDE_RITUAL',
    chapterNumber: 4,
    category: 'FAITH_AND_MEANING',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Qu’est-ce qui nourrit le plus votre paix intérieure dans les périodes intenses ?',
    withFaithPrompt: 'Comment la prière ou la foi nourrit-elle votre paix dans les périodes intenses ?',
    options: [
      'La gratitude quotidienne pour ce qui est déjà là',
      'Savoir relativiser avec sagesse et espérance',
      'S’appuyer sur des proches fidèles et vrais',
    ],
    withFaithOptions: [
      'La prière quotidienne et l’action de grâce',
      'La confiance dans la paix de Dieu au-delà du bruit',
      'Le partage fraternel et le soutien spirituel',
    ],
  },
  {
    key: 'CH4_LEARNING_TOGETHER',
    chapterNumber: 4,
    category: 'VALUES',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quel regard portez-vous sur le fait de changer d’avis après une bonne discussion ?',
    options: [
      'Une preuve de maturité et de liberté d’esprit',
      'Agréable quand c’est basé sur de vrais arguments',
      'Important de garder mes repères clés tout en restant souple',
    ],
  },
  {
    key: 'CH4_EMOTIONAL_SAFETY',
    chapterNumber: 4,
    category: 'COMMUNICATION',
    questionType: 'OPEN_TEXT',
    prompt: 'À quoi reconnaissez-vous immédiatement qu’on peut se confier en sécurité avec quelqu’un ?',
  },

  // Chapter 5 (tiers 21..25): Projets & Futur
  {
    key: 'CH5_FIVE_YEAR_DREAM',
    chapterNumber: 5,
    category: 'FUTURE_PLANS',
    questionType: 'CHOICE_WITH_NOTE',
    prompt: 'Si on ouvre une capsule temporelle dans 5 ans, qu’aimeriez-vous qu’elle contienne ?',
    options: [
      'Des photos de voyages et d’aventures improbables',
      'La preuve d’un beau projet bâti ensemble',
      'Une lettre disant qu’on a gardé notre simplicité',
    ],
  },
  {
    key: 'CH5_MONEY_TRANSPARENCY',
    chapterNumber: 5,
    category: 'VALUES',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Dans un foyer ou un grand projet commun, comment concevez-vous la gestion financière ?',
    options: [
      'Tout mettre en commun avec une vision partagée',
      'Pot commun pour les projets/charges + espace personnel libre',
      'Dialogue régulier et objectifs trimestriels ensemble',
    ],
  },
  {
    key: 'CH5_TRAVEL_STYLE',
    chapterNumber: 5,
    category: 'HUMOR_AND_FUN',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quel style de voyage vous promet le plus de souvenirs drôles et forts ?',
    options: [
      'Road-trip sac léger et découvertes locales hors guide',
      'Mélange détente confortable et exploration culturelle',
      'Voyage gastronomique et rencontres chez l’habitant',
    ],
  },
  {
    key: 'CH5_HOME_DESIGN',
    chapterNumber: 5,
    category: 'FUTURE_PLANS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Un détail indispensable dans votre futur lieu de vie idéal :',
    options: [
      'Une grande cuisine conviviale où tout le monde traîne',
      'Un balcon, jardin ou coin lumineux avec des plantes',
      'Un espace calme dédié à la création ou la lecture',
    ],
  },
  {
    key: 'CH5_CAREER_PIVOT',
    chapterNumber: 5,
    category: 'SCENARIOS_AND_DILEMMAS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'L’un de vous deux veut tout quitter pour lancer un projet passion risqué :',
    options: [
      'On chiffre les risques, on sécurise un filet et je le soutiens',
      'On fixe une période test claire avec bilan ensemble',
      'L’audace m’inspire si la communication reste totale',
    ],
  },
  {
    key: 'CH5_COMMUNITY_PROJECT',
    chapterNumber: 5,
    category: 'FUTURE_PLANS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Quel projet utile au monde aimeriez-vous soutenir ou porter un jour ?',
    options: [
      'Mentorer ou encourager des jeunes dans leurs débuts',
      'Protéger la nature, l’artisanat ou la culture locale',
      'Créer des ponts d’entraide et d’hospitalité',
    ],
  },
  {
    key: 'CH5_WEEKLY_DATE',
    chapterNumber: 5,
    category: 'RELATIONSHIP_VISION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Dans un agenda chargé de vie active, comment protéger les moments de qualité ?',
    options: [
      'Un rendez-vous fixe sacré chaque semaine sans écrans',
      'De courtes pauses complices chaque soir même 20 minutes',
      'Une vraie escapade dédiée chaque mois',
    ],
  },
  {
    key: 'CH5_ROLES_FLEXIBILITY',
    chapterNumber: 5,
    category: 'DAILY_LIFE',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Comment répartir les responsabilités du quotidien à deux ?',
    options: [
      'Selon les talents naturels et la joie de chacun',
      'En équipe fluide qui compense quand l’autre est débordé',
      'Avec une répartition claire revue régulièrement',
    ],
  },
  {
    key: 'CH5_NEXT_YEAR_GOAL',
    chapterNumber: 5,
    category: 'FUTURE_PLANS',
    questionType: 'OPEN_TEXT',
    prompt: 'Quel objectif personnel concret voulez-vous absolument accomplir d’ici 12 mois ?',
  },
  {
    key: 'CH5_DREAM_DINNER',
    chapterNumber: 5,
    category: 'HUMOR_AND_FUN',
    questionType: 'OPEN_TEXT',
    prompt: 'Imaginez notre dîner parfait du futur : quel menu, quelle musique et quel sujet de discussion ?',
  },

  // Chapter 6 (tiers 26..30): Complicité & Profondeur
  {
    key: 'CH6_LEGACY_HEART',
    chapterNumber: 6,
    category: 'FAITH_AND_MEANING',
    questionType: 'CHOICE_WITH_NOTE',
    prompt: 'Qu’est-ce qui compte le plus à la fin d’une vie réussie selon vous ?',
    withFaithPrompt: 'Devant Dieu et devant les vôtres, qu’espérez-vous qu’on retienne de votre vie ?',
    options: [
      'Avoir aimé fidèlement et apporté de la paix',
      'Être resté(e) fidèle à ses convictions sans amertume',
      'Avoir transmis courage, bonté et joie autour de soi',
    ],
  },
  {
    key: 'CH6_MUTUAL_GROWTH',
    chapterNumber: 6,
    category: 'RELATIONSHIP_VISION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'En quoi une belle relation vous transforme-t-elle en meilleure personne ?',
    options: [
      'Elle apprend à écouter et sortir de son propre point de vue',
      'Elle donne l’élan d’oser de grands projets avec confiance',
      'Elle enseigne la patience, la douceur et la fidélité',
    ],
  },
  {
    key: 'CH6_HARD_SEASON_SUPPORT',
    chapterNumber: 6,
    category: 'VALUES',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Si une année difficile arrive (santé, deuil, fatigue), quelle attitude vous rassure chez l’autre ?',
    options: [
      'Une présence calme qui reste debout sans paniquer',
      'Une prière ou espérance partagée et des gestes simples',
      'Savoir parler vrai sans masquer les fragilités',
    ],
  },
  {
    key: 'CH6_CHILDHOOD_WISDOM',
    chapterNumber: 6,
    category: 'COMMUNICATION',
    questionType: 'OPEN_TEXT',
    prompt: 'Quel conseil sincère donneriez-vous aujourd’hui à la version de vous-même qui avait 18 ans ?',
  },
  {
    key: 'CH6_PEACEFUL_LAUGH',
    chapterNumber: 6,
    category: 'HUMOR_AND_FUN',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Le signe infaillible qu’une complicité devient vraiment profonde selon vous :',
    options: [
      'Pouvoir rester en silence ensemble sans aucune gêne',
      'Se comprendre en un quart de regard au milieu d’une foule',
      'Savoir transformer une galère en fou rire mémorable',
    ],
  },
  {
    key: 'CH6_HONORING_DIFFERENCES',
    chapterNumber: 6,
    category: 'RELATIONSHIP_VISION',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Face à une différence de tempérament durable entre vous deux :',
    options: [
      'J’y vois une richesse qui équilibre notre duo',
      'On cherche un terrain respectueux où chacun respire',
      'On en parle avec humour avant que ça devienne un reproche',
    ],
  },
  {
    key: 'CH6_DECISIVE_CHOICE',
    chapterNumber: 6,
    category: 'SCENARIOS_AND_DILEMMAS',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Pour s’engager sereinement dans la durée, qu’est-ce qui pèse le plus dans votre décision ?',
    options: [
      'La paix intérieure et la cohérence des valeurs vécues',
      'La facilité à dialoguer et rire même les jours ordinaires',
      'Une vision commune claire pour les grandes étapes de vie',
    ],
  },
  {
    key: 'CH6_GRATITUDE_FOR_PARTNER',
    chapterNumber: 6,
    category: 'COMMUNICATION',
    questionType: 'OPEN_TEXT',
    prompt: 'Après ce chemin parcouru ensemble, qu’appréciez-vous déjà chez votre partenaire ?',
  },
  {
    key: 'CH6_SPIRITUAL_UNITY',
    chapterNumber: 6,
    category: 'FAITH_AND_MEANING',
    questionType: 'SINGLE_CHOICE',
    prompt: 'Comment entretenir le sens et l’émerveillement au fil des années ?',
    withFaithPrompt: 'Comment entretenir votre vie spirituelle et votre émerveillement au fil des années ?',
    options: [
      'Des temps de bilan reconnaissants ensemble chaque saison',
      'Ne jamais cesser d’apprendre, voyager et servir',
      'Cultiver la simplicité et la gratitude du moment présent',
    ],
  },
  {
    key: 'CH6_PROMISE_SUMMARY',
    chapterNumber: 6,
    category: 'FUTURE_PLANS',
    questionType: 'OPEN_TEXT',
    prompt: 'En une phrase libre : qu’avez-vous envie de construire ensemble pour la suite ?',
  },
];

export class FallbackTierQuestionBank {
  static selectQuestions(options: {
    targetTierNumber: number;
    chapterNumber: number;
    existingPromptTexts: readonly string[];
    count: number;
  }): GeneratedTierQuestionSpec[] {
    const usedPrompts = new Set(
      options.existingPromptTexts.map((p) => p.trim().toLowerCase()),
    );

    const preferred = BANK_ENTRIES.filter((entry) => entry.chapterNumber === options.chapterNumber);
    const others = BANK_ENTRIES.filter((entry) => entry.chapterNumber !== options.chapterNumber);
    const ordered = [...preferred, ...others];

    const selected: GeneratedTierQuestionSpec[] = [];
    for (const entry of ordered) {
      if (selected.length >= options.count) {
        break;
      }
      const basePrompt = entry.prompt.trim().toLowerCase();
      if (usedPrompts.has(basePrompt)) {
        continue;
      }
      usedPrompts.add(basePrompt);
      selected.push(toSpec(entry, options.targetTierNumber, selected.length + 1));
    }

    // If an exhaustive duo exhausts all unused prompts, wrap cleanly with tier-indexed prompt variation
    let wrapIdx = 0;
    while (selected.length < options.count && ordered.length > 0) {
      const entry = ordered[(options.targetTierNumber + wrapIdx) % ordered.length];
      wrapIdx += 1;
      selected.push(toSpec(entry, options.targetTierNumber, selected.length + 1, wrapIdx));
    }

    return selected;
  }
}

function toSpec(
  entry: BankEntry,
  tierNumber: number,
  orderIndex: number,
  variationSuffix?: number,
): GeneratedTierQuestionSpec {
  const suffix = variationSuffix ? ` (Palier ${tierNumber})` : '';
  const withoutOptions =
    entry.questionType === 'OPEN_TEXT'
      ? []
      : (entry.options ?? []).map((label, idx) => ({
          optionKey: `OPT_${idx + 1}`,
          label,
          orderIndex: idx + 1,
        }));

  const faithSourceOptions = entry.withFaithOptions ?? entry.options ?? [];
  const withOptions =
    entry.questionType === 'OPEN_TEXT'
      ? []
      : faithSourceOptions.map((label, idx) => ({
          optionKey: `OPT_${idx + 1}`,
          label,
          orderIndex: idx + 1,
        }));

  return {
    code: `T${tierNumber}_FB_${entry.key}_${orderIndex}`.slice(0, 64),
    category: entry.category,
    questionType: entry.questionType,
    withFaith: {
      promptText: `${entry.withFaithPrompt ?? entry.prompt}${suffix}`.slice(0, 500),
      helperText: entry.helperText ?? null,
      options: withOptions,
    },
    withoutFaith: {
      promptText: `${entry.prompt}${suffix}`.slice(0, 500),
      helperText: entry.helperText ?? null,
      options: withoutOptions,
    },
  };
}
