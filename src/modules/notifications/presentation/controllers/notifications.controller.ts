import { Body, Controller, Delete, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { timingSafeEqual } from 'crypto';
import { EnvConfig } from '../../../../shared/config/env.schema';
import {
  ForbiddenDomainError,
  UnauthorizedDomainError,
} from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { Public } from '../../../../shared/infrastructure/auth/public.decorator';
import { RegisterDevicePushTokenUseCase } from '../../application/use-cases/register-device-push-token.use-case';
import {
  SendJourneyTurnRemindersSummary,
  SendJourneyTurnRemindersUseCase,
} from '../../application/use-cases/send-journey-turn-reminders.use-case';
import { UnregisterDevicePushTokenUseCase } from '../../application/use-cases/unregister-device-push-token.use-case';
import {
  RegisterDevicePushTokenRequestDto,
  RegisterDevicePushTokenResponseDto,
  UnregisterDevicePushTokenRequestDto,
} from '../dtos/notifications.request.dto';

@ApiTags('Notifications')
@ApiBearerAuth('bearerAuth')
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly registerDevicePushTokenUseCase: RegisterDevicePushTokenUseCase,
    private readonly unregisterDevicePushTokenUseCase: UnregisterDevicePushTokenUseCase,
    private readonly sendJourneyTurnRemindersUseCase: SendJourneyTurnRemindersUseCase,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  @Post('device-tokens')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    operationId: 'notifications_registerDeviceToken',
    summary: 'Enregistre ou met à jour le token FCM de cet appareil pour recevoir les notifications push',
  })
  @ApiCreatedResponse({ type: RegisterDevicePushTokenResponseDto })
  async registerDeviceToken(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() body: RegisterDevicePushTokenRequestDto,
  ): Promise<RegisterDevicePushTokenResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.registerDevicePushTokenUseCase.execute({
      userId: user.userId,
      token: body.token,
      platform: body.platform ?? 'ANDROID',
    });
  }

  @Delete('device-tokens')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'notifications_unregisterDeviceToken',
    summary: 'Supprime le token FCM de cet appareil lors de la déconnexion',
  })
  @ApiNoContentResponse({ description: 'Jeton push supprimé' })
  async unregisterDeviceToken(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() body: UnregisterDevicePushTokenRequestDto,
  ): Promise<void> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    await this.unregisterDevicePushTokenUseCase.execute({
      userId: user.userId,
      token: body.token,
    });
  }

  @Public()
  @Post('cron/journey-reminders')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'notifications_triggerJourneyRemindersCron',
    summary: 'Déclenche le lot de rappels push pour les utilisateurs dont le tour au parcours attend',
  })
  @ApiOkResponse({ description: 'Lot de rappels exécuté' })
  async triggerJourneyRemindersCron(
    @Headers('x-cron-secret') rawSecretHeader?: string | string[],
  ): Promise<SendJourneyTurnRemindersSummary> {
    const expectedSecret = (this.configService.get('CRON_SECRET', { infer: true }) ?? '').trim();
    const providedSecret = Array.isArray(rawSecretHeader)
      ? (rawSecretHeader[0] ?? '').trim()
      : (rawSecretHeader ?? '').trim();

    if (!isSecretEqual(providedSecret, expectedSecret)) {
      throw new ForbiddenDomainError('FORBIDDEN', 'Jeton cron invalide ou non configuré.');
    }

    return this.sendJourneyTurnRemindersUseCase.execute();
  }
}

function isSecretEqual(provided: string, expected: string): boolean {
  if (expected.length < 16 || provided.length === 0) {
    return false;
  }
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}
