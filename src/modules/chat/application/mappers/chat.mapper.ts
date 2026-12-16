import {
  AI_COMPANION_SENDER_ID,
  ChatPartnerProfileSnapshot,
  ConversationListRow,
  CoordinatesSnapshot,
  MessageRecord,
} from '../../domain/entities/chat-types';
import { PartnerSummaryPolicy } from '../../domain/policies/partner-summary.policy';
import {
  ConversationListItemOutput,
  MessageReplyPreviewOutput,
  MessageViewOutput,
  PartnerProfileSummaryOutput,
} from '../dtos/chat.dtos';

const MAX_REPLY_PREVIEW_LENGTH = 240;

function truncateReplyPreview(body: string, maxLength = MAX_REPLY_PREVIEW_LENGTH): string {
  const normalized = body.trim().replace(/\s+/g, ' ');
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength - 1)}…`;
}

export class ChatMapper {
  static toReplyPreview(message: MessageRecord['replyTo']): MessageReplyPreviewOutput | null {
    if (!message) {
      return null;
    }
    const senderType = message.senderType ?? (message.senderId ? 'USER' : 'AI_COMPANION');
    return {
      messageId: message.id,
      senderId: message.senderId ?? AI_COMPANION_SENDER_ID,
      senderType,
      body: truncateReplyPreview(message.body),
      createdAt: message.createdAt.toISOString(),
    };
  }

  static toMessageView(
    message: MessageRecord,
    resolvedMediaUrl?: string | null,
  ): MessageViewOutput {
    const senderType = message.senderType ?? (message.senderId ? 'USER' : 'AI_COMPANION');
    return {
      messageId: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId ?? AI_COMPANION_SENDER_ID,
      senderType,
      replyToMessageId: message.replyToMessageId ?? null,
      replyTo: ChatMapper.toReplyPreview(message.replyTo),
      mediaType: message.mediaType ?? 'TEXT',
      mediaUrl: resolvedMediaUrl !== undefined ? resolvedMediaUrl : (message.mediaUrl ?? null),
      mediaMimeType: message.mediaMimeType ?? null,
      mediaSizeBytes: message.mediaSizeBytes ?? null,
      mediaDurationMs: message.mediaDurationMs ?? null,
      body: message.body,
      readAt: message.readAt ? message.readAt.toISOString() : null,
      createdAt: message.createdAt.toISOString(),
    };
  }

  static toPartnerSummary(
    callerCoordinates: CoordinatesSnapshot | null,
    partner: ChatPartnerProfileSnapshot,
    nowUtc: Date,
  ): PartnerProfileSummaryOutput {
    const distanceKm = PartnerSummaryPolicy.computeRoundedDistanceKm(callerCoordinates, {
      latitude: partner.latitude,
      longitude: partner.longitude,
    });

    return {
      userId: partner.userId,
      displayName: partner.displayName,
      age: PartnerSummaryPolicy.calculateAgeInYearsUtc(partner.birthDate, nowUtc),
      city: partner.city,
      countryCode: partner.countryCode,
      distanceKm,
      bio: partner.bio,
      avatarUrl: partner.avatarUrl,
      relationshipMode: partner.relationshipMode,
      faithPreference: partner.faithPreference,
      intentions: [...partner.intentions],
      values: [...partner.values],
    };
  }

  static toConversationListItem(
    row: ConversationListRow,
    callerCoordinates: CoordinatesSnapshot | null,
    nowUtc: Date,
    resolvedLastMessageMediaUrl?: string | null,
  ): ConversationListItemOutput {
    return {
      conversationId: row.conversation.id,
      matchId: row.conversation.matchId,
      isReadOnly: row.conversation.isReadOnly,
      aiCompanionEnabled: row.conversation.aiCompanionEnabled ?? true,
      unreadCount: row.unreadCount,
      lastMessage: row.lastMessage
        ? ChatMapper.toMessageView(row.lastMessage, resolvedLastMessageMediaUrl)
        : null,
      lastMessageAt: row.conversation.lastMessageAt
        ? row.conversation.lastMessageAt.toISOString()
        : null,
      partner: ChatMapper.toPartnerSummary(callerCoordinates, row.partnerProfile, nowUtc),
    };
  }
}
