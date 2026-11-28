import { BaseEntity } from '../../../../shared/domain/base-entity';
import { BirthDate } from '../value-objects/birth-date.vo';
import { Email } from '../value-objects/email.vo';
import { PhoneNumber } from '../value-objects/phone-number.vo';

export type AccountRole = 'USER' | 'MODERATOR' | 'ADMIN';

export type AccountStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED';

export interface UserAccountProps {
  id: string;
  email: Email;
  phoneE164: PhoneNumber | null;
  passwordHash: string;
  birthDate: BirthDate;
  role: AccountRole;
  status: AccountStatus;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  hasCompletedProfile: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class UserAccount extends BaseEntity<string> {
  readonly email: Email;
  readonly phoneE164: PhoneNumber | null;
  readonly passwordHash: string;
  readonly birthDate: BirthDate;
  readonly role: AccountRole;
  readonly status: AccountStatus;
  readonly emailVerifiedAt: Date | null;
  readonly phoneVerifiedAt: Date | null;
  readonly hasCompletedProfile: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  private constructor(props: UserAccountProps) {
    super(props.id);
    this.email = props.email;
    this.phoneE164 = props.phoneE164;
    this.passwordHash = props.passwordHash;
    this.birthDate = props.birthDate;
    this.role = props.role;
    this.status = props.status;
    this.emailVerifiedAt = props.emailVerifiedAt;
    this.phoneVerifiedAt = props.phoneVerifiedAt;
    this.hasCompletedProfile = props.hasCompletedProfile;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  static create(props: UserAccountProps): UserAccount {
    return new UserAccount(props);
  }

  isEmailVerified(): boolean {
    return this.emailVerifiedAt !== null;
  }

  isPhoneVerified(): boolean {
    return this.phoneVerifiedAt !== null;
  }

  isDisabled(): boolean {
    return this.status === 'SUSPENDED' || this.status === 'BANNED' || this.status === 'DELETED';
  }
}
