import { IRefreshSessionRepository } from './refresh-session.repository.port';
import { IUserAccountRepository } from './user-account.repository.port';
import { IUserConsentRepository } from './user-consent.repository.port';
import { IVerificationCodeRepository } from './verification-code.repository.port';

export interface AuthTransactionContext {
  readonly users: IUserAccountRepository;
  readonly refreshSessions: IRefreshSessionRepository;
  readonly verificationCodes: IVerificationCodeRepository;
  readonly consents: IUserConsentRepository;
}

export interface IAuthUnitOfWork {
  runInTransaction<T>(work: (ctx: AuthTransactionContext) => Promise<T>): Promise<T>;
}
