import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import {
  InvalidRefreshTokenError,
  RefreshTokenExpiredError,
  RefreshTokenReusedError,
} from '../../domain/errors/auth.errors';
import { IAuthUnitOfWork } from '../../domain/ports/auth-unit-of-work.port';
import { IRefreshSessionRepository } from '../../domain/ports/refresh-session.repository.port';
import { ITokenServicePort } from '../../domain/ports/token-service.port';
import { IUserAccountRepository } from '../../domain/ports/user-account.repository.port';
import { AuthTokensOutput, RefreshSessionInput } from '../dtos/auth.dtos';
import { prepareSessionTokens } from '../mappers/auth-token.helper';

export class RefreshSessionUseCase {
  constructor(
    private readonly userAccounts: IUserAccountRepository,
    private readonly refreshSessions: IRefreshSessionRepository,
    private readonly unitOfWork: IAuthUnitOfWork,
    private readonly tokenService: ITokenServicePort,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: RefreshSessionInput): Promise<AuthTokensOutput> {
    const verified = await this.tokenService.verifyRefreshToken(input.refreshToken);
    if (!verified.valid) {
      if (verified.reason === 'EXPIRED') {
        throw new RefreshTokenExpiredError();
      }
      throw new InvalidRefreshTokenError();
    }

    const tokenHash = this.tokenService.hashRefreshToken(input.refreshToken);
    const existingSession = await this.refreshSessions.findByTokenHash(tokenHash);
    if (!existingSession) {
      throw new InvalidRefreshTokenError();
    }

    const now = this.clock.now();

    if (existingSession.isReused()) {
      await this.refreshSessions.revokeFamily(existingSession.tokenFamilyId, now);
      throw new RefreshTokenReusedError();
    }

    if (existingSession.isExpired(now)) {
      throw new RefreshTokenExpiredError();
    }

    const user = await this.userAccounts.findById(existingSession.userId);
    if (!user || user.status !== 'ACTIVE') {
      await this.refreshSessions.revokeFamily(existingSession.tokenFamilyId, now);
      throw new InvalidRefreshTokenError();
    }

    const prepared = await prepareSessionTokens(
      user,
      existingSession.tokenFamilyId,
      now,
      this.idGenerator,
      this.tokenService,
    );

    const rotated = await this.unitOfWork.runInTransaction(async (ctx) => {
      const claimed = await ctx.refreshSessions.markReplacedIfActive(
        existingSession.id,
        prepared.sessionInput.id,
        now,
      );
      if (!claimed) {
        return false;
      }

      await ctx.refreshSessions.create(prepared.sessionInput);
      return true;
    });

    if (!rotated) {
      await this.refreshSessions.revokeFamily(existingSession.tokenFamilyId, now);
      throw new RefreshTokenReusedError();
    }

    return prepared.response;
  }
}
