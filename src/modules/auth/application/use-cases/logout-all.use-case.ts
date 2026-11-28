import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IRefreshSessionRepository } from '../../domain/ports/refresh-session.repository.port';
import { LogoutAllInput } from '../dtos/auth.dtos';

export class LogoutAllUseCase {
  constructor(
    private readonly refreshSessions: IRefreshSessionRepository,
    private readonly clock: IClock,
  ) {}

  async execute(input: LogoutAllInput): Promise<void> {
    await this.refreshSessions.revokeAllForUser(input.userId, this.clock.now());
  }
}
