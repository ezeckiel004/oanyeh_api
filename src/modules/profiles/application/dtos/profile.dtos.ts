import {
  ConsentType,
  FaithPreference,
  Gender,
  RelationshipMode,
} from '../../domain/entities/profile-types';
import { ReferenceItem } from '../../domain/reference/profile-reference-data';

export interface ProfileReferenceDataOutput {
  values: ReferenceItem[];
  intentions: ReferenceItem[];
}

export interface GetMyProfileInput {
  userId: string;
}

export interface UpsertMyProfileInput {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  searchRadiusKm: number | null;
  avatarUrl: string | null;
  gender: Gender;
  seekingGenders: Gender[];
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
  ageRangeMin: number;
  ageRangeMax: number;
  isDiscoverable: boolean;
}

export interface MyProfileOutput {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  hasCoordinates: boolean;
  searchRadiusKm: number | null;
  avatarUrl: string | null;
  age: number;
  gender: Gender;
  seekingGenders: Gender[];
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
  ageRangeMin: number;
  ageRangeMax: number;
  isDiscoverable: boolean;
  updatedAt: string;
}

export interface ListConsentsInput {
  userId: string;
}

export interface UserConsentOutput {
  consentType: ConsentType;
  policyVersion: string;
  granted: boolean;
  grantedAt: string;
  revokedAt: string | null;
}

export interface ConsentListOutput {
  items: UserConsentOutput[];
}

export interface RecordConsentInput {
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  granted: boolean;
}
