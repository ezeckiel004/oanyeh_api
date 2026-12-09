import { JourneyAccessContext } from '../entities/chat-types';

export interface IChatJourneyReader {
  findAccessContext(journeyId: string): Promise<JourneyAccessContext | null>;
}
