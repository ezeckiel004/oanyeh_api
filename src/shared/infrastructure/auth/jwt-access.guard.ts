import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { ForbiddenDomainError, UnauthorizedDomainError } from '../../domain/domain-error';
import { EnvConfig } from '../../config/env.schema';
import { AuthenticatedUser, JwtAccessPayload } from './jwt-payload.type';
import { IS_PUBLIC_KEY } from './public.decorator';

@Injectable()
export class JwtAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const token = this.extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.configService.get('JWT_ACCESS_SECRET', { infer: true }),
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'TokenExpiredError') {
        throw new UnauthorizedDomainError('TOKEN_EXPIRED', 'Votre session a expiré.');
      }
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Jeton d’authentification invalide.');
    }

    if (
      payload.status === 'SUSPENDED' ||
      payload.status === 'BANNED' ||
      payload.status === 'DELETED'
    ) {
      throw new ForbiddenDomainError('ACCOUNT_SUSPENDED', 'Ce compte est suspendu ou désactivé.');
    }

    request.user = {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
      status: payload.status,
    };

    return true;
  }

  private extractBearerToken(request: Request): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader) {
      return null;
    }
    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    return token.trim();
  }
}
