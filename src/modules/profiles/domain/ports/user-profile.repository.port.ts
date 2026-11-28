import { FaithPreference, Gender, RelationshipMode } from '../entities/profile-types';
import { UserProfile } from '../entities/user-profile.entity';

export interface UpsertUserProfileInput {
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

export interface IUserProfileRepository {
  findByUserId(userId: string): Promise<UserProfile | null>;
  upsert(input: UpsertUserProfileInput): Promise<UserProfile>;
  resetFaithPreferenceToWithoutFaith(userId: string): Promise<void>;
  disableDiscoverable(userId: string): Promise<void>;
}
