import {
  IChatRealtimeNamespaceRegistry,
  IRealtimeNamespaceHandle,
} from '../../application/ports/realtime-namespace-registry.port';
import {
  IChatRealtimePublisher,
  JourneyStatusChangedWsPayload,
  MatchCreatedWsPayload,
  MessageCreatedWsPayload,
  MessagesReadWsPayload,
  PartnerAnsweredWsPayload,
  SessionRevokedWsPayload,
  SummaryReadyWsPayload,
  TierRevealedWsPayload,
  TypingWsPayload,
} from '../../domain/ports/chat-realtime-publisher.port';

export class SocketIoRealtimePublisherAdapter
  implements IChatRealtimePublisher, IChatRealtimeNamespaceRegistry
{
  private namespace: IRealtimeNamespaceHandle | null = null;

  registerNamespace(namespace: IRealtimeNamespaceHandle): void {
    this.namespace = namespace;
  }

  emitMessageCreated(recipientId: string, payload: MessageCreatedWsPayload): void {
    if (!this.namespace) {
      return;
    }

    const conversationRoom = `conversation:${payload.conversationId}`;
    const recipientUserRoom = `user:${recipientId}`;

    this.namespace.to(conversationRoom).emit('chat.message_created', payload);
    this.namespace
      .to(recipientUserRoom)
      .except(conversationRoom)
      .emit('chat.message_created', payload);
  }

  emitAiMessageCreated(
    participantAId: string,
    participantBId: string,
    payload: MessageCreatedWsPayload,
  ): void {
    if (!this.namespace) {
      return;
    }

    const conversationRoom = `conversation:${payload.conversationId}`;
    this.namespace.to(conversationRoom).emit('chat.message_created', payload);
    this.namespace
      .to([`user:${participantAId}`, `user:${participantBId}`])
      .except(conversationRoom)
      .emit('chat.message_created', payload);
  }

  emitMessagesRead(payload: MessagesReadWsPayload): void {
    if (!this.namespace) {
      return;
    }

    const conversationRoom = `conversation:${payload.conversationId}`;
    const readerUserRoom = `user:${payload.readerId}`;

    this.namespace.to(conversationRoom).except(readerUserRoom).emit('chat.messages_read', payload);
  }

  emitTyping(senderSocketId: string | null, payload: TypingWsPayload): void {
    if (!this.namespace) {
      return;
    }

    const conversationRoom = `conversation:${payload.conversationId}`;
    if (senderSocketId) {
      this.namespace.to(conversationRoom).except(senderSocketId).emit('chat.typing', payload);
      return;
    }

    this.namespace.to(conversationRoom).emit('chat.typing', payload);
  }

  emitMatchCreated(userId: string, payload: MatchCreatedWsPayload): void {
    if (!this.namespace) {
      return;
    }

    this.namespace.to(`user:${userId}`).emit('matching.match_created', payload);
  }

  emitPartnerAnswered(partnerUserId: string, payload: PartnerAnsweredWsPayload): void {
    if (!this.namespace) {
      return;
    }

    this.namespace.to(`user:${partnerUserId}`).emit('journey.partner_answered', payload);
  }

  emitTierRevealed(
    journeyId: string,
    participantAId: string,
    participantBId: string,
    payload: TierRevealedWsPayload,
  ): void {
    if (!this.namespace) {
      return;
    }

    const rooms = Array.from(
      new Set([`journey:${journeyId}`, `user:${participantAId}`, `user:${participantBId}`]),
    );
    this.namespace.to(rooms).emit('journey.tier_revealed', payload);
  }

  emitSummaryReady(
    journeyId: string,
    participantAId: string,
    participantBId: string,
    payload: SummaryReadyWsPayload,
  ): void {
    if (!this.namespace) {
      return;
    }

    const rooms = Array.from(
      new Set([`journey:${journeyId}`, `user:${participantAId}`, `user:${participantBId}`]),
    );
    this.namespace.to(rooms).emit('journey.summary_ready', payload);
  }

  emitJourneyStatusChanged(
    journeyId: string,
    participantAId: string,
    participantBId: string,
    payload: JourneyStatusChangedWsPayload,
  ): void {
    if (!this.namespace) {
      return;
    }

    const rooms = Array.from(
      new Set([`journey:${journeyId}`, `user:${participantAId}`, `user:${participantBId}`]),
    );
    this.namespace.to(rooms).emit('journey.status_changed', payload);
  }

  evictFromConversationRoom(conversationId: string): void {
    if (!this.namespace) {
      return;
    }

    this.namespace.socketsLeave(`conversation:${conversationId}`);
  }

  evictFromJourneyRoom(journeyId: string): void {
    if (!this.namespace) {
      return;
    }

    this.namespace.socketsLeave(`journey:${journeyId}`);
  }

  revokeAndDisconnectUser(userId: string, payload: SessionRevokedWsPayload): void {
    if (!this.namespace) {
      return;
    }

    const userRoom = `user:${userId}`;
    this.namespace.to(userRoom).emit('system.session_revoked', payload);
    this.namespace.to(userRoom).disconnectSockets(true);
  }
}
