import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { JourneyAccessContext } from '../../domain/entities/chat-types';
import { IChatJourneyReader } from '../../domain/ports/chat-journey-reader.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';

export class PrismaChatJourneyReader implements IChatJourneyReader {
  constructor(private readonly prisma: PrismaService) {}

  async findAccessContext(rawJourneyId: string): Promise<JourneyAccessContext | null> {
    const journeyId = normalizeUuid(rawJourneyId);
    const journey = await this.prisma.duoJourney.findUnique({
      where: { id: journeyId },
      select: {
        id: true,
        participantAId: true,
        participantBId: true,
        status: true,
      },
    });

    if (!journey) {
      return null;
    }

    const block = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerUserId: journey.participantAId, blockedUserId: journey.participantBId },
          { blockerUserId: journey.participantBId, blockedUserId: journey.participantAId },
        ],
      },
      select: { id: true },
    });

    return {
      journeyId: journey.id,
      participantAId: journey.participantAId,
      participantBId: journey.participantBId,
      status: journey.status,
      isBlockedEitherWay: Boolean(block),
    };
  }
}
