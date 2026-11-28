export interface ReferenceItem {
  readonly key: string;
  readonly label: string;
}

export const PROFILE_REFERENCE_VALUES: readonly ReferenceItem[] = [
  { key: 'HONESTY', label: 'Honnêteté' },
  { key: 'KINDNESS', label: 'Bienveillance' },
  { key: 'RESPECT', label: 'Respect mutuel' },
  { key: 'LOYALTY', label: 'Fidélité et loyauté' },
  { key: 'FAMILY', label: 'Sens de la famille' },
  { key: 'EMPATHY', label: 'Empathie et écoute' },
  { key: 'AUTHENTICITY', label: 'Authenticité' },
  { key: 'COMMITMENT', label: 'Sens de l’engagement' },
  { key: 'HUMOR', label: 'Humour et légèreté' },
  { key: 'GENEROSITY', label: 'Générosité' },
  { key: 'SPIRITUALITY', label: 'Vie intérieure et sens' },
  { key: 'GROWTH', label: 'Curiosité et évolution' },
];

export const PROFILE_REFERENCE_INTENTIONS: readonly ReferenceItem[] = [
  { key: 'SERIOUS_RELATIONSHIP', label: 'Relation sérieuse et durable' },
  { key: 'LIFE_PARTNER', label: 'Construire un projet de vie à deux' },
  { key: 'MARRIAGE', label: 'Mariage ou engagement à long terme' },
  { key: 'DEEP_FRIENDSHIP', label: 'Amitié sincère et durable' },
  { key: 'MEANINGFUL_EXCHANGES', label: 'Échanges profonds et authentiques' },
  { key: 'SHARED_ACTIVITIES', label: 'Partager des projets et passions' },
];

export const VALID_VALUE_KEYS = new Set(PROFILE_REFERENCE_VALUES.map((item) => item.key));
export const VALID_INTENTION_KEYS = new Set(PROFILE_REFERENCE_INTENTIONS.map((item) => item.key));
