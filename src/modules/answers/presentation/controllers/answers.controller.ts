import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { UnauthorizedDomainError } from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { GetTierRevelationUseCase } from '../../application/use-cases/get-tier-revelation.use-case';
import { SubmitAnswerUseCase } from '../../application/use-cases/submit-answer.use-case';
import { SubmitAnswerResponseDto, TierRevelationResponseDto } from '../dtos/answers.response.dto';
import { SubmitAnswerRequestDto } from '../dtos/submit-answer.request.dto';

const journeyUuidParamPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de parcours doit être un UUID valide."]),
});

const questionUuidParamPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de question du parcours doit être un UUID valide."]),
});

const tierNumberParamPipe = new ParseIntPipe({
  exceptionFactory: () =>
    new BadRequestException(['Le numéro de palier doit être un entier compris entre 1 et 30.']),
});

type RequestWithId = Request & { requestId?: string };

@ApiTags('Answers')
@ApiBearerAuth('bearerAuth')
@Controller('journeys')
export class AnswersController {
  constructor(
    private readonly submitAnswerUseCase: SubmitAnswerUseCase,
    private readonly getTierRevelationUseCase: GetTierRevelationUseCase,
  ) {}

  @Post(':journeyId/tiers/:tierNumber/questions/:journeyQuestionId/answer')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    operationId: 'answers_submitAnswer',
    summary:
      "Soumet la réponse de l'utilisateur à une question du palier actif (R1 : jamais de réponse partenaire ; R2 : déblocage atomique à deux)",
  })
  @ApiCreatedResponse({ type: SubmitAnswerResponseDto })
  async submitAnswer(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('journeyId', journeyUuidParamPipe) journeyId: string,
    @Param('tierNumber', tierNumberParamPipe) tierNumber: number,
    @Param('journeyQuestionId', questionUuidParamPipe) journeyQuestionId: string,
    @Body() body: SubmitAnswerRequestDto,
    @Req() request?: RequestWithId,
  ): Promise<SubmitAnswerResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.submitAnswerUseCase.execute({
      userId: user.userId,
      journeyId,
      tierNumber,
      journeyQuestionId,
      selectedOptionKey: body.selectedOptionKey ?? null,
      textResponse: body.textResponse ?? null,
      correlationId: request?.requestId,
    });
  }

  @Get(':journeyId/tiers/:tierNumber/revelation')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'answers_getTierRevelation',
    summary:
      'Unique route retournant les réponses du partenaire (R1 : 403 TIER_NOT_REVEALED tant que les deux participants n’ont pas complété le palier)',
  })
  @ApiOkResponse({ type: TierRevelationResponseDto })
  async getTierRevelation(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('journeyId', journeyUuidParamPipe) journeyId: string,
    @Param('tierNumber', tierNumberParamPipe) tierNumber: number,
  ): Promise<TierRevelationResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.getTierRevelationUseCase.execute({
      userId: user.userId,
      journeyId,
      tierNumber,
    });
  }
}
