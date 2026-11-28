import { IClock } from '../../../../shared/domain/ports/clock.port';
import { InvalidRefreshTokenError } from '../../domain/errors/auth.errors';
import { IRefreshSessionRepository } from '../../domain/ports/refresh-session.repository.port';
import { ITokenServicePort } from '../../domain/ports/token-service.port';
import { LogoutInput } from '../dtos/auth.dtos';

export class LogoutUseCase {
  constructor(
    private readonly refreshSessions: IRefreshSessionRepository,
    private readonly tokenService: ITokenServicePort,
    private readonly clock: IClock,
  ) {}

  async execute(input: LogoutInput): Promise<void> {
    const tokenHash = this.tokenService.hashRefreshToken(input.refreshToken);
    const session = await this.refreshSessions.findByTokenHash(tokenHash);

    if (!session || session.userId !== input.userId) {
      throw new InvalidRefreshTokenError();
    }

    await this.refreshSessions.revokeFamily(session.tokenFamilyId, this.clock.now());
  }
}
