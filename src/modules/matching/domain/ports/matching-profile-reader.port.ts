import { CandidateProfile } from '../entities/matching-types';

export interface IMatchingProfileReader {
  findProfileByUserId(userId: string): Promise<CandidateProfile | null>;
  findProfilesByUserIds(userIds: readonly string[]): Promise<Map<string, CandidateProfile>>;
  findDiscoverableCandidates(excludeUserIds: readonly string[]): Promise<CandidateProfile[]>;
  userExists(userId: string): Promise<boolean>;
}
