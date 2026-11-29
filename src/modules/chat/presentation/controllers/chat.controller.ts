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
import { ListConversationsUseCase } from '../../application/use-cases/list-conversations.use-case';
import { ListMessagesUseCase } from '../../application/use-cases/list-messages.use-case';
import { MarkMessagesReadUseCase } from '../../application/use-cases/mark-messages-read.use-case';
import { SendMessageUseCase } from '../../application/use-cases/send-message.use-case';
import {
  ListConversationsQueryDto,
  ListMessagesQueryDto,
  MarkReadRequestDto,
  SendMessageRequestDto,
} from '../dtos/chat.request.dto';
import {
  ConversationListResponseDto,
  MessageCursorResponseDto,
  MessageViewDto,
} from '../dtos/chat.response.dto';

const conversationUuidPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () =>
    new BadRequestException(["L'identifiant de conversation doit être un UUID valide."]),
});

@ApiTags('Chat')
@ApiBearerAuth('bearerAuth')
@Controller('conversations')
export class ChatController {
  constructor(
    private readonly listConversationsUseCase: ListConversationsUseCase,
    private readonly listMessagesUseCase: ListMessagesUseCase,
    private readonly sendMessageUseCase: SendMessageUseCase,
    private readonly markMessagesReadUseCase: MarkMessagesReadUseCase,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'chat_listConversations',
    summary: "Liste paginée des conversations actives de l'utilisateur",
  })
  @ApiOkResponse({ type: ConversationListResponseDto })
  async listConversations(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query() query: ListConversationsQueryDto,
  ): Promise<ConversationListResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.listConversationsUseCase.execute({
      userId: user.userId,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get(':conversationId/messages')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'chat_listMessages',
    summary: 'Historique des messages avec pagination par curseur',
  })
  @ApiOkResponse({ type: MessageCursorResponseDto })
  async listMessages(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('conversationId', conversationUuidPipe) conversationId: string,
    @Query() query: ListMessagesQueryDto,
  ): Promise<MessageCursorResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    return this.listMessagesUseCase.execute({
      userId: user.userId,
      conversationId,
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  @Post(':conversationId/messages')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    operationId: 'chat_sendMessage',
    summary: 'Envoie un message texte dans la conversation (fallback REST du WebSocket)',
  })
  @ApiCreatedResponse({ type: MessageViewDto })
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('conversationId', conversationUuidPipe) conversationId: string,
    @Body() body: SendMessageRequestDto,
  ): Promise<MessageViewDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    const created = await this.sendMessageUseCase.execute({
      userId: user.userId,
      conversationId,
      body: body.body,
    });

    return {
      messageId: created.messageId,
      conversationId: created.conversationId,
      senderId: created.senderId,
      body: created.body,
      readAt: created.readAt,
      createdAt: created.createdAt,
    };
  }

  @Post(':conversationId/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'chat_markRead',
    summary: "Marque les messages reçus comme lus jusqu'à lastReadMessageId",
  })
  @ApiNoContentResponse({ description: 'Messages marqués comme lus' })
  async markRead(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('conversationId', conversationUuidPipe) conversationId: string,
    @Body() body: MarkReadRequestDto,
  ): Promise<void> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }

    await this.markMessagesReadUseCase.execute({
      userId: user.userId,
      conversationId,
      lastReadMessageId: body.lastReadMessageId,
    });
  }
}
