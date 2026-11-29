import { ConversationAccessPolicy } from '../../domain/policies/conversation-access.policy';
import { IChatJourneyReader } from '../../domain/ports/chat-journey-reader.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { AuthorizeJourneySubscribeInput } from '../dtos/chat.dtos';

export class AuthorizeJourneySubscribeUseCase {
  constructor(private readonly journeyReader: IChatJourneyReader) {}

  async execute(input: AuthorizeJourneySubscribeInput): Promise<void> {
    const userId = normalizeUuid(input.userId);
    const journeyId = normalizeUuid(input.journeyId);

    const context = await this.journeyReader.findAccessContext(journeyId);
    ConversationAccessPolicy.assertCanSubscribeJourney(context, userId);
  }
}
