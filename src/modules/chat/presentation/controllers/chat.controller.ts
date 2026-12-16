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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  ForbiddenDomainError,
  UnauthorizedDomainError,
} from '../../../../shared/domain/domain-error';
import { CurrentUser } from '../../../../shared/infrastructure/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { ListConversationsUseCase } from '../../application/use-cases/list-conversations.use-case';
import { ListMessagesUseCase } from '../../application/use-cases/list-messages.use-case';
import { MarkMessagesReadUseCase } from '../../application/use-cases/mark-messages-read.use-case';
import { SendMediaMessageUseCase } from '../../application/use-cases/send-media-message.use-case';
import { SendMessageUseCase } from '../../application/use-cases/send-message.use-case';
import { ToggleAiCompanionUseCase } from '../../application/use-cases/toggle-ai-companion.use-case';
import { TriggerAiChatPromptUseCase } from '../../application/use-cases/trigger-ai-chat-prompt.use-case';
import { InvalidMediaUploadError } from '../../domain/errors/chat.errors';
import {
  ListConversationsQueryDto,
  ListMessagesQueryDto,
  MarkReadRequestDto,
  SendMediaMessageRequestDto,
  SendMessageRequestDto,
  ToggleAiCompanionRequestDto,
  TriggerAiPromptRequestDto,
} from '../dtos/chat.request.dto';
import {
  ConversationListResponseDto,
  MessageCursorResponseDto,
  MessageViewDto,
  ToggleAiCompanionResponseDto,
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
    private readonly triggerAiChatPromptUseCase?: TriggerAiChatPromptUseCase,
    private readonly toggleAiCompanionUseCase?: ToggleAiCompanionUseCase,
    private readonly sendMediaMessageUseCase?: SendMediaMessageUseCase,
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
      replyToMessageId: body.replyToMessageId ?? null,
    });

    return {
      messageId: created.messageId,
      conversationId: created.conversationId,
      senderId: created.senderId,
      senderType: created.senderType,
      replyToMessageId: created.replyToMessageId ?? null,
      replyTo: created.replyTo ?? null,
      mediaType: created.mediaType,
      mediaUrl: created.mediaUrl,
      mediaMimeType: created.mediaMimeType,
      mediaSizeBytes: created.mediaSizeBytes,
      mediaDurationMs: created.mediaDurationMs,
      body: created.body,
      readAt: created.readAt,
      createdAt: created.createdAt,
    };
  }

  @Post(':conversationId/media')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 35 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    operationId: 'chat_sendMediaMessage',
    summary: 'Envoie un média (photo, audio vocal ou vidéo) via Cloudflare R2',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'mediaType'],
      properties: {
        file: { type: 'string', format: 'binary' },
        mediaType: { type: 'string', enum: ['IMAGE', 'AUDIO', 'VIDEO'] },
        caption: { type: 'string', nullable: true, maxLength: 2000 },
        durationMs: { type: 'integer', nullable: true, minimum: 0 },
        replyToMessageId: { type: 'string', format: 'uuid', nullable: true },
        clientMessageId: { type: 'string', maxLength: 64 },
      },
    },
  })
  @ApiCreatedResponse({ type: MessageViewDto })
  async sendMediaMessage(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('conversationId', conversationUuidPipe) conversationId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: SendMediaMessageRequestDto,
  ): Promise<MessageViewDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    if (!this.sendMediaMessageUseCase) {
      throw new ForbiddenDomainError('FORBIDDEN', 'Envoi de médias indisponible.');
    }
    if (!file || !file.buffer) {
      throw new InvalidMediaUploadError('Aucun fichier média fourni.');
    }

    const created = await this.sendMediaMessageUseCase.execute({
      userId: user.userId,
      conversationId,
      mediaType: body.mediaType,
      fileBuffer: file.buffer,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      originalName: file.originalname,
      caption: body.caption ?? null,
      durationMs: body.durationMs ?? null,
      replyToMessageId: body.replyToMessageId ?? null,
      clientMessageId: body.clientMessageId,
    });

    return {
      messageId: created.messageId,
      conversationId: created.conversationId,
      senderId: created.senderId,
      senderType: created.senderType,
      replyToMessageId: created.replyToMessageId ?? null,
      replyTo: created.replyTo ?? null,
      mediaType: created.mediaType,
      mediaUrl: created.mediaUrl,
      mediaMimeType: created.mediaMimeType,
      mediaSizeBytes: created.mediaSizeBytes,
      mediaDurationMs: created.mediaDurationMs,
      body: created.body,
      readAt: created.readAt,
      createdAt: created.createdAt,
    };
  }

  @Post(':conversationId/ai-prompt')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    operationId: 'chat_triggerAiPrompt',
    summary: 'Demande une intervention au compagnon IA Oanyeh dans la conversation',
  })
  @ApiCreatedResponse({ type: MessageViewDto })
  async triggerAiPrompt(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('conversationId', conversationUuidPipe) conversationId: string,
    @Body() body: TriggerAiPromptRequestDto,
  ): Promise<MessageViewDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    if (!this.triggerAiChatPromptUseCase) {
      throw new ForbiddenDomainError('AI_COMPANION_UNAVAILABLE', 'Compagnon IA indisponible.');
    }

    return this.triggerAiChatPromptUseCase.execute({
      userId: user.userId,
      conversationId,
      promptKind: body.promptKind,
      userPrompt: body.userPrompt ?? null,
    });
  }

  @Patch(':conversationId/ai-companion')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'chat_toggleAiCompanion',
    summary: 'Active ou met en pause le compagnon IA Oanyeh pour cette conversation',
  })
  @ApiOkResponse({ type: ToggleAiCompanionResponseDto })
  async toggleAiCompanion(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('conversationId', conversationUuidPipe) conversationId: string,
    @Body() body: ToggleAiCompanionRequestDto,
  ): Promise<ToggleAiCompanionResponseDto> {
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise.');
    }
    if (!this.toggleAiCompanionUseCase) {
      throw new ForbiddenDomainError('AI_COMPANION_UNAVAILABLE', 'Compagnon IA indisponible.');
    }

    return this.toggleAiCompanionUseCase.execute({
      userId: user.userId,
      conversationId,
      enabled: body.enabled,
    });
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
