import { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AccountRole, AccountStatus } from '@prisma/client';
import { EnvConfig } from '../../src/shared/config/env.schema';
import {
  ForbiddenDomainError,
  UnauthorizedDomainError,
} from '../../src/shared/domain/domain-error';
import { JwtAccessGuard } from '../../src/shared/infrastructure/auth/jwt-access.guard';
import { RolesGuard } from '../../src/shared/infrastructure/auth/roles.guard';

function createHttpContext(headers: Record<string, string> = {}, user?: unknown): ExecutionContext {
  const request: Record<string, unknown> = { headers, user };
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('JwtAccessGuard & RolesGuard', () => {
  const secret = 'dev-access-secret-replace-in-production-32chars';
  const jwtService = new JwtService({ secret });
  const configService = {
    get: jest.fn().mockReturnValue(secret),
  } as unknown as ConfigService<EnvConfig, true>;

  it('allows public routes without Authorization header', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(true),
    } as unknown as Reflector;

    const guard = new JwtAccessGuard(reflector, jwtService, configService);
    const allowed = await guard.canActivate(createHttpContext());
    expect(allowed).toBe(true);
  });

  it('rejects protected routes with missing bearer token', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;

    const guard = new JwtAccessGuard(reflector, jwtService, configService);
    await expect(guard.canActivate(createHttpContext())).rejects.toThrow(UnauthorizedDomainError);
  });

  it('attaches authenticated user for valid active JWT and enforces RolesGuard', async () => {
    const token = jwtService.sign({
      sub: 'user-1',
      email: 'admin@oanyeh.local',
      role: AccountRole.ADMIN,
      status: AccountStatus.ACTIVE,
    });

    const jwtReflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const jwtGuard = new JwtAccessGuard(jwtReflector, jwtService, configService);

    const ctx = createHttpContext({ authorization: `Bearer ${token}` });
    await expect(jwtGuard.canActivate(ctx)).resolves.toBe(true);

    const req = ctx.switchToHttp().getRequest<{ user?: { role: AccountRole } }>();
    expect(req.user?.role).toBe(AccountRole.ADMIN);

    const rolesReflectorAdmin = {
      getAllAndOverride: jest.fn().mockReturnValue([AccountRole.ADMIN]),
    } as unknown as Reflector;
    const rolesGuardPass = new RolesGuard(rolesReflectorAdmin);
    expect(rolesGuardPass.canActivate(ctx)).toBe(true);

    const rolesReflectorModOnly = {
      getAllAndOverride: jest.fn().mockReturnValue([AccountRole.MODERATOR]),
    } as unknown as Reflector;
    const rolesGuardFail = new RolesGuard(rolesReflectorModOnly);
    expect(() => rolesGuardFail.canActivate(ctx)).toThrow(ForbiddenDomainError);
  });
});
