export type AccountStatusType =
  'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED';

export type MatchModeType = 'DATING' | 'FRIENDSHIP';

export type MatchStatusType = 'ACTIVE' | 'UNMATCHED' | 'BLOCKED';

export type JourneyStatusType = 'ACTIVE' | 'COMPLETED' | 'UNMATCHED' | 'BLOCKED';

export type FaithPreferenceType = 'WITH_FAITH' | 'WITHOUT_FAITH';

export type RelationshipModeType = 'DATING' | 'FRIENDSHIP' | 'BOTH';

export type MessageSenderType = 'USER' | 'AI_COMPANION';

export type MessageMediaType = 'TEXT' | 'IMAGE' | 'AUDIO' | 'VIDEO';

export const AI_COMPANION_SENDER_ID = '00000000-0000-0000-0000-000000000000';

export type AiChatPromptKind =
  | 'ICEBREAKER'
  | 'FUN_QUESTION'
  | 'JOURNEY_REFLECT'
  | 'CUSTOM'
  | 'WELCOME'
  | 'TIER_SUMMARY'
  | 'GENTLE_NUDGE';

export interface CoordinatesSnapshot {
  latitude: number | null;
  longitude: number | null;
}

export interface ChatPartnerProfileSnapshot {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  avatarUrl: string | null;
  birthDate: Date;
  relationshipMode: RelationshipModeType;
  faithPreference: FaithPreferenceType;
  intentions: string[];
  values: string[];
  accountStatus: AccountStatusType;
}

export interface ConversationRecord {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  isReadOnly: boolean;
  aiCompanionEnabled?: boolean;
  lastAiMessageAt?: Date | null;
  lastMessageAt: Date | null;
  createdAt: Date;
}

export interface MessageReplyPreviewRecord {
  id: string;
  senderId: string | null;
  senderType: MessageSenderType;
  body: string;
  createdAt: Date;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  senderId: string | null;
  senderType?: MessageSenderType;
  replyToMessageId?: string | null;
  replyTo?: MessageReplyPreviewRecord | null;
  mediaType?: MessageMediaType;
  mediaKey?: string | null;
  mediaUrl?: string | null;
  mediaMimeType?: string | null;
  mediaSizeBytes?: number | null;
  mediaDurationMs?: number | null;
  body: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface ConversationListRow {
  conversation: ConversationRecord;
  partnerProfile: ChatPartnerProfileSnapshot;
  lastMessage: MessageRecord | null;
  unreadCount: number;
}

export interface ConversationAccessContext {
  conversation: ConversationRecord;
  matchStatus: MatchStatusType;
  isBlockedEitherWay: boolean;
  partnerAccountStatus: AccountStatusType;
}

export interface JourneyAccessContext {
  journeyId: string;
  participantAId: string;
  participantBId: string;
  status: JourneyStatusType;
  isBlockedEitherWay: boolean;
}

export interface MatchPartnerBrief {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface MatchRealtimeContext {
  matchId: string;
  conversationId: string | null;
  journeyId: string | null;
  userLowId: string;
  userHighId: string;
  effectiveMode: MatchModeType;
  matchedAt: Date;
  partnerLow: MatchPartnerBrief | null;
  partnerHigh: MatchPartnerBrief | null;
}
