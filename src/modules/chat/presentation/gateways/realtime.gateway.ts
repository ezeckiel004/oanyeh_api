import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody as WsMessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { EnvConfig } from '../../../../shared/config/env.schema';
import { DomainError } from '../../../../shared/domain/domain-error';
import { CLOCK_PORT, IClock } from '../../../../shared/domain/ports/clock.port';
import { JwtAccessPayload } from '../../../../shared/infrastructure/auth/jwt-payload.type';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { IChatRealtimeNamespaceRegistry } from '../../application/ports/realtime-namespace-registry.port';
import { AuthorizeConversationJoinUseCase } from '../../application/use-cases/authorize-conversation-join.use-case';
import { AuthorizeJourneySubscribeUseCase } from '../../application/use-cases/authorize-journey-subscribe.use-case';
import { MarkMessagesReadUseCase } from '../../application/use-cases/mark-messages-read.use-case';
import { SendMessageUseCase } from '../../application/use-cases/send-message.use-case';
import { VerifySocketUserStatusUseCase } from '../../application/use-cases/verify-socket-user-status.use-case';
import { IChatRealtimePublisher } from '../../domain/ports/chat-realtime-publisher.port';
import { isValidUuidV4, normalizeUuid } from '../../domain/value-objects/uuid.vo';
import {
  CHAT_REALTIME_NAMESPACE_REGISTRY,
  CHAT_REALTIME_PUBLISHER,
} from '../../infrastructure/chat.tokens';

interface AuthenticatedSocketData {
  userId?: string;
  authPromise?: Promise<boolean>;
}

interface ServerToClientEvents {
  'system.connected': (payload: { userId: string; serverTime: string }) => void;
  'system.error': (payload: { errorCode: string; message: string; timestamp: string }) => void;
}

type AuthedSocket = Socket<
  Record<string, unknown>,
  ServerToClientEvents,
  Record<string, never>,
  AuthenticatedSocketData
>;

export interface WsAckResponse<T = unknown> {
  ok: boolean;
  errorCode?: string;
  message?: string;
  data?: T;
}

@Injectable()
@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class RealtimeGateway
  implements
    OnGatewayInit<Namespace>,
    OnGatewayConnection<AuthedSocket>,
    OnGatewayDisconnect<AuthedSocket>
{
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly logger: PiiRedactingLogger,
    @Inject(CLOCK_PORT) private readonly clock: IClock,
    private readonly verifySocketUserStatus: VerifySocketUserStatusUseCase,
    private readonly authorizeConversationJoin: AuthorizeConversationJoinUseCase,
    private readonly authorizeJourneySubscribe: AuthorizeJourneySubscribeUseCase,
    private readonly sendMessageUseCase: SendMessageUseCase,
    private readonly markMessagesReadUseCase: MarkMessagesReadUseCase,
    @Inject(CHAT_REALTIME_PUBLISHER) private readonly realtimePublisher: IChatRealtimePublisher,
    @Inject(CHAT_REALTIME_NAMESPACE_REGISTRY)
    private readonly namespaceRegistry: IChatRealtimeNamespaceRegistry,
  ) {}

  afterInit(server: Namespace): void {
    this.namespaceRegistry.registerNamespace(server);
  }

  async handleConnection(client: AuthedSocket): Promise<void> {
    const authTask = this.authenticateSocket(client);
    client.data.authPromise = authTask;
    await authTask;
  }

  handleDisconnect(client: AuthedSocket): void {
    if (client.data.userId) {
      this.logger.log(
        { event: 'ws.disconnected', userId: client.data.userId, socketId: client.id },
        RealtimeGateway.name,
      );
    }
  }

  @SubscribeMessage('chat.join_conversation')
  async handleJoinConversation(
    @ConnectedSocket() client: AuthedSocket,
    @WsMessageBody() payload: unknown,
  ): Promise<WsAckResponse<{ conversationId: string }>> {
    const userId = await this.requireSocketUserId(client);
    if (!userId) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'Authentification requise.' };
    }

    const conversationId = this.extractUuidField(payload, 'conversationId');
    if (!conversationId) {
      return {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        message: "L'identifiant de conversation doit être un UUID valide.",
      };
    }

    try {
      await this.authorizeConversationJoin.execute({ userId, conversationId });
      await client.join(`conversation:${conversationId}`);
      return { ok: true, data: { conversationId } };
    } catch (error) {
      return this.mapErrorToAck(error, 'ws.chat.join_conversation_failed', {
        userId,
        conversationId,
      });
    }
  }

  @SubscribeMessage('chat.leave_conversation')
  async handleLeaveConversation(
    @ConnectedSocket() client: AuthedSocket,
    @WsMessageBody() payload: unknown,
  ): Promise<WsAckResponse<{ conversationId: string }>> {
    const userId = await this.requireSocketUserId(client);
    if (!userId) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'Authentification requise.' };
    }

    const conversationId = this.extractUuidField(payload, 'conversationId');
    if (!conversationId) {
      return {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        message: "L'identifiant de conversation doit être un UUID valide.",
      };
    }

    await client.leave(`conversation:${conversationId}`);
    return { ok: true, data: { conversationId } };
  }

  @SubscribeMessage('chat.send_message')
  async handleSendMessage(
    @ConnectedSocket() client: AuthedSocket,
    @WsMessageBody() payload: unknown,
  ): Promise<
    WsAckResponse<{
      messageId: string;
      clientMessageId?: string;
      replyToMessageId?: string | null;
      replyTo?: {
        messageId: string;
        senderId: string;
        senderType: 'USER' | 'AI_COMPANION';
        body: string;
        createdAt: string;
      } | null;
      createdAt: string;
    }>
  > {
    const userId = await this.requireSocketUserId(client);
    if (!userId) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'Authentification requise.' };
    }

    if (typeof payload !== 'object' || payload === null) {
      return { ok: false, errorCode: 'VALIDATION_ERROR', message: 'Payload invalide.' };
    }

    const record = payload as Record<string, unknown>;
    const conversationId = this.extractUuidField(record, 'conversationId');
    const body = typeof record.body === 'string' ? record.body : '';
    const clientMessageId =
      typeof record.clientMessageId === 'string' ? record.clientMessageId : undefined;
    const rawReplyTo = record.replyToMessageId;
    let replyToMessageId: string | null = null;
    if (rawReplyTo !== undefined && rawReplyTo !== null && rawReplyTo !== '') {
      if (typeof rawReplyTo !== 'string') {
        return {
          ok: false,
          errorCode: 'VALIDATION_ERROR',
          message: "L'identifiant du message cité doit être un UUID valide.",
        };
      }
      const normalizedReply = normalizeUuid(rawReplyTo);
      if (!isValidUuidV4(normalizedReply)) {
        return {
          ok: false,
          errorCode: 'VALIDATION_ERROR',
          message: "L'identifiant du message cité doit être un UUID valide.",
        };
      }
      replyToMessageId = normalizedReply;
    }

    if (!conversationId) {
      return {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        message: "L'identifiant de conversation doit être un UUID valide.",
      };
    }

    try {
      const result = await this.sendMessageUseCase.execute({
        userId,
        conversationId,
        body,
        clientMessageId,
        replyToMessageId,
      });

      this.logger.log(
        {
          event: 'ws.chat.message_sent',
          userId,
          conversationId,
          messageId: result.messageId,
        },
        RealtimeGateway.name,
      );

      return {
        ok: true,
        data: {
          messageId: result.messageId,
          ...(result.clientMessageId ? { clientMessageId: result.clientMessageId } : {}),
          replyToMessageId: result.replyToMessageId ?? null,
          replyTo: result.replyTo ?? null,
          createdAt: result.createdAt,
        },
      };
    } catch (error) {
      return this.mapErrorToAck(error, 'ws.chat.send_message_failed', {
        userId,
        conversationId,
      });
    }
  }

  @SubscribeMessage('chat.typing')
  async handleTyping(
    @ConnectedSocket() client: AuthedSocket,
    @WsMessageBody() payload: unknown,
  ): Promise<WsAckResponse> {
    const userId = await this.requireSocketUserId(client);
    if (!userId) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'Authentification requise.' };
    }

    if (typeof payload !== 'object' || payload === null) {
      return { ok: false, errorCode: 'VALIDATION_ERROR', message: 'Payload invalide.' };
    }

    const record = payload as Record<string, unknown>;
    const conversationId = this.extractUuidField(record, 'conversationId');
    if (!conversationId || typeof record.isTyping !== 'boolean') {
      return { ok: false, errorCode: 'VALIDATION_ERROR', message: 'Paramètres invalides.' };
    }

    try {
      await this.authorizeConversationJoin.execute({ userId, conversationId });
      this.realtimePublisher.emitTyping(client.id, {
        conversationId,
        userId,
        isTyping: record.isTyping,
      });
      return { ok: true };
    } catch (error) {
      return this.mapErrorToAck(error, 'ws.chat.typing_failed', { userId, conversationId });
    }
  }

  @SubscribeMessage('chat.mark_read')
  async handleMarkRead(
    @ConnectedSocket() client: AuthedSocket,
    @WsMessageBody() payload: unknown,
  ): Promise<WsAckResponse<{ conversationId: string; lastReadMessageId: string; readAt: string }>> {
    const userId = await this.requireSocketUserId(client);
    if (!userId) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'Authentification requise.' };
    }

    const conversationId = this.extractUuidField(payload, 'conversationId');
    const lastReadMessageId = this.extractUuidField(payload, 'lastReadMessageId');

    if (!conversationId || !lastReadMessageId) {
      return {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        message: 'Identifiants de conversation ou de message invalides.',
      };
    }

    try {
      const result = await this.markMessagesReadUseCase.execute({
        userId,
        conversationId,
        lastReadMessageId,
      });

      return {
        ok: true,
        data: {
          conversationId: result.conversationId,
          lastReadMessageId: result.lastReadMessageId,
          readAt: result.readAt,
        },
      };
    } catch (error) {
      return this.mapErrorToAck(error, 'ws.chat.mark_read_failed', { userId, conversationId });
    }
  }

  @SubscribeMessage('journey.subscribe')
  async handleJourneySubscribe(
    @ConnectedSocket() client: AuthedSocket,
    @WsMessageBody() payload: unknown,
  ): Promise<WsAckResponse<{ journeyId: string }>> {
    const userId = await this.requireSocketUserId(client);
    if (!userId) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'Authentification requise.' };
    }

    const journeyId = this.extractUuidField(payload, 'journeyId');
    if (!journeyId) {
      return {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        message: "L'identifiant de parcours doit être un UUID valide.",
      };
    }

    try {
      await this.authorizeJourneySubscribe.execute({ userId, journeyId });
      await client.join(`journey:${journeyId}`);
      return { ok: true, data: { journeyId } };
    } catch (error) {
      return this.mapErrorToAck(error, 'ws.journey.subscribe_failed', { userId, journeyId });
    }
  }

  @SubscribeMessage('journey.unsubscribe')
  async handleJourneyUnsubscribe(
    @ConnectedSocket() client: AuthedSocket,
    @WsMessageBody() payload: unknown,
  ): Promise<WsAckResponse<{ journeyId: string }>> {
    const userId = await this.requireSocketUserId(client);
    if (!userId) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'Authentification requise.' };
    }

    const journeyId = this.extractUuidField(payload, 'journeyId');
    if (!journeyId) {
      return {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        message: "L'identifiant de parcours doit être un UUID valide.",
      };
    }

    await client.leave(`journey:${journeyId}`);
    return { ok: true, data: { journeyId } };
  }

  private async authenticateSocket(client: AuthedSocket): Promise<boolean> {
    const token = this.extractAuthToken(client);
    if (!token) {
      return this.rejectConnection(
        client,
        'UNAUTHORIZED',
        'Authentification requise via handshake auth.',
      );
    }

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.configService.get('JWT_ACCESS_SECRET', { infer: true }),
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'TokenExpiredError') {
        return this.rejectConnection(
          client,
          'TOKEN_EXPIRED',
          'Votre session a expiré. Veuillez vous reconnecter.',
        );
      }
      return this.rejectConnection(client, 'UNAUTHORIZED', "Jeton d'authentification invalide.");
    }

    if (typeof payload.sub !== 'string' || !isValidUuidV4(payload.sub)) {
      return this.rejectConnection(client, 'UNAUTHORIZED', "Jeton d'authentification invalide.");
    }

    if (
      payload.status === 'SUSPENDED' ||
      payload.status === 'BANNED' ||
      payload.status === 'DELETED'
    ) {
      return this.rejectConnection(
        client,
        'ACCOUNT_SUSPENDED',
        'Ce compte est suspendu ou désactivé.',
      );
    }

    const userId = normalizeUuid(payload.sub);
    const dbStatus = await this.verifySocketUserStatus.execute(userId);
    if (!dbStatus) {
      return this.rejectConnection(client, 'UNAUTHORIZED', 'Compte introuvable.');
    }

    if (dbStatus !== 'ACTIVE') {
      const code = dbStatus === 'PENDING_VERIFICATION' ? 'UNAUTHORIZED' : 'ACCOUNT_SUSPENDED';
      return this.rejectConnection(client, code, 'Ce compte est inactif ou suspendu.');
    }

    client.data.userId = userId;
    await client.join(`user:${userId}`);

    const serverTime = this.clock.now().toISOString();
    client.emit('system.connected', { userId, serverTime });
    this.logger.log({ event: 'ws.connected', userId, socketId: client.id }, RealtimeGateway.name);

    return true;
  }

  /**
   * R7: Reads JWT ONLY from handshake.auth.token — NEVER from query string.
   */
  private extractAuthToken(client: AuthedSocket): string | null {
    const auth = client.handshake.auth as Record<string, unknown> | undefined;
    const raw = auth?.token;
    if (typeof raw !== 'string') {
      return null;
    }

    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return null;
    }

    if (/^bearer\s+/i.test(trimmed)) {
      const stripped = trimmed.replace(/^bearer\s+/i, '').trim();
      return stripped.length > 0 ? stripped : null;
    }

    return trimmed;
  }

  private rejectConnection(client: AuthedSocket, errorCode: string, message: string): false {
    this.logger.warn(
      { event: 'ws.auth_rejected', errorCode, socketId: client.id },
      RealtimeGateway.name,
    );
    client.emit('system.error', {
      errorCode,
      message,
      timestamp: this.clock.now().toISOString(),
    });
    client.disconnect(true);
    return false;
  }

  private async requireSocketUserId(client: AuthedSocket): Promise<string | null> {
    if (client.data.authPromise) {
      const authenticated = await client.data.authPromise;
      if (!authenticated) {
        return null;
      }
    }
    return client.data.userId ?? null;
  }

  private extractUuidField(payload: unknown, field: string): string | null {
    if (typeof payload !== 'object' || payload === null) {
      return null;
    }
    const raw = (payload as Record<string, unknown>)[field];
    if (typeof raw !== 'string') {
      return null;
    }
    const normalized = normalizeUuid(raw);
    return isValidUuidV4(normalized) ? normalized : null;
  }

  private mapErrorToAck(
    error: unknown,
    event: string,
    context: Record<string, string>,
  ): WsAckResponse<never> {
    if (error instanceof DomainError) {
      this.logger.warn({ event, errorCode: error.errorCode, ...context }, RealtimeGateway.name);
      return {
        ok: false,
        errorCode: error.errorCode,
        message: error.message,
      };
    }

    this.logger.error({ event, errorCode: 'INTERNAL_ERROR', ...context }, RealtimeGateway.name);
    return {
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'Une erreur interne est survenue.',
    };
  }
}
