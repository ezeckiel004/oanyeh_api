import { UserAccount } from '../entities/user-account.entity';

export interface CreateUserAccountInput {
  id: string;
  email: string;
  phoneE164: string | null;
  passwordHash: string;
  birthDate: Date;
  createdAt: Date;
}

export interface IUserAccountRepository {
  findByEmail(email: string): Promise<UserAccount | null>;
  findByPhoneE164(phoneE164: string): Promise<UserAccount | null>;
  findById(id: string): Promise<UserAccount | null>;
  create(input: CreateUserAccountInput): Promise<UserAccount>;
  markEmailVerifiedAndActive(userId: string, verifiedAt: Date): Promise<UserAccount>;
}
