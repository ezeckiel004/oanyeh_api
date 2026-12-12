import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import {
  AccountSuspendedOrDisabledError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
  LoginRateLimitError,
} from '../../domain/errors/auth.errors';
import { ILoginAttemptTrackerPort } from '../../domain/ports/login-attempt-tracker.port';
import { IPasswordHasherPort } from '../../domain/ports/password-hasher.port';
import { IRefreshSessionRepository } from '../../domain/ports/refresh-session.repository.port';
import { ITokenServicePort } from '../../domain/ports/token-service.port';
import { IUserAccountRepository } from '../../domain/ports/user-account.repository.port';
import { Email } from '../../domain/value-objects/email.vo';
import { AuthTokensOutput, LoginInput } from '../dtos/auth.dtos';
import { prepareSessionTokens } from '../mappers/auth-token.helper';

export class LoginUseCase {
  constructor(
    private readonly userAccounts: IUserAccountRepository,
    private readonly refreshSessions: IRefreshSessionRepository,
    private readonly passwordHasher: IPasswordHasherPort,
    private readonly tokenService: ITokenServicePort,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
    private readonly loginAttemptTracker?: ILoginAttemptTrackerPort,
  ) {}

  async execute(input: LoginInput): Promise<AuthTokensOutput> {
    const email = Email.create(input.email);
    const now = this.clock.now();

    if (this.loginAttemptTracker?.isLocked(email.value, now)) {
      throw new LoginRateLimitError();
    }

    const user = await this.userAccounts.findByEmail(email.value);
    if (!user) {
      this.loginAttemptTracker?.recordFailure(email.value, now);
      throw new InvalidCredentialsError();
    }

    const passwordValid = await this.passwordHasher.verify(input.password, user.passwordHash);
    if (!passwordValid) {
      this.loginAttemptTracker?.recordFailure(email.value, now);
      throw new InvalidCredentialsError();
    }

    this.loginAttemptTracker?.reset(email.value);

    if (user.status === 'PENDING_VERIFICATION') {
      throw new EmailNotVerifiedError();
    }

    if (user.isDisabled()) {
      throw new AccountSuspendedOrDisabledError();
    }

    const familyId = this.idGenerator.nextUuid();
    const prepared = await prepareSessionTokens(
      user,
      familyId,
      now,
      this.idGenerator,
      this.tokenService,
    );

    await this.refreshSessions.create(prepared.sessionInput);

    return prepared.response;
  }
}
