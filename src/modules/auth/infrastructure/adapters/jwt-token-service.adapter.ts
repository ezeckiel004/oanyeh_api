import { createHash } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { EnvConfig } from '../../../../shared/config/env.schema';
import {
  AccessTokenClaims,
  ITokenServicePort,
  RefreshTokenClaims,
  RefreshTokenVerificationResult,
} from '../../domain/ports/token-service.port';

export class JwtTokenServiceAdapter implements ITokenServicePort {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlSeconds: number;

  constructor(
    private readonly jwtService: JwtService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.accessSecret = configService.get('JWT_ACCESS_SECRET', { infer: true });
    this.refreshSecret = configService.get('JWT_REFRESH_SECRET', { infer: true });
    this.accessTtlSeconds = configService.get('JWT_ACCESS_TTL_SECONDS', { infer: true });
    this.refreshTtlSeconds = configService.get('JWT_REFRESH_TTL_SECONDS', { infer: true });
  }

  async signAccessToken(claims: AccessTokenClaims): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: claims.sub,
        email: claims.email,
        role: claims.role,
        status: claims.status,
      },
      {
        secret: this.accessSecret,
        expiresIn: this.accessTtlSeconds,
      },
    );
  }

  async signRefreshToken(claims: RefreshTokenClaims): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: claims.sub,
        jti: claims.jti,
        familyId: claims.familyId,
        tokenType: 'refresh',
      },
      {
        secret: this.refreshSecret,
        expiresIn: this.refreshTtlSeconds,
      },
    );
  }

  async verifyRefreshToken(token: string): Promise<RefreshTokenVerificationResult> {
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub?: string;
        jti?: string;
        familyId?: string;
        tokenType?: string;
      }>(token, {
        secret: this.refreshSecret,
      });

      if (
        payload.tokenType !== 'refresh' ||
        typeof payload.sub !== 'string' ||
        typeof payload.jti !== 'string' ||
        typeof payload.familyId !== 'string'
      ) {
        return { valid: false, reason: 'INVALID' };
      }

      return {
        valid: true,
        claims: {
          sub: payload.sub,
          jti: payload.jti,
          familyId: payload.familyId,
        },
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'TokenExpiredError') {
        return { valid: false, reason: 'EXPIRED' };
      }
      return { valid: false, reason: 'INVALID' };
    }
  }

  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  getAccessTtlSeconds(): number {
    return this.accessTtlSeconds;
  }

  getRefreshTtlSeconds(): number {
    return this.refreshTtlSeconds;
  }
}
