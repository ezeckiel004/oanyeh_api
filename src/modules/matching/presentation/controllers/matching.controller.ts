import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UnauthorizedDomainError } from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { GetDailySuggestionsUseCase } from '../../application/use-cases/get-daily-suggestions.use-case';
import { ListIncomingInterestsUseCase } from '../../application/use-cases/list-incoming-interests.use-case';
import { ListMatchesUseCase } from '../../application/use-cases/list-matches.use-case';
import { SearchProfilesUseCase } from '../../application/use-cases/search-profiles.use-case';
import { SubmitDecisionUseCase } from '../../application/use-cases/submit-decision.use-case';
import { UnmatchUseCase } from '../../application/use-cases/unmatch.use-case';
import { GetDailySuggestionsQueryDto } from '../dtos/get-daily-suggestions.query.dto';
import {
  DailySuggestionsResponseDto,
  IncomingInterestListResponseDto,
  MatchListResponseDto,
  SearchProfilesResponseDto,
  SubmitDecisionResponseDto,
} from '../dtos/matching.response.dto';
import { PaginationQueryDto } from '../dtos/pagination.query.dto';
import { SearchProfilesQueryDto } from '../dtos/search-profiles.query.dto';
import { SubmitDecisionRequestDto } from '../dtos/submit-decision.request.dto';

const uuidParamPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de match doit être un UUID valide."]),
});

@ApiTags('Matching')
@ApiBearerAuth('bearerAuth')
@Controller('matching')
export class MatchingController {
  constructor(
    private readonly getDailySuggestionsUseCase: GetDailySuggestionsUseCase,
    private readonly submitDecisionUseCase: SubmitDecisionUseCase,
    private readonly listIncomingInterestsUseCase: ListIncomingInterestsUseCase,
    private readonly searchProfilesUseCase: SearchProfilesUseCase,
    private readonly listMatchesUseCase: ListMatchesUseCase,
    private readonly unmatchUseCase: UnmatchUseCase,
  ) {}

  @Get('suggestions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'matching_getDailySuggestions',
    summary:
      'Retourne les suggestions quotidiennes dans la limite du quota journalier (filtrage pays par défaut, ou rayon optionnel).',
  })
  @ApiOkResponse({ type: DailySuggestionsResponseDto })
  async getDailySuggestions(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query() query: GetDailySuggestionsQueryDto,
  ): Promise<DailySuggestionsResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.getDailySuggestionsUseCase.execute({
      userId: user.userId,
      page: query.page,
      limit: query.limit,
      locationMode: query.locationMode,
      radiusKm: query.radiusKm,
    });
  }

  @Post('decisions')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    operationId: 'matching_submitDecision',
    summary: 'Enregistre une décision INTERESTED ou PASS sur une suggestion active',
  })
  @ApiCreatedResponse({ type: SubmitDecisionResponseDto })
  async submitDecision(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() body: SubmitDecisionRequestDto,
  ): Promise<SubmitDecisionResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.submitDecisionUseCase.execute({
      userId: user.userId,
      targetUserId: body.targetUserId,
      decision: body.decision,
      mode: body.mode,
      fromSearch: body.fromSearch,
    });
  }

  @Get('search')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'matching_searchProfiles',
    summary: 'Recherche des profils découvrables par pseudo (displayName)',
  })
  @ApiOkResponse({ type: SearchProfilesResponseDto })
  async searchProfiles(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query() query: SearchProfilesQueryDto,
  ): Promise<SearchProfilesResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.searchProfilesUseCase.execute({
      userId: user.userId,
      query: query.q,
      limit: query.limit,
    });
  }

  @Get('incoming-interests')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'matching_listIncomingInterests',
    summary:
      "Liste des personnes qui ont déjà manifesté un intérêt envers l'utilisateur courant",
  })
  @ApiOkResponse({ type: IncomingInterestListResponseDto })
  async listIncomingInterests(
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<IncomingInterestListResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.listIncomingInterestsUseCase.execute(user.userId);
  }

  @Get('matches')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'matching_listMatches',
    summary: "Liste paginée des matchs actifs de l'utilisateur",
  })
  @ApiOkResponse({ type: MatchListResponseDto })
  async listMatches(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query() query: PaginationQueryDto,
  ): Promise<MatchListResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.listMatchesUseCase.execute({
      userId: user.userId,
      page: query.page,
      limit: query.limit,
    });
  }

  @Post('matches/:matchId/unmatch')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'matching_unmatch',
    summary: 'Met fin à un match et clôture le parcours + conversation associés',
  })
  @ApiNoContentResponse({ description: 'Match clôturé' })
  async unmatch(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('matchId', uuidParamPipe) matchId: string,
  ): Promise<void> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    await this.unmatchUseCase.execute({
      userId: user.userId,
      matchId,
    });
  }
}
