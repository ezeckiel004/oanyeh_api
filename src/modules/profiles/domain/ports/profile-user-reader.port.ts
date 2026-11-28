import { ProfileUserAccount } from '../entities/profile-user-account';

export interface IProfileUserReader {
  findById(userId: string): Promise<ProfileUserAccount | null>;
}
