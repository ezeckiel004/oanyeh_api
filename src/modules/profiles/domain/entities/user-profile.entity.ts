import { BaseEntity } from '../../../../shared/domain/base-entity';
import { FaithPreference, Gender, RelationshipMode } from './profile-types';

export interface UserProfileProps {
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
  createdAt: Date;
  updatedAt: Date;
}

export class UserProfile extends BaseEntity<string> {
  readonly userId: string;
  readonly displayName: string;
  readonly bio: string | null;
  readonly city: string | null;
  readonly countryCode: string;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly searchRadiusKm: number | null;
  readonly avatarUrl: string | null;
  readonly gender: Gender;
  readonly seekingGenders: readonly Gender[];
  readonly relationshipMode: RelationshipMode;
  readonly faithPreference: FaithPreference;
  readonly intentions: readonly string[];
  readonly values: readonly string[];
  readonly ageRangeMin: number;
  readonly ageRangeMax: number;
  readonly isDiscoverable: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  private constructor(props: UserProfileProps) {
    super(props.userId);
    this.userId = props.userId;
    this.displayName = props.displayName;
    this.bio = props.bio;
    this.city = props.city;
    this.countryCode = props.countryCode;
    this.latitude = props.latitude;
    this.longitude = props.longitude;
    this.searchRadiusKm = props.searchRadiusKm;
    this.avatarUrl = props.avatarUrl;
    this.gender = props.gender;
    this.seekingGenders = [...props.seekingGenders];
    this.relationshipMode = props.relationshipMode;
    this.faithPreference = props.faithPreference;
    this.intentions = [...props.intentions];
    this.values = [...props.values];
    this.ageRangeMin = props.ageRangeMin;
    this.ageRangeMax = props.ageRangeMax;
    this.isDiscoverable = props.isDiscoverable;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  static create(props: UserProfileProps): UserProfile {
    return new UserProfile(props);
  }

  get hasCoordinates(): boolean {
    return this.latitude !== null && this.longitude !== null;
  }
}
