import {
  JourneyStatusType,
  MatchModeType,
  MessageMediaType,
  MessageSenderType,
} from '../entities/chat-types';

export interface MatchCreatedWsPayload {
  matchId: string;
  journeyId: string | null;
  conversationId: string | null;
  mode: MatchModeType;
  partner: {
    userId: string;
    displayName: string;
    avatarUrl: string | null;
  };
  matchedAt: string;
}

/**
 * R1: Strictly carries numerical progress only — never answer choices or text.
 */
export interface PartnerAnsweredWsPayload {
  journeyId: string;
  tierNumber: number;
  actorAnsweredCount: number;
  totalQuestions: number;
  actorCompletedTier: boolean;
  occurredAt: string;
}

/**
 * R1: Signals tier unlock without exposing any answer content.
 */
export interface TierRevealedWsPayload {
  journeyId: string;
  tierNumber: number;
  unlockedTierNumber: number | null;
  journeyCompleted: boolean;
  summaryStatus: 'PENDING';
  revealedAt: string;
}

/**
 * R1: Signals summary readiness without exposing summary text or answers.
 */
export interface SummaryReadyWsPayload {
  journeyId: string;
  tierNumber: number;
  summaryStatus: 'READY' | 'FAILED';
  readyAt: string;
}

export interface JourneyStatusChangedWsPayload {
  journeyId: string;
  status: JourneyStatusType;
  changedAt: string;
}

export interface MessageReplyPreviewWsPayload {
  messageId: string;
  senderId: string;
  senderType: MessageSenderType;
  body: string;
  createdAt: string;
}

export interface MessageCreatedWsPayload {
  messageId: string;
  conversationId: string;
  clientMessageId?: string;
  senderId: string;
  senderType?: MessageSenderType;
  replyToMessageId?: string | null;
  replyTo?: MessageReplyPreviewWsPayload | null;
  mediaType?: MessageMediaType;
  mediaUrl?: string | null;
  mediaMimeType?: string | null;
  mediaSizeBytes?: number | null;
  mediaDurationMs?: number | null;
  body: string;
  createdAt: string;
}

export interface MessagesReadWsPayload {
  conversationId: string;
  readerId: string;
  lastReadMessageId: string;
  readAt: string;
}

export interface TypingWsPayload {
  conversationId: string;
  userId: string;
  isTyping: boolean;
}

export interface SessionRevokedWsPayload {
  reason: 'ACCOUNT_DELETED' | 'ACCOUNT_SUSPENDED' | 'ACCOUNT_BANNED';
  revokedAt: string;
}

export interface IChatRealtimePublisher {
  emitMessageCreated(recipientId: string, payload: MessageCreatedWsPayload): void;

  emitAiMessageCreated?(
    participantAId: string,
    participantBId: string,
    payload: MessageCreatedWsPayload,
  ): void;

  emitMessagesRead(payload: MessagesReadWsPayload): void;

  emitTyping(senderSocketId: string | null, payload: TypingWsPayload): void;

  emitMatchCreated(userId: string, payload: MatchCreatedWsPayload): void;

  emitPartnerAnswered(partnerUserId: string, payload: PartnerAnsweredWsPayload): void;

  emitTierRevealed(
    journeyId: string,
    participantAId: string,
    participantBId: string,
    payload: TierRevealedWsPayload,
  ): void;

  emitSummaryReady(
    journeyId: string,
    participantAId: string,
    participantBId: string,
    payload: SummaryReadyWsPayload,
  ): void;

  emitJourneyStatusChanged(
    journeyId: string,
    participantAId: string,
    participantBId: string,
    payload: JourneyStatusChangedWsPayload,
  ): void;

  evictFromConversationRoom(conversationId: string): void;

  evictFromJourneyRoom(journeyId: string): void;

  revokeAndDisconnectUser(userId: string, payload: SessionRevokedWsPayload): void;
}
