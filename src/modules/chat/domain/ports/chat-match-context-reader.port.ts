import { MatchRealtimeContext } from '../entities/chat-types';

export interface IChatMatchContextReader {
  findMatchRealtimeContext(matchId: string): Promise<MatchRealtimeContext | null>;
  findConversationIdByMatchId(matchId: string): Promise<string | null>;
}
