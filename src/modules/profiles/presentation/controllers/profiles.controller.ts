import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnauthorizedDomainError } from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { GetMyProfileUseCase } from '../../application/use-cases/get-my-profile.use-case';
import { GetReferenceDataUseCase } from '../../application/use-cases/get-reference-data.use-case';
import { ListConsentsUseCase } from '../../application/use-cases/list-consents.use-case';
import { RecordConsentUseCase } from '../../application/use-cases/record-consent.use-case';
import { UpsertMyProfileUseCase } from '../../application/use-cases/upsert-my-profile.use-case';
import {
  ConsentListResponseDto,
  MyProfileResponseDto,
  ProfileReferenceDataResponseDto,
  UserConsentViewDto,
} from '../dtos/profile.response.dto';
import { RecordConsentRequestDto } from '../dtos/record-consent.request.dto';
import { UpsertProfileRequestDto } from '../dtos/upsert-profile.request.dto';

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
