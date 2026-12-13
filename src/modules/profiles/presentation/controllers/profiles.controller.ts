import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { EnvConfig } from '../../../../shared/config/env.schema';
import { UnauthorizedDomainError } from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { Public } from '../../../../shared/infrastructure/auth/public.decorator';
import { verifySignedAvatarSignature } from '../../../../shared/infrastructure/security/avatar-url-signature';
import { DeleteMyAvatarUseCase } from '../../application/use-cases/delete-my-avatar.use-case';
import { GetMyProfileUseCase } from '../../application/use-cases/get-my-profile.use-case';
import { GetReferenceDataUseCase } from '../../application/use-cases/get-reference-data.use-case';
import { GetUserAvatarUseCase } from '../../application/use-cases/get-user-avatar.use-case';
import { ListConsentsUseCase } from '../../application/use-cases/list-consents.use-case';
import { RecordConsentUseCase } from '../../application/use-cases/record-consent.use-case';
import { UploadMyAvatarUseCase } from '../../application/use-cases/upload-my-avatar.use-case';
import { UpsertMyProfileUseCase } from '../../application/use-cases/upsert-my-profile.use-case';
import {
  ConsentListResponseDto,
  MyProfileResponseDto,
  ProfileReferenceDataResponseDto,
  UploadAvatarResponseDto,
  UserConsentViewDto,
} from '../dtos/profile.response.dto';
import { RecordConsentRequestDto } from '../dtos/record-consent.request.dto';
import { UpsertProfileRequestDto } from '../dtos/upsert-profile.request.dto';

const avatarTargetUuidPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de l'utilisateur ciblé doit être un UUID valide."]),
});

@ApiTags('Profile')
@ApiBearerAuth('bearerAuth')
@Controller('profile')
export class ProfilesController {
  constructor(
    private readonly getReferenceDataUseCase: GetReferenceDataUseCase,
    private readonly getMyProfileUseCase: GetMyProfileUseCase,
    private readonly upsertMyProfileUseCase: UpsertMyProfileUseCase,
    private readonly listConsentsUseCase: ListConsentsUseCase,
    private readonly recordConsentUseCase: RecordConsentUseCase,
    private readonly uploadMyAvatarUseCase: UploadMyAvatarUseCase,
    private readonly deleteMyAvatarUseCase: DeleteMyAvatarUseCase,
    private readonly getUserAvatarUseCase: GetUserAvatarUseCase,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  @Get('reference-data')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'profile_getReferenceData',
    summary: 'Référentiel des valeurs, intentions et modes disponibles en français',
  })
  @ApiOkResponse({ type: ProfileReferenceDataResponseDto })
  getReferenceData(): ProfileReferenceDataResponseDto {
    return this.getReferenceDataUseCase.execute();
  }

  @Get('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'profile_getMyProfile',
    summary: "Récupère le profil complet de l'utilisateur connecté",
  })
  @ApiOkResponse({ type: MyProfileResponseDto })
  async getMyProfile(
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<MyProfileResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    return this.getMyProfileUseCase.execute({ userId: user.userId });
  }

  @Put('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'profile_upsertMyProfile',
    summary: 'Crée ou met à jour le profil (exige consentement si WITH_FAITH — R3/R4)',
  })
  @ApiOkResponse({ type: MyProfileResponseDto })
  async upsertMyProfile(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() body: UpsertProfileRequestDto,
  ): Promise<MyProfileResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    return this.upsertMyProfileUseCase.execute({
      userId: user.userId,
      displayName: body.displayName,
      bio: body.bio ?? null,
      city: body.city ?? null,
      countryCode: body.countryCode ?? 'FR',
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
      searchRadiusKm: body.searchRadiusKm ?? null,
      avatarUrl: body.avatarUrl ?? null,
      gender: body.gender,
      seekingGenders: body.seekingGenders ?? [],
      relationshipMode: body.relationshipMode,
      faithPreference: body.faithPreference,
      intentions: body.intentions,
      values: body.values,
      ageRangeMin: body.ageRangeMin ?? 18,
      ageRangeMax: body.ageRangeMax ?? 99,
      isDiscoverable: body.isDiscoverable ?? true,
    });
  }

  @Post('avatar')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    operationId: 'profile_uploadAvatar',
    summary: "Téléverse la photo de profil et génère les variantes floutées côté serveur (OANYEH)",
  })
  @ApiOkResponse({ type: UploadAvatarResponseDto })
  async uploadAvatar(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @UploadedFile() file: { buffer?: Buffer } | undefined,
  ): Promise<UploadAvatarResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    return this.uploadMyAvatarUseCase.execute({
      userId: user.userId,
      rawBuffer: file?.buffer ?? Buffer.alloc(0),
    });
  }

  @Delete('avatar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'profile_deleteAvatar',
    summary: "Supprime la photo de profil de l'utilisateur connecté",
  })
  @ApiNoContentResponse({ description: 'Photo supprimée' })
  async deleteAvatar(@CurrentUser() user: AuthenticatedUser | undefined): Promise<void> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    await this.deleteMyAvatarUseCase.execute(user.userId);
  }

  @Public()
  @Get('avatar/:targetUserId/signed')
  @ApiOperation({
    operationId: 'profile_getSignedUserAvatar',
    summary:
      'Retourne la photo JPEG signée (floutage R1 conservé) pour affichage dans les notifications push',
  })
  async getSignedUserAvatar(
    @Param('targetUserId', avatarTargetUuidPipe) targetUserId: string,
    @Query('viewer') viewerUserId: string | undefined,
    @Query('exp') rawExp: string | undefined,
    @Query('sig') sig: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
    const expSec = Number(rawExp);
    const isValid = verifySignedAvatarSignature({
      targetUserId,
      viewerUserId: viewerUserId ?? '',
      expSec,
      sig: sig ?? '',
      secret,
    });
    if (!isValid || !viewerUserId) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Lien photo invalide ou expiré.');
    }

    const avatar = await this.getUserAvatarUseCase.execute({
      viewerUserId,
      targetUserId,
      format: 'jpeg',
    });
    res.setHeader('Content-Type', avatar.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Oanyeh-Avatar-Clarity', avatar.clarity);
    res.status(HttpStatus.OK).send(avatar.data);
  }

  @Get('avatar/:targetUserId')
  @ApiOperation({
    operationId: 'profile_getUserAvatar',
    summary:
      "Retourne la photo d'un utilisateur avec floutage progressif calculé côté serveur selon le palier",
  })
  async getUserAvatar(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('targetUserId', avatarTargetUuidPipe) targetUserId: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    const avatar = await this.getUserAvatarUseCase.execute({
      viewerUserId: user.userId,
      targetUserId,
    });
    res.setHeader('Content-Type', avatar.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.setHeader('X-Oanyeh-Avatar-Clarity', avatar.clarity);
    res.status(HttpStatus.OK).send(avatar.data);
  }

  @Get('consents')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'profile_listConsents',
    summary: "Liste l'état des consentements RGPD de l'utilisateur (R4)",
  })
  @ApiOkResponse({ type: ConsentListResponseDto })
  async listConsents(
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<ConsentListResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    return this.listConsentsUseCase.execute({ userId: user.userId });
  }

  @Post('consents')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'profile_recordConsent',
    summary: 'Accorde ou révoque un consentement explicite (R4)',
  })
  @ApiOkResponse({ type: UserConsentViewDto })
  async recordConsent(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() body: RecordConsentRequestDto,
  ): Promise<UserConsentViewDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    return this.recordConsentUseCase.execute({
      userId: user.userId,
      consentType: body.consentType,
      policyVersion: body.policyVersion,
      granted: body.granted,
    });
  }
}
