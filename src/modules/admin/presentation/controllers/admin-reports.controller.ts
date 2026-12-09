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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnauthorizedDomainError } from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { Roles } from '../../../../shared/infrastructure/auth/roles.decorator';
import { GetReportDetailUseCase } from '../../application/use-cases/get-report-detail.use-case';
import { ListReportsUseCase } from '../../application/use-cases/list-reports.use-case';
import { ResolveReportUseCase } from '../../application/use-cases/resolve-report.use-case';
import { AdminReportsQueryDto } from '../dtos/admin.query.dto';
import {
  AdminReportDetailResponseDto,
  AdminReportListResponseDto,
} from '../dtos/admin.response.dto';
import { AdminResolveReportRequestDto } from '../dtos/admin-reports.request.dto';

const reportUuidParamPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de signalement doit être un UUID valide."]),
});

@ApiTags('Admin')
@ApiBearerAuth('bearerAuth')
@Roles('MODERATOR', 'ADMIN')
@Controller('admin/reports')
export class AdminReportsController {
  constructor(
    private readonly listReportsUseCase: ListReportsUseCase,
    private readonly getReportDetailUseCase: GetReportDetailUseCase,
    private readonly resolveReportUseCase: ResolveReportUseCase,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'admin_listReports',
    summary: 'Liste paginée des signalements pour modération (MODERATOR / ADMIN)',
  })
  @ApiOkResponse({ type: AdminReportListResponseDto })
  async listReports(@Query() query: AdminReportsQueryDto): Promise<AdminReportListResponseDto> {
    return this.listReportsUseCase.execute({
      page: query.page,
      limit: query.limit,
      status: query.status,
    });
  }

  @Get(':reportId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'admin_getReportDetail',
    summary:
      'Détail d’un signalement (uniquement le contexte signalé, jamais les réponses non révélées)',
  })
  @ApiOkResponse({ type: AdminReportDetailResponseDto })
  async getReportDetail(
    @Param('reportId', reportUuidParamPipe) reportId: string,
  ): Promise<AdminReportDetailResponseDto> {
    return this.getReportDetailUseCase.execute({
      reportId: reportId.trim().toLowerCase(),
    });
  }

  @Patch(':reportId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'admin_resolveReport',
    summary: 'Traite un signalement et applique une action de modération tracée',
  })
  @ApiOkResponse({ type: AdminReportDetailResponseDto })
  async resolveReport(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('reportId', reportUuidParamPipe) reportId: string,
    @Body() body: AdminResolveReportRequestDto,
  ): Promise<AdminReportDetailResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.resolveReportUseCase.execute({
      reportId: reportId.trim().toLowerCase(),
      actorId: user.userId.trim().toLowerCase(),
      status: body.status,
      moderationAction: body.moderationAction,
      moderatorNote: body.moderatorNote ?? null,
      suspensionDays: body.suspensionDays ?? null,
    });
  }
}
