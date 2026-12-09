import {
  ConversationAccessContext,
  ConversationRecord,
  JourneyAccessContext,
} from '../entities/chat-types';
import {
  ConversationAccessForbiddenError,
  ConversationBlockedError,
  ConversationNotFoundError,
  ConversationReadOnlyError,
  JourneyAccessForbiddenError,
  JourneyClosedError,
  JourneyNotFoundError,
} from '../errors/chat.errors';
import { normalizeUuid } from '../value-objects/uuid.vo';

export class ConversationAccessPolicy {
  static assertCanRead(
    context: ConversationAccessContext | null,
    rawUserId: string,
  ): ConversationAccessContext {
    if (!context) {
      throw new ConversationNotFoundError();
    }

    const userId = normalizeUuid(rawUserId);
    const { conversation } = context;

    if (conversation.participantAId !== userId && conversation.participantBId !== userId) {
      throw new ConversationAccessForbiddenError();
    }

    if (context.isBlockedEitherWay || context.matchStatus === 'BLOCKED') {
      throw new ConversationBlockedError();
    }

    return context;
  }

  static assertCanSend(
    context: ConversationAccessContext | null,
    rawUserId: string,
  ): ConversationAccessContext {
    const readable = ConversationAccessPolicy.assertCanRead(context, rawUserId);

    if (
      readable.conversation.isReadOnly ||
      readable.matchStatus !== 'ACTIVE' ||
      readable.partnerAccountStatus !== 'ACTIVE'
    ) {
      throw new ConversationReadOnlyError();
    }

    return readable;
  }

  static assertCanJoinRealtime(
    context: ConversationAccessContext | null,
    rawUserId: string,
  ): ConversationAccessContext {
    return ConversationAccessPolicy.assertCanSend(context, rawUserId);
  }

  static assertCanSubscribeJourney(
    context: JourneyAccessContext | null,
    rawUserId: string,
  ): JourneyAccessContext {
    if (!context) {
      throw new JourneyNotFoundError();
    }

    const userId = normalizeUuid(rawUserId);
    if (context.participantAId !== userId && context.participantBId !== userId) {
      throw new JourneyAccessForbiddenError();
    }

    if (context.isBlockedEitherWay || context.status === 'BLOCKED') {
      throw new ConversationBlockedError();
    }

    if (context.status === 'UNMATCHED') {
      throw new JourneyClosedError();
    }

    return context;
  }

  static getRecipientId(conversation: ConversationRecord, rawSenderId: string): string {
    const senderId = normalizeUuid(rawSenderId);
    if (conversation.participantAId === senderId) {
      return conversation.participantBId;
    }
    if (conversation.participantBId === senderId) {
      return conversation.participantAId;
    }
    throw new ConversationAccessForbiddenError();
  }
}
