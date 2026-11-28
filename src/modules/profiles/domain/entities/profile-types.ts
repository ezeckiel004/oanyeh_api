export const GENDERS = ['WOMAN', 'MAN', 'NON_BINARY', 'PREFER_NOT_TO_SAY'] as const;
export type Gender = (typeof GENDERS)[number];

export const RELATIONSHIP_MODES = ['DATING', 'FRIENDSHIP', 'BOTH'] as const;
export type RelationshipMode = (typeof RELATIONSHIP_MODES)[number];

export const FAITH_PREFERENCES = ['WITH_FAITH', 'WITHOUT_FAITH'] as const;
export type FaithPreference = (typeof FAITH_PREFERENCES)[number];

export const CONSENT_TYPES = [
  'TERMS_OF_SERVICE',
  'PRIVACY_POLICY',
  'AGE_DECLARATION_18_PLUS',
  'SENSITIVE_DATA_FAITH_AND_VALUES',
  'AI_SUMMARY_PROCESSING',
] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];

export const ACCOUNT_STATUSES = [
  'PENDING_VERIFICATION',
  'ACTIVE',
  'SUSPENDED',
  'BANNED',
  'DELETED',
] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const MANDATORY_DISCOVERY_CONSENTS: readonly ConsentType[] = [
  'TERMS_OF_SERVICE',
  'PRIVACY_POLICY',
  'AGE_DECLARATION_18_PLUS',
];
