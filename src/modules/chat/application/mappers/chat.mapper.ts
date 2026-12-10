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
  MessageViewOutput,
  PartnerProfileSummaryOutput,
} from '../dtos/chat.dtos';

export class ChatMapper {
  static toMessageView(message: MessageRecord): MessageViewOutput {
    const senderType = message.senderType ?? (message.senderId ? 'USER' : 'AI_COMPANION');
    return {
      messageId: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId ?? AI_COMPANION_SENDER_ID,
      senderType,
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
  ): ConversationListItemOutput {
    return {
      conversationId: row.conversation.id,
      matchId: row.conversation.matchId,
      isReadOnly: row.conversation.isReadOnly,
      aiCompanionEnabled: row.conversation.aiCompanionEnabled ?? true,
      unreadCount: row.unreadCount,
      lastMessage: row.lastMessage ? ChatMapper.toMessageView(row.lastMessage) : null,
      lastMessageAt: row.conversation.lastMessageAt
        ? row.conversation.lastMessageAt.toISOString()
        : null,
      partner: ChatMapper.toPartnerSummary(callerCoordinates, row.partnerProfile, nowUtc),
    };
  }
}
