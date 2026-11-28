import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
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
import { CreateReportUseCase } from '../../application/use-cases/create-report.use-case';
import { DeleteAccountUseCase } from '../../application/use-cases/delete-account.use-case';
import { ExportMyDataUseCase } from '../../application/use-cases/export-my-data.use-case';
import { CreateReportRequestDto } from '../dtos/create-report.request.dto';
import { DeleteAccountRequestDto } from '../dtos/delete-account.request.dto';
import { ReportCreatedResponseDto, UserDataExportResponseDto } from '../dtos/safety.response.dto';

@ApiTags('Safety')
@ApiBearerAuth('bearerAuth')
@Controller('safety')
export class SafetyController {
  constructor(
    private readonly createReportUseCase: CreateReportUseCase,
    private readonly exportMyDataUseCase: ExportMyDataUseCase,
    private readonly deleteAccountUseCase: DeleteAccountUseCase,
  ) {}

  @Post('reports')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    operationId: 'safety_createReport',
    summary: 'Signale un profil, un message ou une réponse révélée',
  })
  @ApiCreatedResponse({ type: ReportCreatedResponseDto })
  async createReport(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() body: CreateReportRequestDto,
  ): Promise<ReportCreatedResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.createReportUseCase.execute({
      reporterId: user.userId,
      reportedUserId: body.reportedUserId,
      contextType: body.contextType,
      contextId: body.contextId ?? null,
      reason: body.reason,
      details: body.details ?? null,
      alsoBlock: body.alsoBlock ?? true,
    });
  }

  @Get('account/export')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'safety_exportMyData',
    summary: "Export RGPD JSON des données personnelles propres à l'utilisateur (R4) sans fuite R1",
  })
  @ApiOkResponse({ type: UserDataExportResponseDto })
  async exportMyData(
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<UserDataExportResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.exportMyDataUseCase.execute({ userId: user.userId });
  }

  @Post('account/delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'safety_deleteMyAccount',
    summary: "Supprime et anonymise immédiatement le compte (droit à l'effacement — R4)",
  })
  @ApiNoContentResponse()
  async deleteMyAccount(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() body: DeleteAccountRequestDto,
  ): Promise<void> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    await this.deleteAccountUseCase.execute({
      userId: user.userId,
      currentPassword: body.currentPassword,
      confirmationText: body.confirmationText,
    });
  }
}
