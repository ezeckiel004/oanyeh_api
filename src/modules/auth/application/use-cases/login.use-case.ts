import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import {
  AccountSuspendedOrDisabledError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
} from '../../domain/errors/auth.errors';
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
  ) {}

  async execute(input: LoginInput): Promise<AuthTokensOutput> {
    const email = Email.create(input.email);
    const user = await this.userAccounts.findByEmail(email.value);

    if (!user) {
      throw new InvalidCredentialsError();
    }

    const passwordValid = await this.passwordHasher.verify(input.password, user.passwordHash);
    if (!passwordValid) {
      throw new InvalidCredentialsError();
    }

    if (user.status === 'PENDING_VERIFICATION') {
      throw new EmailNotVerifiedError();
    }

    if (user.isDisabled()) {
      throw new AccountSuspendedOrDisabledError();
    }

    const now = this.clock.now();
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
