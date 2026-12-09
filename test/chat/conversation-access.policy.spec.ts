import {
  ConversationAccessContext,
  JourneyAccessContext,
} from '../../src/modules/chat/domain/entities/chat-types';
import {
  ConversationAccessForbiddenError,
  ConversationBlockedError,
  ConversationNotFoundError,
  ConversationReadOnlyError,
  JourneyAccessForbiddenError,
  JourneyClosedError,
  JourneyNotFoundError,
} from '../../src/modules/chat/domain/errors/chat.errors';
import { ConversationAccessPolicy } from '../../src/modules/chat/domain/policies/conversation-access.policy';

describe('ConversationAccessPolicy (unit)', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const STRANGER = '99999999-9999-4999-8999-999999999999';
  const CONV_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const MATCH_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const JOURNEY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

  function buildContext(
    overrides: Partial<ConversationAccessContext> = {},
    convOverrides: Partial<ConversationAccessContext['conversation']> = {},
  ): ConversationAccessContext {
    return {
      conversation: {
        id: CONV_ID,
        matchId: MATCH_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        isReadOnly: false,
        lastMessageAt: null,
        createdAt: new Date('2026-11-28T10:00:00.000Z'),
        ...convOverrides,
      },
      matchStatus: 'ACTIVE',
      isBlockedEitherWay: false,
      partnerAccountStatus: 'ACTIVE',
      ...overrides,
    };
  }

  describe('assertCanRead', () => {
    it('throws ConversationNotFoundError when context is null', () => {
      expect(() => ConversationAccessPolicy.assertCanRead(null, USER_A)).toThrow(
        ConversationNotFoundError,
      );
    });

    it('throws ConversationAccessForbiddenError for non-participants', () => {
      expect(() => ConversationAccessPolicy.assertCanRead(buildContext(), STRANGER)).toThrow(
        ConversationAccessForbiddenError,
      );
    });

    it('throws ConversationBlockedError when isBlockedEitherWay is true or match is BLOCKED', () => {
      expect(() =>
        ConversationAccessPolicy.assertCanRead(buildContext({ isBlockedEitherWay: true }), USER_A),
      ).toThrow(ConversationBlockedError);

      expect(() =>
        ConversationAccessPolicy.assertCanRead(buildContext({ matchStatus: 'BLOCKED' }), USER_B),
      ).toThrow(ConversationBlockedError);
    });

    it('allows reading an UNMATCHED read-only conversation when not blocked and normalizes UUIDs', () => {
      const ctx = buildContext({ matchStatus: 'UNMATCHED' }, { isReadOnly: true });
      expect(ConversationAccessPolicy.assertCanRead(ctx, ` ${USER_A.toUpperCase()} `)).toBe(ctx);
    });
  });

  describe('assertCanSend & assertCanJoinRealtime', () => {
    it('allows active participants on active non-readonly conversations', () => {
      const ctx = buildContext();
      expect(ConversationAccessPolicy.assertCanSend(ctx, USER_A)).toBe(ctx);
      expect(ConversationAccessPolicy.assertCanJoinRealtime(ctx, USER_B)).toBe(ctx);
    });

    it('rejects read-only conversations, unmatched matches, or inactive partner accounts', () => {
      expect(() =>
        ConversationAccessPolicy.assertCanSend(buildContext({}, { isReadOnly: true }), USER_A),
      ).toThrow(ConversationReadOnlyError);

      expect(() =>
        ConversationAccessPolicy.assertCanSend(buildContext({ matchStatus: 'UNMATCHED' }), USER_A),
      ).toThrow(ConversationReadOnlyError);

      expect(() =>
        ConversationAccessPolicy.assertCanJoinRealtime(
          buildContext({ partnerAccountStatus: 'SUSPENDED' }),
          USER_A,
        ),
      ).toThrow(ConversationReadOnlyError);
    });
  });

  describe('assertCanSubscribeJourney', () => {
    function buildJourneyContext(
      overrides: Partial<JourneyAccessContext> = {},
    ): JourneyAccessContext {
      return {
        journeyId: JOURNEY_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        status: 'ACTIVE',
        isBlockedEitherWay: false,
        ...overrides,
      };
    }

    it('throws JourneyNotFoundError when journey does not exist', () => {
      expect(() => ConversationAccessPolicy.assertCanSubscribeJourney(null, USER_A)).toThrow(
        JourneyNotFoundError,
      );
    });

    it('throws JourneyAccessForbiddenError for third-party users', () => {
      expect(() =>
        ConversationAccessPolicy.assertCanSubscribeJourney(buildJourneyContext(), STRANGER),
      ).toThrow(JourneyAccessForbiddenError);
    });

    it('throws ConversationBlockedError when blocked', () => {
      expect(() =>
        ConversationAccessPolicy.assertCanSubscribeJourney(
          buildJourneyContext({ isBlockedEitherWay: true }),
          USER_A,
        ),
      ).toThrow(ConversationBlockedError);

      expect(() =>
        ConversationAccessPolicy.assertCanSubscribeJourney(
          buildJourneyContext({ status: 'BLOCKED' }),
          USER_B,
        ),
      ).toThrow(ConversationBlockedError);
    });

    it('throws JourneyClosedError when UNMATCHED', () => {
      expect(() =>
        ConversationAccessPolicy.assertCanSubscribeJourney(
          buildJourneyContext({ status: 'UNMATCHED' }),
          USER_A,
        ),
      ).toThrow(JourneyClosedError);
    });

    it('allows ACTIVE and COMPLETED journeys for participants', () => {
      const active = buildJourneyContext({ status: 'ACTIVE' });
      const completed = buildJourneyContext({ status: 'COMPLETED' });
      expect(ConversationAccessPolicy.assertCanSubscribeJourney(active, USER_A)).toBe(active);
      expect(ConversationAccessPolicy.assertCanSubscribeJourney(completed, USER_B)).toBe(completed);
    });
  });

  describe('getRecipientId', () => {
    it('resolves the opposite participant and rejects non-participants', () => {
      const { conversation } = buildContext();
      expect(ConversationAccessPolicy.getRecipientId(conversation, USER_A.toUpperCase())).toBe(
        USER_B,
      );
      expect(ConversationAccessPolicy.getRecipientId(conversation, USER_B)).toBe(USER_A);
      expect(() => ConversationAccessPolicy.getRecipientId(conversation, STRANGER)).toThrow(
        ConversationAccessForbiddenError,
      );
    });
  });
});
