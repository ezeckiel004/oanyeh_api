import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnauthorizedDomainError } from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { GetJourneyByMatchUseCase } from '../../application/use-cases/get-journey-by-match.use-case';
import { GetJourneyDetailUseCase } from '../../application/use-cases/get-journey-detail.use-case';
import { GetTierDetailUseCase } from '../../application/use-cases/get-tier-detail.use-case';
import { ListMyJourneysUseCase } from '../../application/use-cases/list-my-journeys.use-case';
import { ListJourneysQueryDto } from '../dtos/journey.query.dto';
import {
  JourneyDetailResponseDto,
  JourneyListResponseDto,
  TierDetailResponseDto,
} from '../dtos/journey.response.dto';

const matchUuidParamPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de match doit être un UUID valide."]),
});

const journeyUuidParamPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de parcours doit être un UUID valide."]),
});

const tierNumberParamPipe = new ParseIntPipe({
  exceptionFactory: () =>
    new BadRequestException(['Le numéro de palier doit être un entier compris entre 1 et 30.']),
});

@ApiTags('Journey')
@ApiBearerAuth('bearerAuth')
@Controller('journeys')
export class JourneyController {
  constructor(
    private readonly listMyJourneysUseCase: ListMyJourneysUseCase,
    private readonly getJourneyByMatchUseCase: GetJourneyByMatchUseCase,
    private readonly getJourneyDetailUseCase: GetJourneyDetailUseCase,
    private readonly getTierDetailUseCase: GetTierDetailUseCase,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'journey_listMyJourneys',
    summary: "Liste les parcours à deux de l'utilisateur",
  })
  @ApiOkResponse({ type: JourneyListResponseDto })
  async listMyJourneys(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query() query: ListJourneysQueryDto,
  ): Promise<JourneyListResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.listMyJourneysUseCase.execute({
      userId: user.userId,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get('by-match/:matchId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'journey_getJourneyByMatch',
    summary: 'Récupère le parcours associé à un match',
  })
  @ApiOkResponse({ type: JourneyDetailResponseDto })
  async getJourneyByMatch(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('matchId', matchUuidParamPipe) matchId: string,
  ): Promise<JourneyDetailResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.getJourneyByMatchUseCase.execute({
      userId: user.userId,
      matchId,
    });
  }

  @Get(':journeyId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'journey_getJourneyDetail',
    summary: "Récupère la vue d'ensemble d'un parcours et l'état de ses paliers",
  })
  @ApiOkResponse({ type: JourneyDetailResponseDto })
  async getJourneyDetail(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('journeyId', journeyUuidParamPipe) journeyId: string,
  ): Promise<JourneyDetailResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.getJourneyDetailUseCase.execute({
      userId: user.userId,
      journeyId,
    });
  }

  @Get(':journeyId/tiers/:tierNumber')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'journey_getTierDetail',
    summary:
      "Récupère les questions d'un palier et l'avancement (R1 : jamais partnerAnswer ; R2 : 403 TIER_LOCKED si verrouillé)",
  })
  @ApiOkResponse({ type: TierDetailResponseDto })
  async getTierDetail(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('journeyId', journeyUuidParamPipe) journeyId: string,
    @Param('tierNumber', tierNumberParamPipe) tierNumber: number,
  ): Promise<TierDetailResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.getTierDetailUseCase.execute({
      userId: user.userId,
      journeyId,
      tierNumber,
    });
  }
}
