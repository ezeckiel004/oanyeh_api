import { MatchModeType } from '../entities/chat-types';

export interface ChatAiCompletedTierSummaryItem {
  tierNumber: number;
  headline: string | null;
  summaryText: string | null;
  sharedPoints: string[];
  topicsToExplore: string[];
  convergencePercentage: number | null;
}

export interface ChatAiTierHighlight {
  tierNumber: number;
  promptText: string;
  answerA: string;
  answerB: string;
  aligned: boolean;
}

export interface ChatAiMessageSample {
  senderRole: 'PARTICIPANT_A' | 'PARTICIPANT_B' | 'AI_COMPANION';
  body: string;
  createdAt: Date;
}

export interface ChatAiContextData {
  conversationId: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  participantADisplayName?: string | null;
  participantBDisplayName?: string | null;
  mode: MatchModeType;
  isReadOnly: boolean;
  isBlockedOrClosed: boolean;
  aiCompanionEnabled: boolean;
  lastAiMessageAt: Date | null;
  humanMessagesSinceLastAi: number;
  totalMessagesCount: number;
  bothConsentedToAi: boolean;
  completedTiersCount: number;
  totalTiers: number;
  completedSummaries: ChatAiCompletedTierSummaryItem[];
  latestCompletedTierHighlights?: ChatAiTierHighlight[];
  allCompletedTierHistory?: ChatAiTierHighlight[];
  recentMessages: ChatAiMessageSample[];
}

export interface IChatAiContextReader {
  findAiContext(conversationId: string): Promise<ChatAiContextData | null>;
  findConversationIdByJourneyId(journeyId: string): Promise<string | null>;
  updateAiCompanionEnabled(conversationId: string, enabled: boolean): Promise<void>;
  markAiMessagePosted(conversationId: string, at: Date): Promise<void>;
}
