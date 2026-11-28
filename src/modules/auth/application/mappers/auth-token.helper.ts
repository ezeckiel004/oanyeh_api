import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { UserAccount } from '../../domain/entities/user-account.entity';
import { CreateRefreshSessionInput } from '../../domain/ports/refresh-session.repository.port';
import { ITokenServicePort } from '../../domain/ports/token-service.port';
import { AuthTokensOutput } from '../dtos/auth.dtos';
import { AuthUserMapper } from './auth-user.mapper';

export interface PreparedSessionTokens {
  readonly sessionInput: CreateRefreshSessionInput;
  readonly response: AuthTokensOutput;
}

export async function prepareSessionTokens(
  user: UserAccount,
  tokenFamilyId: string,
  now: Date,
  idGenerator: IIdGenerator,
  tokenService: ITokenServicePort,
): Promise<PreparedSessionTokens> {
  const sessionId = idGenerator.nextUuid();
  const refreshToken = await tokenService.signRefreshToken({
    sub: user.id,
    jti: sessionId,
    familyId: tokenFamilyId,
  });
  const accessToken = await tokenService.signAccessToken({
    sub: user.id,
    email: user.email.value,
    role: user.role,
    status: user.status,
  });

  const refreshExpiresAt = new Date(now.getTime() + tokenService.getRefreshTtlSeconds() * 1000);

  return {
    sessionInput: {
      id: sessionId,
      userId: user.id,
      tokenFamilyId,
      tokenHash: tokenService.hashRefreshToken(refreshToken),
      expiresAt: refreshExpiresAt,
      createdAt: now,
    },
    response: {
      accessToken,
      refreshToken,
      expiresInSeconds: tokenService.getAccessTtlSeconds(),
      user: AuthUserMapper.toOutput(user),
    },
  };
}
