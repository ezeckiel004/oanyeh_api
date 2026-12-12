import { CandidateProfile } from '../entities/matching-types';

export interface DiscoverableCandidateFilter {
  countryCode?: string;
  relationshipModes?: readonly string[];
  take?: number;
}

export interface IMatchingProfileReader {
  findProfileByUserId(userId: string): Promise<CandidateProfile | null>;
  findProfilesByUserIds(userIds: readonly string[]): Promise<Map<string, CandidateProfile>>;
  findDiscoverableCandidates(
    excludeUserIds: readonly string[],
    filter?: DiscoverableCandidateFilter,
  ): Promise<CandidateProfile[]>;
  searchDiscoverableByDisplayName(
    query: string,
    excludeUserIds: readonly string[],
    limit: number,
  ): Promise<CandidateProfile[]>;
  userExists(userId: string): Promise<boolean>;
}
