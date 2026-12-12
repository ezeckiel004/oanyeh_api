import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiCreatedResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UnauthorizedDomainError } from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { Public } from '../../../../shared/infrastructure/auth/public.decorator';
import { GetMeUseCase } from '../../application/use-cases/get-me.use-case';
import { LoginUseCase } from '../../application/use-cases/login.use-case';
import { LogoutAllUseCase } from '../../application/use-cases/logout-all.use-case';
import { LogoutUseCase } from '../../application/use-cases/logout.use-case';
import { RefreshSessionUseCase } from '../../application/use-cases/refresh-session.use-case';
import { RegisterUseCase } from '../../application/use-cases/register.use-case';
import { ResendVerificationUseCase } from '../../application/use-cases/resend-verification.use-case';
import { VerifyContactUseCase } from '../../application/use-cases/verify-contact.use-case';
import {
  AuthTokensResponseDto,
  AuthUserViewDto,
  RegisterResponseDto,
} from '../dtos/auth.response.dto';
import { LoginRequestDto } from '../dtos/login.request.dto';
import { RefreshTokenRequestDto } from '../dtos/refresh-token.request.dto';
import { RegisterRequestDto } from '../dtos/register.request.dto';
import { ResendVerificationRequestDto } from '../dtos/resend-verification.request.dto';
import { VerifyContactRequestDto } from '../dtos/verify-contact.request.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registerUseCase: RegisterUseCase,
    private readonly verifyContactUseCase: VerifyContactUseCase,
    private readonly resendVerificationUseCase: ResendVerificationUseCase,
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshSessionUseCase: RefreshSessionUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly logoutAllUseCase: LogoutAllUseCase,
    private readonly getMeUseCase: GetMeUseCase,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    operationId: 'auth_register',
    summary: "Inscription d'un nouvel utilisateur (18+ obligatoire — R4)",
  })
  @ApiCreatedResponse({ type: RegisterResponseDto })
  async register(@Body() body: RegisterRequestDto): Promise<RegisterResponseDto> {
    return this.registerUseCase.execute({
      email: body.email,
      phoneE164: body.phoneE164 ?? null,
      password: body.password,
      birthDate: body.birthDate,
      acceptedTermsVersion: body.acceptedTermsVersion,
      acceptedPrivacyVersion: body.acceptedPrivacyVersion,
    });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-contact')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'auth_verifyContact',
    summary: 'Vérifie le code OTP email obligatoire et active le compte (D4)',
  })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  async verifyContact(@Body() body: VerifyContactRequestDto): Promise<AuthTokensResponseDto> {
    return this.verifyContactUseCase.execute({
      email: body.email,
      channel: body.channel,
      code: body.code,
    });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('resend-verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'auth_resendVerification',
    summary: 'Renvoie le code OTP de vérification par email (D4)',
  })
  @ApiNoContentResponse()
  async resendVerification(@Body() body: ResendVerificationRequestDto): Promise<void> {
    await this.resendVerificationUseCase.execute({
      email: body.email,
      channel: body.channel,
    });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'auth_login',
    summary: 'Connexion par email et mot de passe',
  })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  async login(@Body() body: LoginRequestDto): Promise<AuthTokensResponseDto> {
    return this.loginUseCase.execute({
      email: body.email,
      password: body.password,
    });
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'auth_refresh',
    summary: 'Renouvellement avec rotation stricte du refresh token',
  })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  async refresh(@Body() body: RefreshTokenRequestDto): Promise<AuthTokensResponseDto> {
    return this.refreshSessionUseCase.execute({
      refreshToken: body.refreshToken,
    });
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({
    operationId: 'auth_logout',
    summary: 'Révoque la session courante (famille du refresh token)',
  })
  @ApiNoContentResponse()
  async logout(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() body: RefreshTokenRequestDto,
  ): Promise<void> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    await this.logoutUseCase.execute({
      userId: user.userId,
      refreshToken: body.refreshToken,
    });
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({
    operationId: 'auth_logoutAll',
    summary: "Révoque toutes les sessions actives de l'utilisateur",
  })
  @ApiNoContentResponse()
  async logoutAll(@CurrentUser() user: AuthenticatedUser | undefined): Promise<void> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    await this.logoutAllUseCase.execute({ userId: user.userId });
  }

  @Get('me')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({
    operationId: 'auth_getMe',
    summary: 'Retourne les informations du compte authentifié',
  })
  @ApiOkResponse({ type: AuthUserViewDto })
  async me(@CurrentUser() user: AuthenticatedUser | undefined): Promise<AuthUserViewDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    return this.getMeUseCase.execute({ userId: user.userId });
  }
}
