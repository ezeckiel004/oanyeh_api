import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../../../shared/infrastructure/auth/roles.decorator';
import { CreateQuestionUseCase } from '../../application/use-cases/create-question.use-case';
import { ListQuestionsUseCase } from '../../application/use-cases/list-questions.use-case';
import { UpdateQuestionStatusUseCase } from '../../application/use-cases/update-question-status.use-case';
import { UpdateQuestionUseCase } from '../../application/use-cases/update-question.use-case';
import { AdminQuestionsQueryDto } from '../dtos/admin.query.dto';
import { AdminQuestionListResponseDto, AdminQuestionViewDto } from '../dtos/admin.response.dto';
import {
  AdminCreateQuestionRequestDto,
  AdminUpdateQuestionRequestDto,
  AdminUpdateQuestionStatusRequestDto,
} from '../dtos/admin-questions.request.dto';

const questionUuidParamPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de question doit être un UUID valide."]),
});

@ApiTags('Admin')
@ApiBearerAuth('bearerAuth')
@Roles('ADMIN')
@Controller('admin/questions')
export class AdminQuestionsController {
  constructor(
    private readonly listQuestionsUseCase: ListQuestionsUseCase,
    private readonly createQuestionUseCase: CreateQuestionUseCase,
    private readonly updateQuestionUseCase: UpdateQuestionUseCase,
    private readonly updateQuestionStatusUseCase: UpdateQuestionStatusUseCase,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'admin_listQuestions',
    summary: 'Liste paginée des questions et de leurs deux variantes (ADMIN)',
  })
  @ApiOkResponse({ type: AdminQuestionListResponseDto })
  async listQuestions(
    @Query() query: AdminQuestionsQueryDto,
  ): Promise<AdminQuestionListResponseDto> {
    return this.listQuestionsUseCase.execute({
      page: query.page,
      limit: query.limit,
      tierNumber: query.tierNumber,
      status: query.status,
    });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    operationId: 'admin_createQuestion',
    summary:
      'Crée une question avec obligatoirement ses variantes WITH_FAITH et WITHOUT_FAITH (R3)',
  })
  @ApiCreatedResponse({ type: AdminQuestionViewDto })
  async createQuestion(@Body() body: AdminCreateQuestionRequestDto): Promise<AdminQuestionViewDto> {
    return this.createQuestionUseCase.execute({
      code: body.code,
      tierNumber: body.tierNumber,
      category: body.category,
      questionType: body.questionType,
      withFaith: body.withFaith,
      withoutFaith: body.withoutFaith,
    });
  }

  @Patch(':questionId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'admin_updateQuestion',
    summary: 'Met à jour une question ou ses variantes (ADMIN)',
  })
  @ApiOkResponse({ type: AdminQuestionViewDto })
  async updateQuestion(
    @Param('questionId', questionUuidParamPipe) questionId: string,
    @Body() body: AdminUpdateQuestionRequestDto,
  ): Promise<AdminQuestionViewDto> {
    return this.updateQuestionUseCase.execute({
      questionId: questionId.trim().toLowerCase(),
      tierNumber: body.tierNumber,
      category: body.category,
      questionType: body.questionType,
      withFaith: body.withFaith,
      withoutFaith: body.withoutFaith,
    });
  }

  @Patch(':questionId/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'admin_updateQuestionStatus',
    summary: 'Publie ou archive une question (publication bloquée si les 2 variantes R3 manquent)',
  })
  @ApiOkResponse({ type: AdminQuestionViewDto })
  async updateQuestionStatus(
    @Param('questionId', questionUuidParamPipe) questionId: string,
    @Body() body: AdminUpdateQuestionStatusRequestDto,
  ): Promise<AdminQuestionViewDto> {
    return this.updateQuestionStatusUseCase.execute({
      questionId: questionId.trim().toLowerCase(),
      status: body.status,
    });
  }
}
