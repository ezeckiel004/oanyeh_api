import { AccountStatus } from './profile-types';

export interface ProfileUserAccount {
  readonly id: string;
  readonly birthDate: Date;
  readonly status: AccountStatus;
}
