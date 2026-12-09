import { Controller, Get, HttpCode, HttpStatus, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnauthorizedDomainError } from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { GetTierSummaryUseCase } from '../../application/use-cases/get-tier-summary.use-case';
import { GetTierSummaryParamsDto } from '../dtos/get-tier-summary.params.dto';
import { TierSummaryResponseDto } from '../dtos/tier-summary.response.dto';

@ApiTags('Summary')
@ApiBearerAuth('bearerAuth')
@Controller('journeys')
export class SummaryController {
  constructor(private readonly getTierSummaryUseCase: GetTierSummaryUseCase) {}

  @Get(':journeyId/tiers/:tierNumber/summary')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'summary_getTierSummary',
    summary:
      'Récupère le résumé de compatibilité descriptif (R5) du palier. R1 : retourne 403 TIER_NOT_REVEALED tant que le palier n’est pas complété par les deux.',
  })
  @ApiOkResponse({ type: TierSummaryResponseDto })
  async getTierSummary(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param() params: GetTierSummaryParamsDto,
  ): Promise<TierSummaryResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.getTierSummaryUseCase.execute({
      userId: user.userId,
      journeyId: params.journeyId,
      tierNumber: params.tierNumber,
    });
  }
}
