import { PublishedQuestionRecord } from '../../src/modules/journey/domain/entities/journey-types';
import {
  InsufficientPublishedQuestionsError,
  InvalidTierNumberError,
  JourneyParticipantForbiddenError,
  TierLockedError,
} from '../../src/modules/journey/domain/errors/journey.errors';
import { TierAccessPolicy } from '../../src/modules/journey/domain/policies/tier-access.policy';
import { normalizeUuid } from '../../src/modules/journey/domain/value-objects/tier-number.vo';

function makeDualVariantQuestion(tierNumber: number, index: number): PublishedQuestionRecord {
  return {
    id: `q-${tierNumber}-${index}`,
    code: `T${tierNumber}_Q${index}`,
    tierNumber,
    category: 'VALUES',
    questionType: 'SINGLE_CHOICE',
    variants: [
      {
        id: `v-faith-${tierNumber}-${index}`,
        faithMode: 'WITH_FAITH',
        promptText: `Faith prompt ${tierNumber}-${index}`,
        helperText: null,
        options: [{ optionKey: 'OPT_1', label: 'Opt 1', orderIndex: 1 }],
      },
      {
        id: `v-nofaith-${tierNumber}-${index}`,
        faithMode: 'WITHOUT_FAITH',
        promptText: `Secular prompt ${tierNumber}-${index}`,
        helperText: null,
        options: [{ optionKey: 'OPT_1', label: 'Opt 1', orderIndex: 1 }],
      },
    ],
  };
}

describe('TierAccessPolicy (R2) & TierNumber VO', () => {
  const PARTICIPANT_A = '11111111-1111-4111-8111-111111111111';
  const PARTICIPANT_B = '22222222-2222-4222-8222-222222222222';
  const STRANGER = '99999999-9999-4999-8999-999999999999';

  it('normalizes UUIDs by trimming and lowercasing', () => {
    expect(normalizeUuid(`  ${PARTICIPANT_A.toUpperCase()}  `)).toBe(PARTICIPANT_A);
  });

  describe('assertValidTierNumber', () => {
    it('accepts integers 1 through 30', () => {
      for (const n of [1, 2, 5, 15, 30]) {
        expect(TierAccessPolicy.assertValidTierNumber(n).value).toBe(n);
      }
    });

    it('rejects out-of-range or non-integer tier numbers', () => {
      for (const bad of [0, -1, 31, 1.5, Number.NaN]) {
        expect(() => TierAccessPolicy.assertValidTierNumber(bad)).toThrow(InvalidTierNumberError);
      }
    });
  });

  describe('assertParticipant', () => {
    it('allows participant A and participant B regardless of UUID casing/whitespace', () => {
      expect(() =>
        TierAccessPolicy.assertParticipant(
          { participantAId: PARTICIPANT_A, participantBId: PARTICIPANT_B },
          ` ${PARTICIPANT_A.toUpperCase()} `,
        ),
      ).not.toThrow();

      expect(() =>
        TierAccessPolicy.assertParticipant(
          { participantAId: PARTICIPANT_A, participantBId: PARTICIPANT_B },
          PARTICIPANT_B,
        ),
      ).not.toThrow();
    });

    it('throws JourneyParticipantForbiddenError (403 FORBIDDEN) for non-participant', () => {
      try {
        TierAccessPolicy.assertParticipant(
          { participantAId: PARTICIPANT_A, participantBId: PARTICIPANT_B },
          STRANGER,
        );
        fail('Expected JourneyParticipantForbiddenError');
      } catch (err) {
        expect(err).toBeInstanceOf(JourneyParticipantForbiddenError);
        expect((err as JourneyParticipantForbiddenError).statusCode).toBe(403);
        expect((err as JourneyParticipantForbiddenError).errorCode).toBe('FORBIDDEN');
      }
    });
  });

  describe('assertTierAccessible', () => {
    it('allows IN_PROGRESS and COMPLETED tiers', () => {
      expect(() =>
        TierAccessPolicy.assertTierAccessible({
          tierNumber: 1,
          status: 'IN_PROGRESS',
          unlockedAt: new Date('2026-11-28T10:00:00.000Z'),
        }),
      ).not.toThrow();
      expect(() =>
        TierAccessPolicy.assertTierAccessible({
          tierNumber: 1,
          status: 'COMPLETED',
          unlockedAt: new Date('2026-11-28T10:00:00.000Z'),
        }),
      ).not.toThrow();
    });

    it('throws TierLockedError (403 TIER_LOCKED) when status is LOCKED', () => {
      try {
        TierAccessPolicy.assertTierAccessible({
          tierNumber: 2,
          status: 'LOCKED',
          unlockedAt: null,
        });
        fail('Expected TierLockedError');
      } catch (err) {
        expect(err).toBeInstanceOf(TierLockedError);
        expect((err as TierLockedError).statusCode).toBe(403);
        expect((err as TierLockedError).errorCode).toBe('TIER_LOCKED');
      }
    });
  });

  describe('buildInitialTiersPlan', () => {
    it('initializes tier 1 as IN_PROGRESS with unlockedAt and tiers 2..30 as LOCKED', () => {
      const now = new Date('2026-11-28T10:00:00.000Z');
      const plan = TierAccessPolicy.buildInitialTiersPlan(now);

      expect(plan).toHaveLength(30);
      expect(plan[0]).toEqual({ tierNumber: 1, status: 'IN_PROGRESS', unlockedAt: now });
      for (let i = 1; i < 30; i += 1) {
        expect(plan[i]).toEqual({ tierNumber: i + 1, status: 'LOCKED', unlockedAt: null });
      }
    });
  });

  describe('assertSufficientPublishedQuestions', () => {
    it('passes when tier 1 has >= 10 dual-variant published questions', () => {
      const map = new Map<number, PublishedQuestionRecord[]>();
      map.set(
        1,
        Array.from({ length: 10 }, (_, idx) => makeDualVariantQuestion(1, idx + 1)),
      );

      expect(() => TierAccessPolicy.assertSufficientPublishedQuestions(map, 10, [1])).not.toThrow();
    });

    it('throws InsufficientPublishedQuestionsError when required tier has fewer than 10 valid questions', () => {
      const map = new Map<number, PublishedQuestionRecord[]>();
      const tier1 = Array.from({ length: 10 }, (_, idx) => makeDualVariantQuestion(1, idx + 1));
      // Remove WITHOUT_FAITH variant from one question in tier 1
      tier1[4] = {
        ...tier1[4],
        variants: tier1[4].variants.filter((v) => v.faithMode === 'WITH_FAITH'),
      };
      map.set(1, tier1);

      expect(() => TierAccessPolicy.assertSufficientPublishedQuestions(map, 10, [1])).toThrow(
        InsufficientPublishedQuestionsError,
      );
    });

    it('throws InsufficientPublishedQuestionsError when a tier is missing from map', () => {
      const map = new Map<number, PublishedQuestionRecord[]>();
      expect(() => TierAccessPolicy.assertSufficientPublishedQuestions(map, 10, [1])).toThrow(
        InsufficientPublishedQuestionsError,
      );
    });
  });
});
