import { randomUUID } from 'crypto';
import {
  AccountRole,
  AccountStatus,
  FaithPreference,
  Gender,
  RelationshipMode,
} from '@prisma/client';

export interface TestUserFixture {
  id: string;
  email: string;
  birthDate: Date;
  role: AccountRole;
  status: AccountStatus;
}

export function buildUserFixture(overrides: Partial<TestUserFixture> = {}): TestUserFixture {
  const id = overrides.id ?? randomUUID();
  return {
    id,
    email: overrides.email ?? `user-${id.slice(0, 8)}@oanyeh.local`,
    birthDate: overrides.birthDate ?? new Date('1996-05-15T00:00:00.000Z'),
    role: overrides.role ?? AccountRole.USER,
    status: overrides.status ?? AccountStatus.ACTIVE,
  };
}

export interface TestProfileFixture {
  userId: string;
  displayName: string;
  countryCode: string;
  gender: Gender;
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
  ageRangeMin: number;
  ageRangeMax: number;
  isDiscoverable: boolean;
}

export function buildProfileFixture(
  userId: string,
  overrides: Partial<TestProfileFixture> = {},
): TestProfileFixture {
  return {
    userId,
    displayName: overrides.displayName ?? 'Sarah',
    countryCode: overrides.countryCode ?? 'FR',
    gender: overrides.gender ?? Gender.WOMAN,
    relationshipMode: overrides.relationshipMode ?? RelationshipMode.DATING,
    faithPreference: overrides.faithPreference ?? FaithPreference.WITHOUT_FAITH,
    intentions: overrides.intentions ?? ['SERIOUS_RELATIONSHIP'],
    values: overrides.values ?? ['HONESTY', 'KINDNESS'],
    ageRangeMin: overrides.ageRangeMin ?? 22,
    ageRangeMax: overrides.ageRangeMax ?? 38,
    isDiscoverable: overrides.isDiscoverable ?? true,
  };
}
