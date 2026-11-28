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
import { BlockUserUseCase } from '../../application/use-cases/block-user.use-case';
import { ListBlocksUseCase } from '../../application/use-cases/list-blocks.use-case';
import { UnblockUserUseCase } from '../../application/use-cases/unblock-user.use-case';
import { BlockUserRequestDto } from '../dtos/block-user.request.dto';
import { BlockItemViewDto, BlockListResponseDto } from '../dtos/matching.response.dto';

const uuidParamPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de l'utilisateur doit être un UUID valide."]),
});

@ApiTags('Blocks')
@ApiBearerAuth('bearerAuth')
@Controller('blocks')
export class BlocksController {
  constructor(
    private readonly listBlocksUseCase: ListBlocksUseCase,
    private readonly blockUserUseCase: BlockUserUseCase,
    private readonly unblockUserUseCase: UnblockUserUseCase,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'blocks_listBlockedUsers',
    summary: 'Liste des utilisateurs bloqués par le compte courant',
  })
  @ApiOkResponse({ type: BlockListResponseDto })
  async listBlockedUsers(
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<BlockListResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.listBlocksUseCase.execute({
      userId: user.userId,
    });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    operationId: 'blocks_blockUser',
    summary: 'Bloque un utilisateur et ferme immédiatement tout match/duo/chat commun',
  })
  @ApiCreatedResponse({ type: BlockItemViewDto })
  async blockUser(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() body: BlockUserRequestDto,
  ): Promise<BlockItemViewDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.blockUserUseCase.execute({
      blockerUserId: user.userId,
      blockedUserId: body.blockedUserId,
    });
  }

  @Delete(':blockedUserId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'blocks_unblockUser',
    summary: 'Lève un blocage existant (ne réactive pas automatiquement les anciens matchs)',
  })
  @ApiNoContentResponse({ description: 'Blocage levé' })
  async unblockUser(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('blockedUserId', uuidParamPipe) blockedUserId: string,
  ): Promise<void> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    await this.unblockUserUseCase.execute({
      blockerUserId: user.userId,
      blockedUserId,
    });
  }
}
