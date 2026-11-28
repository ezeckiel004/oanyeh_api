import { JwtService } from '@nestjs/jwt';
import { AccountRole, AccountStatus } from '@prisma/client';
import { JwtAccessPayload } from '../../src/shared/infrastructure/auth/jwt-payload.type';

const DEFAULT_TEST_SECRET = 'dev-access-secret-replace-in-production-32chars';

export function createTestAccessToken(
  overrides: Partial<JwtAccessPayload> = {},
  secret = DEFAULT_TEST_SECRET,
): string {
  const jwtService = new JwtService({ secret });
  const payload: JwtAccessPayload = {
    sub: overrides.sub ?? '11111111-1111-4111-8111-111111111111',
    email: overrides.email ?? 'test-user@oanyeh.local',
    role: overrides.role ?? AccountRole.USER,
    status: overrides.status ?? AccountStatus.ACTIVE,
  };
  return jwtService.sign(payload, { expiresIn: 900 });
}
