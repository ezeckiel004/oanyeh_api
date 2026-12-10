import {
  FaithPreference,
  PrismaClient,
  QuestionCategory,
  QuestionStatus,
  QuestionType,
} from '@prisma/client';

interface SeedOption {
  optionKey: string;
  label: string;
  orderIndex: number;
}

interface SeedVariant {
  promptText: string;
  helperText?: string;
  options: SeedOption[];
}

interface SeedQuestion {
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  withFaith: SeedVariant;
  withoutFaith: SeedVariant;
}

const QUESTIONS: SeedQuestion[] = [
  // ======================== PALIER 1 — Quotidien & Rythme de vie ========================
  {
    code: 'T1_DAILY_MORNING_01',
    tierNumber: 1,
    category: QuestionCategory.DAILY_LIFE,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText:
        'Comment aimez-vous commencer une journée importante, y compris dans votre vie intérieure ?',
      helperText: 'Vous pouvez préciser votre routine ou un moment de prière/méditation.',
      options: [
        {
          optionKey: 'QUIET_PRAYER',
          label: 'Un temps calme de prière ou de gratitude',
          orderIndex: 1,
        },
        {
          optionKey: 'ACTIVE_ROUTINE',
          label: 'Sport, marche ou mouvement dès le réveil',
          orderIndex: 2,
        },
        {
          optionKey: 'SLOW_COFFEE',
          label: 'Doucement, autour d’un café et de lectures',
          orderIndex: 3,
        },
        {
          optionKey: 'DIRECT_ACTION',
          label: 'En planifiant directement les priorités du jour',
          orderIndex: 4,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Comment aimez-vous commencer une journée importante ?',
      helperText: 'Ajoutez une note si vous avez un rituel matinal particulier.',
      options: [
        {
          optionKey: 'QUIET_REFLECTION',
          label: 'Un temps calme de réflexion ou de respiration',
          orderIndex: 1,
        },
        {
          optionKey: 'ACTIVE_ROUTINE',
          label: 'Sport, marche ou mouvement dès le réveil',
          orderIndex: 2,
        },
        {
          optionKey: 'SLOW_COFFEE',
          label: 'Doucement, autour d’un café et de lectures',
          orderIndex: 3,
        },
        {
          optionKey: 'DIRECT_ACTION',
          label: 'En planifiant directement les priorités du jour',
          orderIndex: 4,
        },
      ],
    },
  },
  {
    code: 'T1_DAILY_WEEKEND_02',
    tierNumber: 1,
    category: QuestionCategory.DAILY_LIFE,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'À quoi ressemble votre dimanche ou jour de repos idéal ?',
      options: [
        {
          optionKey: 'COMMUNITY_WORSHIP',
          label: 'Un temps spirituel puis un grand repas partagé',
          orderIndex: 1,
        },
        {
          optionKey: 'NATURE_ESCAPE',
          label: 'Une escapade en nature loin des écrans',
          orderIndex: 2,
        },
        {
          optionKey: 'HOME_COCOONING',
          label: 'Calme à la maison, cuisine et lecture',
          orderIndex: 3,
        },
        {
          optionKey: 'CULTURAL_OUTING',
          label: 'Exposition, concert ou découverte en ville',
          orderIndex: 4,
        },
      ],
    },
    withoutFaith: {
      promptText: 'À quoi ressemble votre dimanche ou jour de repos idéal ?',
      options: [
        {
          optionKey: 'FRIENDS_FAMILY',
          label: 'Un grand repas chaleureux avec des proches',
          orderIndex: 1,
        },
        {
          optionKey: 'NATURE_ESCAPE',
          label: 'Une escapade en nature loin des écrans',
          orderIndex: 2,
        },
        {
          optionKey: 'HOME_COCOONING',
          label: 'Calme à la maison, cuisine et lecture',
          orderIndex: 3,
        },
        {
          optionKey: 'CULTURAL_OUTING',
          label: 'Exposition, concert ou découverte en ville',
          orderIndex: 4,
        },
      ],
    },
  },
  {
    code: 'T1_COMM_PACE_03',
    tierNumber: 1,
    category: QuestionCategory.COMMUNICATION,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Quel rythme d’échanges vous met le plus en paix dans une nouvelle relation ?',
      options: [
        { optionKey: 'DAILY_SHORT', label: 'Un message attentionné chaque jour', orderIndex: 1 },
        {
          optionKey: 'DEEP_CALLS',
          label: 'Moins fréquent mais de vrais appels posés',
          orderIndex: 2,
        },
        {
          optionKey: 'IN_PERSON',
          label: 'Se retrouver régulièrement en face à face',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Quel rythme d’échanges vous met le plus à l’aise dans une nouvelle relation ?',
      options: [
        { optionKey: 'DAILY_SHORT', label: 'Un message attentionné chaque jour', orderIndex: 1 },
        {
          optionKey: 'DEEP_CALLS',
          label: 'Moins fréquent mais de vrais appels posés',
          orderIndex: 2,
        },
        {
          optionKey: 'IN_PERSON',
          label: 'Se retrouver régulièrement en face à face',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T1_DAILY_RECHARGE_04',
    tierNumber: 1,
    category: QuestionCategory.DAILY_LIFE,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Après une semaine exigeante, comment retrouvez-vous votre équilibre ?',
      options: [
        {
          optionKey: 'SOLITUDE_SILENCE',
          label: 'Dans le silence et le recueillement',
          orderIndex: 1,
        },
        {
          optionKey: 'LOVED_ONES',
          label: 'Entouré(e) de ma famille ou d’amis proches',
          orderIndex: 2,
        },
        {
          optionKey: 'CREATIVE_HOBBY',
          label: 'Dans une activité manuelle, artistique ou musicale',
          orderIndex: 3,
        },
        { optionKey: 'OUTDOOR_SPORT', label: 'En dépensant mon énergie dehors', orderIndex: 4 },
      ],
    },
    withoutFaith: {
      promptText: 'Après une semaine exigeante, comment retrouvez-vous votre équilibre ?',
      options: [
        {
          optionKey: 'SOLITUDE_SILENCE',
          label: 'Dans le calme et du temps seul(e)',
          orderIndex: 1,
        },
        {
          optionKey: 'LOVED_ONES',
          label: 'Entouré(e) de ma famille ou d’amis proches',
          orderIndex: 2,
        },
        {
          optionKey: 'CREATIVE_HOBBY',
          label: 'Dans une activité manuelle, artistique ou musicale',
          orderIndex: 3,
        },
        { optionKey: 'OUTDOOR_SPORT', label: 'En dépensant mon énergie dehors', orderIndex: 4 },
      ],
    },
  },
  {
    code: 'T1_DAILY_SMALL_JOY_05',
    tierNumber: 1,
    category: QuestionCategory.DAILY_LIFE,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText:
        'Quelle petite attention ou bénédiction du quotidien vous touche particulièrement chez quelqu’un ?',
      helperText: 'Exprimez-vous librement en quelques phrases.',
      options: [],
    },
    withoutFaith: {
      promptText:
        'Quelle petite attention du quotidien vous touche particulièrement chez quelqu’un ?',
      helperText: 'Exprimez-vous librement en quelques phrases.',
      options: [],
    },
  },

  // ======================== PALIER 2 — Communication & Émotions ========================
  {
    code: 'T2_COMM_CONFLICT_01',
    tierNumber: 2,
    category: QuestionCategory.COMMUNICATION,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText:
        'Lors d’un désaccord sérieux, quelle attitude privilégiez-vous pour préserver le respect mutuel ?',
      options: [
        {
          optionKey: 'TALK_IMMEDIATELY',
          label: 'En parler calmement tout de suite sans laisser traîner',
          orderIndex: 1,
        },
        {
          optionKey: 'COOL_DOWN_FIRST',
          label: 'Prendre un temps de recul/prière puis revenir dialoguer',
          orderIndex: 2,
        },
        {
          optionKey: 'WRITE_THOUGHTS',
          label: 'Poser mes pensées par écrit pour être juste',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Lors d’un désaccord sérieux, quelle attitude privilégiez-vous ?',
      options: [
        {
          optionKey: 'TALK_IMMEDIATELY',
          label: 'En parler calmement tout de suite sans laisser traîner',
          orderIndex: 1,
        },
        {
          optionKey: 'COOL_DOWN_FIRST',
          label: 'Prendre un court recul puis revenir dialoguer',
          orderIndex: 2,
        },
        {
          optionKey: 'WRITE_THOUGHTS',
          label: 'Poser mes pensées par écrit pour être clair(e)',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T2_COMM_TRUST_02',
    tierNumber: 2,
    category: QuestionCategory.COMMUNICATION,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Qu’est-ce qui construit le plus vite la confiance selon vous ?',
      options: [
        {
          optionKey: 'WORD_HONORED',
          label: 'La fidélité entre les paroles et les actes',
          orderIndex: 1,
        },
        {
          optionKey: 'VULNERABILITY',
          label: 'Oser montrer ses fragilités sans masque',
          orderIndex: 2,
        },
        {
          optionKey: 'GENTLE_LISTENING',
          label: 'Une écoute patiente et sans jugement',
          orderIndex: 3,
        },
        { optionKey: 'SHARED_HUMOR', label: 'La complicité et le rire partagé', orderIndex: 4 },
      ],
    },
    withoutFaith: {
      promptText: 'Qu’est-ce qui construit le plus vite la confiance selon vous ?',
      options: [
        {
          optionKey: 'WORD_HONORED',
          label: 'La cohérence entre les paroles et les actes',
          orderIndex: 1,
        },
        {
          optionKey: 'VULNERABILITY',
          label: 'Oser montrer ses fragilités sans masque',
          orderIndex: 2,
        },
        {
          optionKey: 'GENTLE_LISTENING',
          label: 'Une écoute patiente et sans jugement',
          orderIndex: 3,
        },
        { optionKey: 'SHARED_HUMOR', label: 'La complicité et le rire partagé', orderIndex: 4 },
      ],
    },
  },
  {
    code: 'T2_COMM_VULNERABILITY_03',
    tierNumber: 2,
    category: QuestionCategory.COMMUNICATION,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText:
        'Quand vous traversez une période de doute, qu’attendez-vous en premier d’un proche ?',
      options: [
        {
          optionKey: 'SILENT_PRESENCE',
          label: 'Une présence bienveillante et priante, sans tout résoudre',
          orderIndex: 1,
        },
        {
          optionKey: 'HONEST_ADVICE',
          label: 'Un regard sincère et constructif pour avancer',
          orderIndex: 2,
        },
        {
          optionKey: 'ENCOURAGEMENT',
          label: 'Des mots d’encouragement et de réassurance',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText:
        'Quand vous traversez une période de doute, qu’attendez-vous en premier d’un proche ?',
      options: [
        {
          optionKey: 'SILENT_PRESENCE',
          label: 'Une écoute attentive, sans chercher à tout résoudre',
          orderIndex: 1,
        },
        {
          optionKey: 'HONEST_ADVICE',
          label: 'Un regard sincère et constructif pour avancer',
          orderIndex: 2,
        },
        {
          optionKey: 'ENCOURAGEMENT',
          label: 'Des mots d’encouragement et de réassurance',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T2_COMM_FEEDBACK_04',
    tierNumber: 2,
    category: QuestionCategory.COMMUNICATION,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Comment recevez-vous un reproche formulé avec sincérité ?',
      options: [
        {
          optionKey: 'GRATEFUL_REFLECT',
          label: 'Je prends le temps de me remettre en question',
          orderIndex: 1,
        },
        {
          optionKey: 'NEED_TIME',
          label: 'J’ai d’abord une émotion, puis j’y réfléchis à froid',
          orderIndex: 2,
        },
        {
          optionKey: 'DIRECT_DIALOGUE',
          label: 'J’aime clarifier tout de suite les intentions de chacun',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Comment recevez-vous une critique formulée avec bienveillance ?',
      options: [
        {
          optionKey: 'GRATEFUL_REFLECT',
          label: 'Je prends le temps de me remettre en question',
          orderIndex: 1,
        },
        {
          optionKey: 'NEED_TIME',
          label: 'J’ai d’abord une émotion, puis j’y réfléchis à froid',
          orderIndex: 2,
        },
        {
          optionKey: 'DIRECT_DIALOGUE',
          label: 'J’aime clarifier tout de suite les attentes de chacun',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T2_COMM_BOUNDARIES_05',
    tierNumber: 2,
    category: QuestionCategory.COMMUNICATION,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText:
        'Quelle limite personnelle ou quel besoin d’espace aimeriez-vous qu’on respecte toujours ?',
      options: [],
    },
    withoutFaith: {
      promptText:
        'Quelle limite personnelle ou quel besoin d’espace aimeriez-vous qu’on respecte toujours ?',
      options: [],
    },
  },

  // ======================== PALIER 3 — Valeurs & Sens ========================
  {
    code: 'T3_VALUES_CORE_01',
    tierNumber: 3,
    category: QuestionCategory.VALUES,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Dans vos choix de vie majeurs, quelle boussole prime le plus souvent ?',
      options: [
        { optionKey: 'FAITH_CONSCIENCE', label: 'Ma foi et ma conscience morale', orderIndex: 1 },
        {
          optionKey: 'FAMILY_LOYALTY',
          label: 'Le bien et la stabilité de mes proches',
          orderIndex: 2,
        },
        {
          optionKey: 'INTEGRITY_JUSTICE',
          label: 'L’intégrité et le sens de la justice',
          orderIndex: 3,
        },
        {
          optionKey: 'FREEDOM_GROWTH',
          label: 'La liberté et l’épanouissement personnel',
          orderIndex: 4,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Dans vos choix de vie majeurs, quelle boussole prime le plus souvent ?',
      options: [
        {
          optionKey: 'ETHICS_CONSCIENCE',
          label: 'Mes principes éthiques et ma conscience',
          orderIndex: 1,
        },
        {
          optionKey: 'FAMILY_LOYALTY',
          label: 'Le bien et la stabilité de mes proches',
          orderIndex: 2,
        },
        {
          optionKey: 'INTEGRITY_JUSTICE',
          label: 'L’intégrité et le sens de la justice',
          orderIndex: 3,
        },
        {
          optionKey: 'FREEDOM_GROWTH',
          label: 'La liberté et l’épanouissement personnel',
          orderIndex: 4,
        },
      ],
    },
  },
  {
    code: 'T3_FAITH_PRACTICE_02',
    tierNumber: 3,
    category: QuestionCategory.FAITH_AND_MEANING,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Quelle place souhaiteriez-vous que la spiritualité occupe dans votre duo ?',
      options: [
        {
          optionKey: 'CENTER_OF_LIFE',
          label: 'Un socle central partagé au quotidien',
          orderIndex: 1,
        },
        {
          optionKey: 'SHARED_MOMENTS',
          label: 'Des temps choisis ensemble et un respect mutuel',
          orderIndex: 2,
        },
        {
          optionKey: 'PERSONAL_RESPECTED',
          label: 'Une démarche personnelle respectée par l’autre',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText:
        'Quelle place accordez-vous aux grandes questions de sens et de philosophie de vie en duo ?',
      options: [
        {
          optionKey: 'DEEP_SHARED_ETHICS',
          label: 'Un socle de valeurs communes discuté régulièrement',
          orderIndex: 1,
        },
        {
          optionKey: 'SHARED_MOMENTS',
          label: 'Des échanges ponctuels et un respect mutuel',
          orderIndex: 2,
        },
        {
          optionKey: 'PERSONAL_RESPECTED',
          label: 'Des convictions personnelles respectées par l’autre',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T3_VALUES_GENEROSITY_03',
    tierNumber: 3,
    category: QuestionCategory.VALUES,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText:
        'Comment concevez-vous l’engagement envers les autres (solidarité, accueil, bénévolat) ?',
      options: [
        {
          optionKey: 'ACTIVE_SERVICE',
          label: 'Une priorité régulière dans notre emploi du temps',
          orderIndex: 1,
        },
        {
          optionKey: 'SPONTANEOUS_HELP',
          label: 'Être disponible dès qu’un proche ou voisin a besoin',
          orderIndex: 2,
        },
        {
          optionKey: 'FINANCIAL_SUPPORT',
          label: 'Soutenir concrètement des causes qui nous parlent',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Comment concevez-vous l’engagement citoyen ou solidaire dans votre vie ?',
      options: [
        {
          optionKey: 'ACTIVE_SERVICE',
          label: 'Une priorité régulière dans notre emploi du temps',
          orderIndex: 1,
        },
        {
          optionKey: 'SPONTANEOUS_HELP',
          label: 'Être disponible dès qu’un proche ou voisin a besoin',
          orderIndex: 2,
        },
        {
          optionKey: 'FINANCIAL_SUPPORT',
          label: 'Soutenir concrètement des causes qui nous parlent',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T3_VALUES_MONEY_04',
    tierNumber: 3,
    category: QuestionCategory.VALUES,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Quel rapport entretenez-vous avec l’argent et le niveau de vie ?',
      options: [
        {
          optionKey: 'SOBRIETY_GENEROSITY',
          label: 'Simplicité choisie et générosité',
          orderIndex: 1,
        },
        {
          optionKey: 'SECURITY_PLANNING',
          label: 'Prudence, épargne et sécurité long terme',
          orderIndex: 2,
        },
        {
          optionKey: 'EXPERIENCES_FIRST',
          label: 'Profiter d’expériences et de voyages ensemble',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Quel rapport entretenez-vous avec l’argent et le niveau de vie ?',
      options: [
        {
          optionKey: 'SOBRIETY_GENEROSITY',
          label: 'Simplicité choisie et sens du partage',
          orderIndex: 1,
        },
        {
          optionKey: 'SECURITY_PLANNING',
          label: 'Prudence, épargne et sécurité long terme',
          orderIndex: 2,
        },
        {
          optionKey: 'EXPERIENCES_FIRST',
          label: 'Profiter d’expériences et de voyages ensemble',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T3_FAITH_MEANING_05',
    tierNumber: 3,
    category: QuestionCategory.FAITH_AND_MEANING,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText: 'Qu’est-ce qui donne aujourd’hui le plus de sens et d’espérance à votre vie ?',
      options: [],
    },
    withoutFaith: {
      promptText: 'Qu’est-ce qui donne aujourd’hui le plus de sens et d’élan à votre vie ?',
      options: [],
    },
  },

  // ======================== PALIER 4 — Vision de la Relation ========================
  {
    code: 'T4_REL_COMMITMENT_01',
    tierNumber: 4,
    category: QuestionCategory.RELATIONSHIP_VISION,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Que signifie pour vous « bâtir une relation durable » ?',
      options: [
        {
          optionKey: 'SACRED_COVENANT',
          label: 'Un engagement fidèle et réfléchi dans la durée',
          orderIndex: 1,
        },
        {
          optionKey: 'DAILY_CHOICE',
          label: 'Un choix renouvelé chaque jour par le dialogue',
          orderIndex: 2,
        },
        {
          optionKey: 'MUTUAL_GROWTH',
          label: 'Grandir ensemble en soutenant la vocation de chacun',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Que signifie pour vous « bâtir une relation durable » ?',
      options: [
        {
          optionKey: 'LOYAL_PARTNERSHIP',
          label: 'Un partenariat solide et fidèle dans la durée',
          orderIndex: 1,
        },
        {
          optionKey: 'DAILY_CHOICE',
          label: 'Un choix renouvelé chaque jour par le dialogue',
          orderIndex: 2,
        },
        {
          optionKey: 'MUTUAL_GROWTH',
          label: 'Grandir ensemble en soutenant les projets de chacun',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T4_REL_FAMILY_PLACE_02',
    tierNumber: 4,
    category: QuestionCategory.RELATIONSHIP_VISION,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText:
        'Quelle place imaginez-vous pour vos familles respectives dans votre vie à deux ?',
      options: [
        {
          optionKey: 'CLOSE_REGULAR',
          label: 'Très présentes, avec des retrouvailles fréquentes',
          orderIndex: 1,
        },
        {
          optionKey: 'WARM_BALANCED',
          label: 'Chaleureuses mais avec une autonomie claire du duo',
          orderIndex: 2,
        },
        {
          optionKey: 'DISCREET_RESPECT',
          label: 'Des liens cordiaux mais plutôt espacés',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText:
        'Quelle place imaginez-vous pour vos familles respectives dans votre vie à deux ?',
      options: [
        {
          optionKey: 'CLOSE_REGULAR',
          label: 'Très présentes, avec des retrouvailles fréquentes',
          orderIndex: 1,
        },
        {
          optionKey: 'WARM_BALANCED',
          label: 'Chaleureuses mais avec une autonomie claire du duo',
          orderIndex: 2,
        },
        {
          optionKey: 'DISCREET_RESPECT',
          label: 'Des liens cordiaux mais plutôt espacés',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T4_REL_CAREER_BALANCE_03',
    tierNumber: 4,
    category: QuestionCategory.RELATIONSHIP_VISION,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Comment arbitrez-vous entre ambition professionnelle et vie personnelle ?',
      options: [
        {
          optionKey: 'LIFE_FIRST',
          label: 'La vie personnelle et relationnelle passe toujours avant',
          orderIndex: 1,
        },
        {
          optionKey: 'SEASONAL_BALANCE',
          label: 'Un équilibre souple selon les saisons de vie',
          orderIndex: 2,
        },
        {
          optionKey: 'PASSION_DRIVEN',
          label: 'Mon projet professionnel compte beaucoup et demande du soutien',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Comment arbitrez-vous entre ambition professionnelle et vie personnelle ?',
      options: [
        {
          optionKey: 'LIFE_FIRST',
          label: 'La vie personnelle et relationnelle passe toujours avant',
          orderIndex: 1,
        },
        {
          optionKey: 'SEASONAL_BALANCE',
          label: 'Un équilibre souple selon les périodes',
          orderIndex: 2,
        },
        {
          optionKey: 'PASSION_DRIVEN',
          label: 'Mon projet professionnel compte beaucoup et demande du soutien',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T4_REL_LOYALTY_04',
    tierNumber: 4,
    category: QuestionCategory.RELATIONSHIP_VISION,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'En amitié comme en amour, qu’est-ce qui est non négociable pour vous ?',
      options: [
        { optionKey: 'HONESTY', label: 'La vérité même quand elle est difficile', orderIndex: 1 },
        {
          optionKey: 'RESPECT_SPEECH',
          label: 'Le respect et l’absence de médisance',
          orderIndex: 2,
        },
        { optionKey: 'PRESENCE_TRIALS', label: 'La fidélité dans les épreuves', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'En amitié comme en amour, qu’est-ce qui est non négociable pour vous ?',
      options: [
        {
          optionKey: 'HONESTY',
          label: 'La franchise même quand elle est difficile',
          orderIndex: 1,
        },
        {
          optionKey: 'RESPECT_SPEECH',
          label: 'Le respect mutuel en public comme en privé',
          orderIndex: 2,
        },
        {
          optionKey: 'PRESENCE_TRIALS',
          label: 'La loyauté dans les moments difficiles',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T4_REL_FORGIVENESS_05',
    tierNumber: 4,
    category: QuestionCategory.RELATIONSHIP_VISION,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText:
        'Quelle place accordez-vous au pardon et à la réconciliation après une blessure ?',
      options: [],
    },
    withoutFaith: {
      promptText:
        'Comment abordez-vous la réparation et le pardon après une maladresse ou blessure ?',
      options: [],
    },
  },

  // ======================== PALIER 5 — Projets & Horizon ========================
  {
    code: 'T5_FUTURE_HORIZON_01',
    tierNumber: 5,
    category: QuestionCategory.FUTURE_PLANS,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Où et comment vous imaginez-vous vivre d’ici 3 à 5 ans ?',
      options: [
        {
          optionKey: 'ROOTED_LOCAL',
          label: 'Ancré(e) dans ma région avec une vie locale forte',
          orderIndex: 1,
        },
        { optionKey: 'NATURE_CALM', label: 'Au vert, dans un cadre plus paisible', orderIndex: 2 },
        {
          optionKey: 'CITY_DYNAMIC',
          label: 'Dans une grande ville dynamique et culturelle',
          orderIndex: 3,
        },
        {
          optionKey: 'OPEN_MOBILITY',
          label: 'Ouvert(e) à bouger selon nos projets communs',
          orderIndex: 4,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Où et comment vous imaginez-vous vivre d’ici 3 à 5 ans ?',
      options: [
        {
          optionKey: 'ROOTED_LOCAL',
          label: 'Ancré(e) dans ma région avec une vie locale forte',
          orderIndex: 1,
        },
        { optionKey: 'NATURE_CALM', label: 'Au vert, dans un cadre plus paisible', orderIndex: 2 },
        {
          optionKey: 'CITY_DYNAMIC',
          label: 'Dans une grande ville dynamique et culturelle',
          orderIndex: 3,
        },
        {
          optionKey: 'OPEN_MOBILITY',
          label: 'Ouvert(e) à bouger selon nos projets communs',
          orderIndex: 4,
        },
      ],
    },
  },
  {
    code: 'T5_FUTURE_FAMILY_02',
    tierNumber: 5,
    category: QuestionCategory.FUTURE_PLANS,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Quel regard portez-vous sur la fondation d’une famille ou la parentalité ?',
      options: [
        {
          optionKey: 'WANT_CHILDREN',
          label: 'Je souhaite avoir des enfants et bâtir un foyer',
          orderIndex: 1,
        },
        {
          optionKey: 'OPEN_DISCUSSION',
          label: 'J’y suis ouvert(e) selon la solidité du couple',
          orderIndex: 2,
        },
        { optionKey: 'NO_CHILDREN', label: 'Je n’envisage pas d’avoir d’enfants', orderIndex: 3 },
        {
          optionKey: 'FRIENDSHIP_FOCUS',
          label: 'Je cherche avant tout une amitié durable',
          orderIndex: 4,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Quel regard portez-vous sur la fondation d’une famille ou la parentalité ?',
      options: [
        { optionKey: 'WANT_CHILDREN', label: 'Je souhaite avoir des enfants', orderIndex: 1 },
        {
          optionKey: 'OPEN_DISCUSSION',
          label: 'J’y suis ouvert(e) selon la solidité du couple',
          orderIndex: 2,
        },
        { optionKey: 'NO_CHILDREN', label: 'Je n’envisage pas d’avoir d’enfants', orderIndex: 3 },
        {
          optionKey: 'FRIENDSHIP_FOCUS',
          label: 'Je cherche avant tout une amitié durable',
          orderIndex: 4,
        },
      ],
    },
  },
  {
    code: 'T5_FUTURE_HOSPITALITY_03',
    tierNumber: 5,
    category: QuestionCategory.FUTURE_PLANS,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Comment imaginez-vous l’atmosphère de votre futur chez-vous ?',
      options: [
        {
          optionKey: 'OPEN_HOUSE',
          label: 'Une maison ouverte où l’on reçoit souvent',
          orderIndex: 1,
        },
        {
          optionKey: 'PEACEFUL_SANCTUARY',
          label: 'Un refuge paisible pour se ressourcer à deux',
          orderIndex: 2,
        },
        {
          optionKey: 'BOTH_BALANCED',
          label: 'Un mélange équilibré d’accueil et d’intimité',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText: 'Comment imaginez-vous l’atmosphère de votre futur chez-vous ?',
      options: [
        {
          optionKey: 'OPEN_HOUSE',
          label: 'Un lieu chaleureux où l’on reçoit souvent',
          orderIndex: 1,
        },
        {
          optionKey: 'PEACEFUL_SANCTUARY',
          label: 'Un refuge paisible pour se ressourcer',
          orderIndex: 2,
        },
        {
          optionKey: 'BOTH_BALANCED',
          label: 'Un mélange équilibré d’accueil et de calme',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T5_FUTURE_CHALLENGES_04',
    tierNumber: 5,
    category: QuestionCategory.FUTURE_PLANS,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText:
        'Face à un imprévu majeur (changement de ville, reconversion), comment réagissez-vous ?',
      options: [
        {
          optionKey: 'PRAY_AND_PLAN',
          label: 'Je cherche la paix intérieure puis je construis un plan',
          orderIndex: 1,
        },
        {
          optionKey: 'TEAM_BRAINSTORM',
          label: 'J’en fais un projet d’équipe à réfléchir ensemble',
          orderIndex: 2,
        },
        {
          optionKey: 'ADAPT_STEP_BY_STEP',
          label: 'J’avance pas à pas avec pragmatisme',
          orderIndex: 3,
        },
      ],
    },
    withoutFaith: {
      promptText:
        'Face à un imprévu majeur (changement de ville, reconversion), comment réagissez-vous ?',
      options: [
        {
          optionKey: 'PAUSE_AND_PLAN',
          label: 'Je prends du recul puis je construis un plan',
          orderIndex: 1,
        },
        {
          optionKey: 'TEAM_BRAINSTORM',
          label: 'J’en fais un projet d’équipe à réfléchir ensemble',
          orderIndex: 2,
        },
        {
          optionKey: 'ADAPT_STEP_BY_STEP',
          label: 'J’avance pas à pas avec pragmatisme',
          orderIndex: 3,
        },
      ],
    },
  },
  {
    code: 'T5_FUTURE_DREAM_05',
    tierNumber: 5,
    category: QuestionCategory.FUTURE_PLANS,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText:
        'Si vous deviez décrire un projet qui vous tient à cœur pour les années à venir, quel serait-il ?',
      options: [],
    },
    withoutFaith: {
      promptText:
        'Si vous deviez décrire un projet qui vous tient à cœur pour les années à venir, quel serait-il ?',
      options: [],
    },
  },

  // ======================== COMPLÉMENT PALIERS 1..5 (10 QUESTIONS/PALIER + HUMOUR & SCÉNARIOS) ========================
  // --- PALIER 1 (06..10) ---
  {
    code: 'T1_HUMOR_SUPERPOWER_06',
    tierNumber: 1,
    category: QuestionCategory.HUMOR_AND_FUN,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Si vous pouviez recevoir un super-pouvoir complètement inutile au quotidien, lequel choisiriez-vous ?',
      helperText: 'Précisez comment vous l’utiliseriez avec humour.',
      options: [
        { optionKey: 'NEVER_BURNT_TOAST', label: 'Ne jamais rater une cuisson ni brûler un plat', orderIndex: 1 },
        { optionKey: 'ANIMAL_SUBTITLES', label: 'Comprendre ce que pensent vraiment les animaux de compagnie', orderIndex: 2 },
        { optionKey: 'FIND_LOST_KEYS', label: 'Retrouver instantanément tout objet égaré', orderIndex: 3 },
        { optionKey: 'PERFECT_WEATHER', label: 'Avoir toujours un rayon de soleil pile au-dessus de soi', orderIndex: 4 },
      ],
    },
    withoutFaith: {
      promptText: 'Si vous pouviez choisir un super-pouvoir complètement inutile mais drôle, lequel serait-ce ?',
      helperText: 'Précisez comment vous l’utiliseriez avec humour.',
      options: [
        { optionKey: 'NEVER_BURNT_TOAST', label: 'Ne jamais rater une cuisson ni brûler un plat', orderIndex: 1 },
        { optionKey: 'ANIMAL_SUBTITLES', label: 'Comprendre ce que pensent vraiment les animaux de compagnie', orderIndex: 2 },
        { optionKey: 'FIND_LOST_KEYS', label: 'Retrouver instantanément tout objet égaré', orderIndex: 3 },
        { optionKey: 'PERFECT_WEATHER', label: 'Avoir toujours un rayon de soleil pile au-dessus de soi', orderIndex: 4 },
      ],
    },
  },
  {
    code: 'T1_HUMOR_HABIT_07',
    tierNumber: 1,
    category: QuestionCategory.HUMOR_AND_FUN,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Quel petit travers amusant vos proches vous taquinent-ils souvent de faire ?',
      options: [
        { optionKey: 'FIVE_MORE_MINUTES', label: 'Dire « j’arrive dans 5 minutes » un peu trop optimiste', orderIndex: 1 },
        { optionKey: 'OPEN_TABS', label: 'Ouvrir 40 onglets ou noter mille idées partout', orderIndex: 2 },
        { optionKey: 'VOICE_NOTES', label: 'Envoyer des vocaux qui ressemblent à des podcasts', orderIndex: 3 },
        { optionKey: 'SNACK_RAIDER', label: 'Goûter discrètement ce qui est sur la table avant le repas', orderIndex: 4 },
      ],
    },
    withoutFaith: {
      promptText: 'Quel petit travers amusant vos proches vous taquinent-ils souvent de faire ?',
      options: [
        { optionKey: 'FIVE_MORE_MINUTES', label: 'Dire « j’arrive dans 5 minutes » un peu trop optimiste', orderIndex: 1 },
        { optionKey: 'OPEN_TABS', label: 'Ouvrir 40 onglets ou noter mille idées partout', orderIndex: 2 },
        { optionKey: 'VOICE_NOTES', label: 'Envoyer des vocaux qui ressemblent à des podcasts', orderIndex: 3 },
        { optionKey: 'SNACK_RAIDER', label: 'Goûter discrètement ce qui est sur la table avant le repas', orderIndex: 4 },
      ],
    },
  },
  {
    code: 'T1_SCENARIO_LOST_PHONE_08',
    tierNumber: 1,
    category: QuestionCategory.SCENARIOS_AND_DILEMMAS,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Scénario express : on vous retire votre téléphone pendant tout un week-end surprise, votre premier réflexe ?',
      options: [
        { optionKey: 'RELIEF_FREEDOM', label: 'Un immense soulagement, enfin déconnecté(e) !', orderIndex: 1 },
        { optionKey: 'WALK_EXPLORE', label: 'Je sors marcher, parler aux gens et observer autour', orderIndex: 2 },
        { optionKey: 'BOARD_GAMES_BOOKS', label: 'Je me plonge dans un livre ou des jeux de société', orderIndex: 3 },
        { optionKey: 'MILD_PANIC', label: 'J’avoue : 2 heures d’angoisse puis je m’y fais', orderIndex: 4 },
      ],
    },
    withoutFaith: {
      promptText: 'Scénario express : on vous retire votre téléphone pendant tout un week-end surprise, votre premier réflexe ?',
      options: [
        { optionKey: 'RELIEF_FREEDOM', label: 'Un immense soulagement, enfin déconnecté(e) !', orderIndex: 1 },
        { optionKey: 'WALK_EXPLORE', label: 'Je sors marcher, parler aux gens et observer autour', orderIndex: 2 },
        { optionKey: 'BOARD_GAMES_BOOKS', label: 'Je me plonge dans un livre ou des jeux de société', orderIndex: 3 },
        { optionKey: 'MILD_PANIC', label: 'J’avoue : 2 heures d’angoisse puis je m’y fais', orderIndex: 4 },
      ],
    },
  },
  {
    code: 'T1_FUTURE_BUCKET_LIST_09',
    tierNumber: 1,
    category: QuestionCategory.FUTURE_PLANS,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Parmi ces expériences à vivre ensemble dans les prochains mois, laquelle vous tente le plus ?',
      helperText: 'Ajoutez une idée précise si vous en avez déjà une en tête !',
      options: [
        { optionKey: 'COOK_CHALLENGE', label: 'Cuisiner un plat totalement nouveau sans recette exacte', orderIndex: 1 },
        { optionKey: 'SUNRISE_HIKE', label: 'Partir tôt voir un lever de soleil ou un point de vue', orderIndex: 2 },
        { optionKey: 'ROADTRIP_MUSIC', label: 'Un mini road-trip avec une playlist partagée', orderIndex: 3 },
        { optionKey: 'COMEDY_NIGHT', label: 'Une soirée théâtre, concert ou stand-up pour rire', orderIndex: 4 },
      ],
    },
    withoutFaith: {
      promptText: 'Parmi ces expériences à vivre ensemble dans les prochains mois, laquelle vous tente le plus ?',
      helperText: 'Ajoutez une idée précise si vous en avez déjà une en tête !',
      options: [
        { optionKey: 'COOK_CHALLENGE', label: 'Cuisiner un plat totalement nouveau sans recette exacte', orderIndex: 1 },
        { optionKey: 'SUNRISE_HIKE', label: 'Partir tôt voir un lever de soleil ou un point de vue', orderIndex: 2 },
        { optionKey: 'ROADTRIP_MUSIC', label: 'Un mini road-trip avec une playlist partagée', orderIndex: 3 },
        { optionKey: 'COMEDY_NIGHT', label: 'Une soirée théâtre, concert ou stand-up pour rire', orderIndex: 4 },
      ],
    },
  },
  {
    code: 'T1_HUMOR_ANECDOTE_10',
    tierNumber: 1,
    category: QuestionCategory.HUMOR_AND_FUN,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText: 'Racontez en deux phrases un fou rire mémorable ou une petite anecdote improbable sur vous !',
      helperText: 'Plus c’est authentique et spontané, mieux c’est.',
      options: [],
    },
    withoutFaith: {
      promptText: 'Racontez en deux phrases un fou rire mémorable ou une petite anecdote improbable sur vous !',
      helperText: 'Plus c’est authentique et spontané, mieux c’est.',
      options: [],
    },
  },

  // --- PALIER 2 (06..10) ---
  {
    code: 'T2_HUMOR_APOLOGY_06',
    tierNumber: 2,
    category: QuestionCategory.HUMOR_AND_FUN,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Après un petit malentendu, quelle façon de détendre l’atmosphère vous fait sourire à coup sûr ?',
      options: [
        { optionKey: 'FUNNY_MEME', label: 'Un message auto-dérisoire bien placé', orderIndex: 1 },
        { optionKey: 'SURPRISE_TREAT', label: 'Un thé, café ou gourmandise apporté sans un mot', orderIndex: 2 },
        { optionKey: 'DIRECT_HUG', label: 'Un regard sincère et un grand sourire complice', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Après un petit malentendu, quelle façon de détendre l’atmosphère vous fait sourire à coup sûr ?',
      options: [
        { optionKey: 'FUNNY_MEME', label: 'Un message auto-dérisoire bien placé', orderIndex: 1 },
        { optionKey: 'SURPRISE_TREAT', label: 'Un thé, café ou gourmandise apporté sans un mot', orderIndex: 2 },
        { optionKey: 'DIRECT_HUG', label: 'Un regard sincère et un grand sourire complice', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T2_SCENARIO_FLIGHT_DELAY_07',
    tierNumber: 2,
    category: QuestionCategory.SCENARIOS_AND_DILEMMAS,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Votre train ou vol a 4 heures de retard imprévu : comment transformez-vous ce moment à deux ?',
      options: [
        { optionKey: 'DEEP_TALK', label: 'On lance un jeu de questions improbables pour discuter', orderIndex: 1 },
        { optionKey: 'PEOPLE_WATCH', label: 'On invente des histoires sur les gens autour (avec gentillesse)', orderIndex: 2 },
        { optionKey: 'PLAN_B_ORGANIZE', label: 'On réorganise calmement la suite comme une vraie équipe', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Votre train ou vol a 4 heures de retard imprévu : comment transformez-vous ce moment à deux ?',
      options: [
        { optionKey: 'DEEP_TALK', label: 'On lance un jeu de questions improbables pour discuter', orderIndex: 1 },
        { optionKey: 'PEOPLE_WATCH', label: 'On invente des histoires sur les gens autour (avec gentillesse)', orderIndex: 2 },
        { optionKey: 'PLAN_B_ORGANIZE', label: 'On réorganise calmement la suite comme une vraie équipe', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T2_COMM_LOVE_LANG_08',
    tierNumber: 2,
    category: QuestionCategory.COMMUNICATION,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Dans votre manière naturelle d’encourager quelqu’un, vous passez surtout par :',
      options: [
        { optionKey: 'WORDS_OF_AFFIRMATION', label: 'Des mots précis et une vraie présence intérieure', orderIndex: 1 },
        { optionKey: 'QUALITY_TIME', label: 'Du temps 100 % consacré, téléphone posé', orderIndex: 2 },
        { optionKey: 'ACTS_OF_SERVICE', label: 'Un coup de main concret qui allège sa journée', orderIndex: 3 },
        { optionKey: 'THOUGHTFUL_GESTURES', label: 'Une petite attention surprise pensée sur mesure', orderIndex: 4 },
      ],
    },
    withoutFaith: {
      promptText: 'Dans votre manière naturelle de montrer votre affection ou amitié, vous passez surtout par :',
      options: [
        { optionKey: 'WORDS_OF_AFFIRMATION', label: 'Des mots sincères qui encouragent vraiment', orderIndex: 1 },
        { optionKey: 'QUALITY_TIME', label: 'Du temps 100 % consacré, téléphone posé', orderIndex: 2 },
        { optionKey: 'ACTS_OF_SERVICE', label: 'Un coup de main concret qui allège sa journée', orderIndex: 3 },
        { optionKey: 'THOUGHTFUL_GESTURES', label: 'Une petite attention surprise pensée sur mesure', orderIndex: 4 },
      ],
    },
  },
  {
    code: 'T2_DAILY_SPONTANEITY_09',
    tierNumber: 2,
    category: QuestionCategory.DAILY_LIFE,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Sur une échelle d’organisation, comment décririez-vous votre rythme ?',
      options: [
        { optionKey: 'AGENDA_PRO', label: 'Tout est structuré dans mon calendrier à l’avance', orderIndex: 1 },
        { optionKey: 'FLEXIBLE_FRAME', label: 'J’ai un cadre clair mais j’adore les improvisations', orderIndex: 2 },
        { optionKey: 'PURE_INSTINCT', label: 'Je fonctionne surtout à l’inspiration du moment', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Sur une échelle d’organisation, comment décririez-vous votre rythme ?',
      options: [
        { optionKey: 'AGENDA_PRO', label: 'Tout est structuré dans mon calendrier à l’avance', orderIndex: 1 },
        { optionKey: 'FLEXIBLE_FRAME', label: 'J’ai un cadre clair mais j’adore les improvisations', orderIndex: 2 },
        { optionKey: 'PURE_INSTINCT', label: 'Je fonctionne surtout à l’inspiration du moment', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T2_HUMOR_SONG_10',
    tierNumber: 2,
    category: QuestionCategory.HUMOR_AND_FUN,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText: 'Si votre état d’esprit actuel était un titre de film ou une expression drôle, ce serait quoi ?',
      options: [],
    },
    withoutFaith: {
      promptText: 'Si votre état d’esprit actuel était un titre de film ou une expression drôle, ce serait quoi ?',
      options: [],
    },
  },

  // --- PALIER 3 (06..10) ---
  {
    code: 'T3_SCENARIO_DINNER_HOST_06',
    tierNumber: 3,
    category: QuestionCategory.SCENARIOS_AND_DILEMMAS,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Vous devez inviter 3 personnalités (historiques ou actuelles) à dîner ensemble : votre priorité de table ?',
      options: [
        { optionKey: 'WISDOM_SPIRITUAL', label: 'Des figures de sagesse qui inspirent la paix', orderIndex: 1 },
        { optionKey: 'HUMOR_STORYTELLERS', label: 'Des conteurs drôles pour une soirée mémorable', orderIndex: 2 },
        { optionKey: 'BUILDERS_VISIONARIES', label: 'Des bâtisseurs qui ont changé le monde concrètement', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Vous devez inviter 3 personnalités (historiques ou actuelles) à dîner ensemble : votre priorité de table ?',
      options: [
        { optionKey: 'WISDOM_THINKERS', label: 'Des penseurs inspirants qui élargissent la vision', orderIndex: 1 },
        { optionKey: 'HUMOR_STORYTELLERS', label: 'Des conteurs drôles pour une soirée mémorable', orderIndex: 2 },
        { optionKey: 'BUILDERS_VISIONARIES', label: 'Des bâtisseurs qui ont changé le monde concrètement', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T3_HUMOR_DEBATE_07',
    tierNumber: 3,
    category: QuestionCategory.HUMOR_AND_FUN,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Grand débat léger mais décisif : dans la vie, vous êtes plutôt…',
      options: [
        { optionKey: 'EARLY_BIRD', label: 'Lève-tôt plein d’énergie dès 7h', orderIndex: 1 },
        { optionKey: 'NIGHT_OWL', label: 'Oiseau de nuit inspiré après 22h', orderIndex: 2 },
        { optionKey: 'SOLAR_ADAPTABLE', label: 'Ça dépend de la mission et du café', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Grand débat léger mais décisif : dans la vie, vous êtes plutôt…',
      options: [
        { optionKey: 'EARLY_BIRD', label: 'Lève-tôt plein d’énergie dès 7h', orderIndex: 1 },
        { optionKey: 'NIGHT_OWL', label: 'Oiseau de nuit inspiré après 22h', orderIndex: 2 },
        { optionKey: 'SOLAR_ADAPTABLE', label: 'Ça dépend du projet et du café', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T3_VALUES_GRATITUDE_08',
    tierNumber: 3,
    category: QuestionCategory.VALUES,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Quelle épreuve passée vous a finalement appris quelque chose de précieux sur vous-même ?',
      options: [
        { optionKey: 'PATIENCE_FAITH', label: 'Apprendre la patience et la confiance dans l’attente', orderIndex: 1 },
        { optionKey: 'BOUNDARIES_COURAGE', label: 'Apprendre à dire non et préserver ma paix', orderIndex: 2 },
        { optionKey: 'RESILIENCE_HUMILITY', label: 'Rebondir avec humilité et gratitude', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Quelle expérience passée vous a finalement appris quelque chose de précieux sur vous-même ?',
      options: [
        { optionKey: 'PATIENCE_TRUST', label: 'Apprendre la patience quand tout ne va pas vite', orderIndex: 1 },
        { optionKey: 'BOUNDARIES_COURAGE', label: 'Apprendre à dire non et préserver mon équilibre', orderIndex: 2 },
        { optionKey: 'RESILIENCE_HUMILITY', label: 'Rebondir avec humilité et lucidité', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T3_FUTURE_LEGACY_09',
    tierNumber: 3,
    category: QuestionCategory.FUTURE_PLANS,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Quelle trace aimeriez-vous laisser autour de vous d’ici 10 ans ?',
      options: [
        { optionKey: 'PEACE_HOSPITALITY', label: 'Un foyer ou cercle où chacun se sent accueilli', orderIndex: 1 },
        { optionKey: 'IMPACT_CREATION', label: 'Avoir bâti un projet utile qui aide beaucoup de monde', orderIndex: 2 },
        { optionKey: 'QUIET_FAITHFULNESS', label: 'Une fidélité discrète mais solide pour ceux que j’aime', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Quelle trace aimeriez-vous laisser autour de vous d’ici 10 ans ?',
      options: [
        { optionKey: 'PEACE_HOSPITALITY', label: 'Un cercle chaleureux où chacun se sent accueilli', orderIndex: 1 },
        { optionKey: 'IMPACT_CREATION', label: 'Avoir bâti un projet utile qui aide beaucoup de monde', orderIndex: 2 },
        { optionKey: 'QUIET_LOYALTY', label: 'Une présence fiable et solide pour ceux que j’aime', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T3_SCENARIO_WON_PRIZE_10',
    tierNumber: 3,
    category: QuestionCategory.SCENARIOS_AND_DILEMMAS,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText: 'Vous recevez une année sabbatique entièrement financée : qu’en faites-vous concrètement ?',
      options: [],
    },
    withoutFaith: {
      promptText: 'Vous recevez une année sabbatique entièrement financée : qu’en faites-vous concrètement ?',
      options: [],
    },
  },

  // --- PALIER 4 (06..10) ---
  {
    code: 'T4_SCENARIO_ROUTINE_RISK_06',
    tierNumber: 4,
    category: QuestionCategory.SCENARIOS_AND_DILEMMAS,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Si la routine s’installe dans une relation, comment aimez-vous raviver la flamme ou la complicité ?',
      options: [
        { optionKey: 'NEW_ADVENTURE', label: 'Planifier une escapade ou activité totalement inédite', orderIndex: 1 },
        { optionKey: 'HEART_TO_HEART', label: 'Organiser une soirée d’écoute sincère sans écrans', orderIndex: 2 },
        { optionKey: 'PLAYFUL_HUMOR', label: 'Injecter du jeu, des défis drôles et de la légèreté', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Si la routine s’installe dans une relation, comment aimez-vous raviver la complicité ?',
      options: [
        { optionKey: 'NEW_ADVENTURE', label: 'Planifier une escapade ou activité totalement inédite', orderIndex: 1 },
        { optionKey: 'HEART_TO_HEART', label: 'Organiser une soirée d’écoute sincère sans écrans', orderIndex: 2 },
        { optionKey: 'PLAYFUL_HUMOR', label: 'Injecter du jeu, des défis drôles et de la légèreté', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T4_HUMOR_COOKING_TEAM_07',
    tierNumber: 4,
    category: QuestionCategory.HUMOR_AND_FUN,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'On monte ensemble un duo en cuisine pour recevoir 8 invités surprise : quel est votre rôle officiel ?',
      options: [
        { optionKey: 'HEAD_CHEF', label: 'Chef d’orchestre aux fourneaux (et goûteur en chef)', orderIndex: 1 },
        { optionKey: 'AMBIANCE_DJ', label: 'Maître de l’ambiance, musique et accueil chaleureux', orderIndex: 2 },
        { optionKey: 'CLEANUP_NINJA', label: 'Sous-chef ultra efficace qui range en temps réel', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'On monte ensemble un duo en cuisine pour recevoir 8 invités surprise : quel est votre rôle officiel ?',
      options: [
        { optionKey: 'HEAD_CHEF', label: 'Chef d’orchestre aux fourneaux (et goûteur en chef)', orderIndex: 1 },
        { optionKey: 'AMBIANCE_DJ', label: 'Maître de l’ambiance, musique et accueil chaleureux', orderIndex: 2 },
        { optionKey: 'CLEANUP_NINJA', label: 'Sous-chef ultra efficace qui range en temps réel', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T4_REL_TECH_BALANCE_08',
    tierNumber: 4,
    category: QuestionCategory.COMMUNICATION,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Quelle règle saine aimeriez-vous poser concernant les écrans et les réseaux sociaux à deux ?',
      options: [
        { optionKey: 'PHONE_FREE_MEALS', label: 'Zéro téléphone pendant les repas et vrais moments', orderIndex: 1 },
        { optionKey: 'TRANSPARENT_TRUST', label: 'Transparence naturelle sans besoin de surveillance', orderIndex: 2 },
        { optionKey: 'DIGITAL_SABBATH', label: 'Des demi-journées déconnectées pour respirer', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Quelle règle saine aimeriez-vous poser concernant les écrans et les réseaux sociaux à deux ?',
      options: [
        { optionKey: 'PHONE_FREE_MEALS', label: 'Zéro téléphone pendant les repas et vrais moments', orderIndex: 1 },
        { optionKey: 'TRANSPARENT_TRUST', label: 'Transparence naturelle sans besoin de surveillance', orderIndex: 2 },
        { optionKey: 'DIGITAL_PAUSE', label: 'Des demi-journées déconnectées pour respirer', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T4_VALUES_FRIENDS_CIRCLE_09',
    tierNumber: 4,
    category: QuestionCategory.RELATIONSHIP_VISION,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Quelle place conservent les amis proches une fois qu’on avance dans une relation importante ?',
      options: [
        { optionKey: 'MIX_CIRCLES', label: 'On crée de belles soirées pour mêler nos cercles', orderIndex: 1 },
        { optionKey: 'KEEP_OWN_SPACE', label: 'Chacun garde aussi des moments dédiés avec ses amis', orderIndex: 2 },
        { optionKey: 'SELECTIVE_CLOSE', label: 'Peu d’amis, mais des liens profonds et durables', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Quelle place conservent les amis proches une fois qu’on avance dans une relation importante ?',
      options: [
        { optionKey: 'MIX_CIRCLES', label: 'On crée de belles soirées pour mêler nos cercles', orderIndex: 1 },
        { optionKey: 'KEEP_OWN_SPACE', label: 'Chacun garde aussi des moments dédiés avec ses amis', orderIndex: 2 },
        { optionKey: 'SELECTIVE_CLOSE', label: 'Peu d’amis, mais des liens profonds et durables', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T4_FUTURE_GREEN_FLAG_10',
    tierNumber: 4,
    category: QuestionCategory.RELATIONSHIP_VISION,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText: 'Quel détail chez quelqu’un est pour vous un « green flag » immédiat qui vous rassure ?',
      options: [],
    },
    withoutFaith: {
      promptText: 'Quel détail chez quelqu’un est pour vous un « green flag » immédiat qui vous rassure ?',
      options: [],
    },
  },

  // --- PALIER 5 (06..10) ---
  {
    code: 'T5_HUMOR_OLD_COUPLE_06',
    tierNumber: 5,
    category: QuestionCategory.HUMOR_AND_FUN,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Dans 40 ans, quelle scène drôle ou attendrissante aimeriez-vous qu’on vive encore ensemble ?',
      options: [
        { optionKey: 'STILL_LAUGHING', label: 'Avoir encore nos propres blagues privées incompréhensibles', orderIndex: 1 },
        { optionKey: 'TRAVEL_STYLE', label: 'Continuer à explorer de nouveaux endroits sac au dos (ou presque)', orderIndex: 2 },
        { optionKey: 'SUNDAY_TABLE', label: 'Préparer de grands repas chaleureux entourés de nos proches', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Dans 40 ans, quelle scène drôle ou attendrissante aimeriez-vous qu’on vive encore ensemble ?',
      options: [
        { optionKey: 'STILL_LAUGHING', label: 'Avoir encore nos propres blagues privées incompréhensibles', orderIndex: 1 },
        { optionKey: 'TRAVEL_STYLE', label: 'Continuer à explorer de nouveaux endroits sac au dos (ou presque)', orderIndex: 2 },
        { optionKey: 'SUNDAY_TABLE', label: 'Préparer de grands repas chaleureux entourés de nos proches', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T5_FUTURE_FINANCIAL_TEAM_07',
    tierNumber: 5,
    category: QuestionCategory.FUTURE_PLANS,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Si un projet commun demande de la patience financière pendant un an, comment l’abordez-vous ?',
      options: [
        { optionKey: 'BUDGET_TOGETHER', label: 'Budget transparent à deux et objectifs célébrés par étapes', orderIndex: 1 },
        { optionKey: 'CREATIVE_FRUGALITY', label: 'On rend la simplicité ludique sans perdre la joie', orderIndex: 2 },
        { optionKey: 'SAFE_CUSHION', label: 'On sécurise d’abord l’essentiel avant de prendre le moindre risque', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Si un projet commun demande de la patience financière pendant un an, comment l’abordez-vous ?',
      options: [
        { optionKey: 'BUDGET_TOGETHER', label: 'Budget transparent à deux et objectifs célébrés par étapes', orderIndex: 1 },
        { optionKey: 'CREATIVE_FRUGALITY', label: 'On rend la simplicité ludique sans perdre la joie', orderIndex: 2 },
        { optionKey: 'SAFE_CUSHION', label: 'On sécurise d’abord l’essentiel avant de prendre le moindre risque', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T5_SCENARIO_TWO_JOBS_08',
    tierNumber: 5,
    category: QuestionCategory.SCENARIOS_AND_DILEMMAS,
    questionType: QuestionType.SINGLE_CHOICE,
    withFaith: {
      promptText: 'Scénario du futur : une opportunité pro géniale apparaît à l’étranger pour l’un des deux. Votre approche ?',
      options: [
        { optionKey: 'DISCERN_TOGETHER', label: 'On pèse l’ensemble du projet de vie et de paix ensemble', orderIndex: 1 },
        { optionKey: 'ADVENTURE_YES', label: 'J’aime le mouvement : si c’est bon pour le duo, on fonce', orderIndex: 2 },
        { optionKey: 'ANCHORED_LOCAL', label: 'Je préfère bâtir durablement là où sont nos racines', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Scénario du futur : une opportunité pro géniale apparaît à l’étranger pour l’un des deux. Votre approche ?',
      options: [
        { optionKey: 'DISCERN_TOGETHER', label: 'On pèse l’ensemble du projet et l’équilibre des deux', orderIndex: 1 },
        { optionKey: 'ADVENTURE_YES', label: 'J’aime le mouvement : si c’est bon pour le duo, on fonce', orderIndex: 2 },
        { optionKey: 'ANCHORED_LOCAL', label: 'Je préfère bâtir durablement là où sont nos racines', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T5_FAITH_VALUES_TRANSMISSION_09',
    tierNumber: 5,
    category: QuestionCategory.FAITH_AND_MEANING,
    questionType: QuestionType.CHOICE_WITH_NOTE,
    withFaith: {
      promptText: 'Quelle valeur spirituelle ou humaine souhaitez-vous cultiver et transmettre en priorité ?',
      options: [
        { optionKey: 'COMPASSION_SERVICE', label: 'La compassion concrète et le service envers les autres', orderIndex: 1 },
        { optionKey: 'TRUTH_COURAGE', label: 'La droiture, le courage et la parole tenue', orderIndex: 2 },
        { optionKey: 'PEACE_JOY', label: 'La paix intérieure, la gratitude et la joie simple', orderIndex: 3 },
      ],
    },
    withoutFaith: {
      promptText: 'Quelle valeur humaine fondamentale souhaitez-vous cultiver et transmettre en priorité ?',
      options: [
        { optionKey: 'COMPASSION_SERVICE', label: 'La bienveillance concrète et l’entraide', orderIndex: 1 },
        { optionKey: 'TRUTH_COURAGE', label: 'La droiture, le courage et la parole tenue', orderIndex: 2 },
        { optionKey: 'PEACE_JOY', label: 'La sérénité, la gratitude et la joie simple', orderIndex: 3 },
      ],
    },
  },
  {
    code: 'T5_FUTURE_FIRST_MEETING_10',
    tierNumber: 5,
    category: QuestionCategory.HUMOR_AND_FUN,
    questionType: QuestionType.OPEN_TEXT,
    withFaith: {
      promptText: 'Si on devait fêter notre prochain palier dans la vraie vie autour d’un moment simple, qu’est-ce qui vous ferait plaisir ?',
      options: [],
    },
    withoutFaith: {
      promptText: 'Si on devait fêter notre prochain palier dans la vraie vie autour d’un moment simple, qu’est-ce qui vous ferait plaisir ?',
      options: [],
    },
  },
];

async function upsertVariant(
  prisma: PrismaClient,
  questionId: string,
  faithMode: FaithPreference,
  variant: SeedVariant,
): Promise<void> {
  const saved = await prisma.questionVariant.upsert({
    where: {
      questionId_faithMode: {
        questionId,
        faithMode,
      },
    },
    create: {
      questionId,
      faithMode,
      promptText: variant.promptText,
      helperText: variant.helperText ?? null,
    },
    update: {
      promptText: variant.promptText,
      helperText: variant.helperText ?? null,
    },
  });

  await prisma.questionOption.deleteMany({
    where: { variantId: saved.id },
  });

  if (variant.options.length > 0) {
    await prisma.questionOption.createMany({
      data: variant.options.map((opt) => ({
        variantId: saved.id,
        optionKey: opt.optionKey,
        label: opt.label,
        orderIndex: opt.orderIndex,
      })),
    });
  }
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    for (const item of QUESTIONS) {
      const question = await prisma.question.upsert({
        where: { code: item.code },
        create: {
          code: item.code,
          tierNumber: item.tierNumber,
          category: item.category,
          questionType: item.questionType,
          status: QuestionStatus.PUBLISHED,
        },
        update: {
          tierNumber: item.tierNumber,
          category: item.category,
          questionType: item.questionType,
          status: QuestionStatus.PUBLISHED,
        },
      });

      await upsertVariant(prisma, question.id, FaithPreference.WITH_FAITH, item.withFaith);
      await upsertVariant(prisma, question.id, FaithPreference.WITHOUT_FAITH, item.withoutFaith);
    }

    process.stdout.write(`Seeded ${QUESTIONS.length} published questions across tiers 1..5.\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Seed failed: ${message}\n`);
  process.exit(1);
});
