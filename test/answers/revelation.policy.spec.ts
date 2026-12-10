import {
  AnswerJourneyQuestionRecord,
  AnswerJourneyRecord,
  AnswerTierProgressRecord,
  JourneyAnswerRecord,
  TierRevelationBundle,
} from '../../src/modules/answers/domain/entities/answer-types';
import {
  AnswerJourneyNotActiveError,
  AnswerJourneyParticipantForbiddenError,
  AnswerValidationError,
  InvalidAnswerTierNumberError,
  QuestionAlreadyAnsweredError,
  TierAlreadyCompletedError,
  TierLockedForAnswerError,
  TierNotRevealedError,
} from '../../src/modules/answers/domain/errors/answers.errors';
import { RevelationPolicy } from '../../src/modules/answers/domain/policies/revelation.policy';
import {
  AnswerText,
  AnswerTierNumber,
  MAX_ANSWER_OPTION_KEY_LENGTH,
  MAX_ANSWER_TEXT_LENGTH,
  normalizeUuid,
} from '../../src/modules/answers/domain/value-objects/answer-values.vo';

describe('RevelationPolicy & Answer Value Objects (R1 & R2)', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const THIRD_PARTY = '99999999-9999-4999-8999-999999999999';
  const JOURNEY_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const TIER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const FIXED_DATE = new Date('2026-11-28T12:00:00.000Z');

  function makeJourney(overrides: Partial<AnswerJourneyRecord> = {}): AnswerJourneyRecord {
    return {
      id: JOURNEY_ID,
      matchId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      participantAId: USER_A,
      participantBId: USER_B,
      faithMode: 'WITHOUT_FAITH',
      status: 'ACTIVE',
      currentTierNumber: 1,
      totalTiers: 5,
      ...overrides,
    };
  }

  function makeTier(overrides: Partial<AnswerTierProgressRecord> = {}): AnswerTierProgressRecord {
    return {
      id: TIER_ID,
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      status: 'IN_PROGRESS',
      questionsCount: 5,
      unlockedAt: FIXED_DATE,
      completedAt: null,
      ...overrides,
    };
  }

  function makeQuestions(count = 5): AnswerJourneyQuestionRecord[] {
    return Array.from({ length: count }, (_, idx) => {
      const orderIndex = idx + 1;
      const questionType =
        orderIndex === 1
          ? 'SINGLE_CHOICE'
          : orderIndex === count
            ? 'OPEN_TEXT'
            : 'CHOICE_WITH_NOTE';
      return {
        id: `q-00000000-0000-4000-8000-00000000000${orderIndex}`,
        tierProgressId: TIER_ID,
        questionId: `cat-q-${orderIndex}`,
        orderIndex,
        category: 'VALUES',
        questionType,
        variants: [
          {
            id: `var-with-${orderIndex}`,
            faithMode: 'WITH_FAITH',
            promptText: `[FOI] Question ${orderIndex}`,
            helperText: null,
            options:
              questionType === 'OPEN_TEXT'
                ? []
                : [
                    { optionKey: 'OPT_FOI', label: `Foi ${orderIndex}`, orderIndex: 1 },
                    { optionKey: 'OPT_1', label: `Option 1 Foi ${orderIndex}`, orderIndex: 2 },
                  ],
          },
          {
            id: `var-without-${orderIndex}`,
            faithMode: 'WITHOUT_FAITH',
            promptText: `[SANS_FOI] Question ${orderIndex}`,
            helperText: null,
            options:
              questionType === 'OPEN_TEXT'
                ? []
                : [
                    { optionKey: 'OPT_1', label: `Option 1 ${orderIndex}`, orderIndex: 1 },
                    { optionKey: 'OPT_2', label: `Option 2 ${orderIndex}`, orderIndex: 2 },
                  ],
          },
        ],
      };
    });
  }

  function makeAnswersForCount(
    questions: readonly AnswerJourneyQuestionRecord[],
    authorUserId: string,
    count: number,
  ): JourneyAnswerRecord[] {
    return questions.slice(0, count).map((q, idx) => ({
      id: `ans-${authorUserId.slice(0, 4)}-${idx + 1}`,
      journeyId: JOURNEY_ID,
      tierProgressId: TIER_ID,
      journeyQuestionId: q.id,
      authorUserId,
      selectedOptionKey: q.questionType === 'OPEN_TEXT' ? null : 'OPT_1',
      textResponse:
        q.questionType === 'SINGLE_CHOICE' ? null : `Texte ${authorUserId.slice(0, 4)} #${idx + 1}`,
      submittedAt: FIXED_DATE,
    }));
  }

  describe('normalizeUuid, AnswerTierNumber, AnswerText', () => {
    it('normalizes UUIDs by trimming and lowercasing', () => {
      expect(normalizeUuid('  11111111-1111-4111-8111-111111111111  ')).toBe(USER_A);
      expect(normalizeUuid('  AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA ')).toBe(JOURNEY_ID);
    });

    it('validates tierNumber between 1 and 30', () => {
      expect(AnswerTierNumber.create(1).value).toBe(1);
      expect(AnswerTierNumber.create(30).value).toBe(30);
      for (const bad of [0, 31, -1, 1.5, NaN]) {
        expect(() => RevelationPolicy.assertValidTierNumber(bad)).toThrow(
          InvalidAnswerTierNumberError,
        );
      }
    });

    it('validates optional AnswerText up to 600 chars', () => {
      expect(AnswerText.createOptional(undefined)).toBeNull();
      expect(AnswerText.createOptional(null)).toBeNull();
      expect(AnswerText.createOptional('   ')).toBeNull();
      expect(AnswerText.createOptional('  Bonjour  ')?.value).toBe('Bonjour');
      expect(AnswerText.createOptional('a'.repeat(MAX_ANSWER_TEXT_LENGTH))?.value.length).toBe(
        MAX_ANSWER_TEXT_LENGTH,
      );
      expect(() => AnswerText.createOptional('a'.repeat(MAX_ANSWER_TEXT_LENGTH + 1))).toThrow(
        AnswerValidationError,
      );
    });
  });

  describe('R1 RevelationPolicy.canRevealTier & projectTierRevelation (0/5, 5/5+0/5, 5/5+4/5, 5/5+5/5, third party)', () => {
    const questions = makeQuestions(5);

    it('0/5 + 0/5 -> cannot reveal and throws 403 TIER_NOT_REVEALED', () => {
      const tier = makeTier({ status: 'IN_PROGRESS' });
      const bundle: TierRevelationBundle = {
        journey: makeJourney(),
        tier,
        nextTierStatus: 'LOCKED',
        questions,
        answers: [],
        participantAState: null,
        participantBState: null,
      };

      expect(
        RevelationPolicy.areBothParticipantsCompleted(tier, questions, [], USER_A, USER_B),
      ).toBe(false);
      expect(RevelationPolicy.canRevealTier(tier, questions, [], USER_A, USER_B)).toBe(false);
      expect(() => RevelationPolicy.projectTierRevelation(bundle, USER_A)).toThrow(
        TierNotRevealedError,
      );
      expect(() => RevelationPolicy.projectTierRevelation(bundle, USER_B)).toThrow(
        TierNotRevealedError,
      );
    });

    it('5/5 + 0/5 -> cannot reveal for either A or B and throws 403 TIER_NOT_REVEALED', () => {
      const tier = makeTier({ status: 'IN_PROGRESS' });
      const answers = makeAnswersForCount(questions, USER_A, 5);
      const bundle: TierRevelationBundle = {
        journey: makeJourney(),
        tier,
        nextTierStatus: 'LOCKED',
        questions,
        answers,
        participantAState: null,
        participantBState: null,
      };

      expect(
        RevelationPolicy.areBothParticipantsCompleted(tier, questions, answers, USER_A, USER_B),
      ).toBe(false);
      expect(RevelationPolicy.canRevealTier(tier, questions, answers, USER_A, USER_B)).toBe(false);
      expect(() => RevelationPolicy.projectTierRevelation(bundle, USER_A)).toThrow(
        TierNotRevealedError,
      );
      expect(() => RevelationPolicy.projectTierRevelation(bundle, USER_B)).toThrow(
        TierNotRevealedError,
      );
    });

    it('5/5 + 4/5 -> cannot reveal for either A or B and throws 403 TIER_NOT_REVEALED', () => {
      const tier = makeTier({ status: 'IN_PROGRESS' });
      const answers = [
        ...makeAnswersForCount(questions, USER_A, 5),
        ...makeAnswersForCount(questions, USER_B, 4),
      ];
      const bundle: TierRevelationBundle = {
        journey: makeJourney(),
        tier,
        nextTierStatus: 'LOCKED',
        questions,
        answers,
        participantAState: null,
        participantBState: null,
      };

      expect(
        RevelationPolicy.areBothParticipantsCompleted(tier, questions, answers, USER_A, USER_B),
      ).toBe(false);
      expect(RevelationPolicy.canRevealTier(tier, questions, answers, USER_A, USER_B)).toBe(false);
      expect(() => RevelationPolicy.projectTierRevelation(bundle, USER_A)).toThrow(
        TierNotRevealedError,
      );
      expect(() => RevelationPolicy.projectTierRevelation(bundle, USER_B)).toThrow(
        TierNotRevealedError,
      );
    });

    it('5/5 + 5/5 while tier is still IN_PROGRESS -> canRevealTier stays false', () => {
      const tier = makeTier({ status: 'IN_PROGRESS' });
      const answers = [
        ...makeAnswersForCount(questions, USER_A, 5),
        ...makeAnswersForCount(questions, USER_B, 5),
      ];

      expect(
        RevelationPolicy.areBothParticipantsCompleted(tier, questions, answers, USER_A, USER_B),
      ).toBe(true);
      expect(RevelationPolicy.canRevealTier(tier, questions, answers, USER_A, USER_B)).toBe(false);
    });

    it('5/5 + 5/5 with tier COMPLETED -> reveals both answers cleanly for A and B (including mixed-case UUIDs)', () => {
      const tier = makeTier({ status: 'COMPLETED', completedAt: FIXED_DATE });
      const answers = [
        ...makeAnswersForCount(questions, USER_A, 5),
        ...makeAnswersForCount(questions, USER_B, 5),
      ];
      const bundle: TierRevelationBundle = {
        journey: makeJourney(),
        tier,
        nextTierStatus: 'IN_PROGRESS',
        questions,
        answers,
        participantAState: null,
        participantBState: null,
      };

      expect(RevelationPolicy.canRevealTier(tier, questions, answers, USER_A, USER_B)).toBe(true);

      const resA = RevelationPolicy.projectTierRevelation(bundle, `  ${USER_A.toUpperCase()}  `);
      expect(resA.journeyId).toBe(JOURNEY_ID);
      expect(resA.tierNumber).toBe(1);
      expect(resA.totalTiers).toBe(5);
      expect(resA.revealedAt).toEqual(FIXED_DATE);
      expect(resA.nextTierUnlocked).toBe(true);
      expect(resA.nextTierNumber).toBe(2);
      expect(resA.items).toHaveLength(5);
      expect(resA.items[0].myAnswer.selectedOptionLabel).toBe('Option 1 1');
      expect(resA.items[0].partnerAnswer.selectedOptionKey).toBe('OPT_1');
      expect(resA.items[4].myAnswer.textResponse).toContain('Texte 1111');
      expect(resA.items[4].partnerAnswer.textResponse).toContain('Texte 2222');

      const resB = RevelationPolicy.projectTierRevelation(bundle, USER_B);
      expect(resB.items[4].myAnswer.textResponse).toContain('Texte 2222');
      expect(resB.items[4].partnerAnswer.textResponse).toContain('Texte 1111');
    });

    it('third-party user -> throws 403 FORBIDDEN even when tier is COMPLETED', () => {
      const tier = makeTier({ status: 'COMPLETED', completedAt: FIXED_DATE });
      const answers = [
        ...makeAnswersForCount(questions, USER_A, 5),
        ...makeAnswersForCount(questions, USER_B, 5),
      ];
      const bundle: TierRevelationBundle = {
        journey: makeJourney(),
        tier,
        nextTierStatus: 'IN_PROGRESS',
        questions,
        answers,
        participantAState: null,
        participantBState: null,
      };

      expect(() => RevelationPolicy.assertParticipant(bundle.journey, THIRD_PARTY)).toThrow(
        AnswerJourneyParticipantForbiddenError,
      );
      expect(() => RevelationPolicy.projectTierRevelation(bundle, THIRD_PARTY)).toThrow(
        AnswerJourneyParticipantForbiddenError,
      );
    });

    it('handles tier 5 completion (no next tier unlocked) and fallback option labels across variants', () => {
      const tier5 = makeTier({
        tierNumber: 5,
        status: 'COMPLETED',
        completedAt: null,
      });
      const answers = [
        ...makeAnswersForCount(questions, USER_A, 5),
        ...makeAnswersForCount(questions, USER_B, 5),
      ];
      // Simulate A having picked OPT_FOI before faith consent changed
      answers[0].selectedOptionKey = 'OPT_FOI';

      const bundle: TierRevelationBundle = {
        journey: makeJourney({ faithMode: 'WITHOUT_FAITH', currentTierNumber: 5 }),
        tier: tier5,
        nextTierStatus: null,
        questions,
        answers,
        participantAState: null,
        participantBState: null,
      };

      const projected = RevelationPolicy.projectTierRevelation(bundle, USER_A);
      expect(projected.nextTierUnlocked).toBe(false);
      expect(projected.nextTierNumber).toBeNull();
      expect(projected.revealedAt).toEqual(new Date(0));
      expect(projected.items[0].myAnswer.selectedOptionLabel).toBe('Foi 1');
    });

    it('returns false in areBothParticipantsCompleted if tier has insufficient questions or foreign-tier answers', () => {
      const tier = makeTier({ status: 'COMPLETED', questionsCount: 5 });
      const foreignAnswers = makeAnswersForCount(questions, USER_A, 5).map((a) => ({
        ...a,
        tierProgressId: 'other-tier-id',
        journeyQuestionId: 'other-question-id',
      }));
      expect(RevelationPolicy.areBothParticipantsCompleted(tier, [], [], USER_A, USER_B)).toBe(
        false,
      );
      expect(
        RevelationPolicy.areBothParticipantsCompleted(
          tier,
          questions,
          foreignAnswers,
          USER_A,
          USER_B,
        ),
      ).toBe(false);

      // Missing partner answer in answers array even with COMPLETED status
      const brokenBundle: TierRevelationBundle = {
        journey: makeJourney(),
        tier,
        nextTierStatus: 'IN_PROGRESS',
        questions,
        answers: makeAnswersForCount(questions, USER_A, 5),
        participantAState: null,
        participantBState: null,
      };
      expect(() => RevelationPolicy.projectTierRevelation(brokenBundle, USER_A)).toThrow(
        TierNotRevealedError,
      );
    });
  });

  describe('R2 canSubmitAnswer & R3 faith mode & validateAnswerInput', () => {
    const questions = makeQuestions(5);

    it('enforces participant, journey status, tier status (LOCKED/COMPLETED) and duplicate check', () => {
      const journey = makeJourney();
      const tierInProgress = makeTier({ status: 'IN_PROGRESS' });
      const tierLocked = makeTier({ tierNumber: 2, status: 'LOCKED' });
      const tierCompleted = makeTier({ status: 'COMPLETED' });

      expect(() =>
        RevelationPolicy.canSubmitAnswer(journey, tierInProgress, THIRD_PARTY, questions[0].id, []),
      ).toThrow(AnswerJourneyParticipantForbiddenError);

      expect(() =>
        RevelationPolicy.canSubmitAnswer(
          makeJourney({ status: 'BLOCKED' }),
          tierInProgress,
          USER_A,
          questions[0].id,
          [],
        ),
      ).toThrow(AnswerJourneyNotActiveError);

      expect(() =>
        RevelationPolicy.canSubmitAnswer(journey, tierLocked, USER_A, questions[0].id, []),
      ).toThrow(TierLockedForAnswerError);

      expect(() =>
        RevelationPolicy.canSubmitAnswer(journey, tierCompleted, USER_A, questions[0].id, []),
      ).toThrow(TierAlreadyCompletedError);

      const existing = makeAnswersForCount(questions, USER_A, 1);
      expect(() =>
        RevelationPolicy.canSubmitAnswer(
          journey,
          tierInProgress,
          ` ${USER_A.toUpperCase()} `,
          questions[0].id.toUpperCase(),
          existing,
        ),
      ).toThrow(QuestionAlreadyAnsweredError);

      expect(() =>
        RevelationPolicy.canSubmitAnswer(
          journey,
          tierInProgress,
          USER_B,
          questions[0].id,
          existing,
        ),
      ).not.toThrow();
    });

    it('validates SINGLE_CHOICE, CHOICE_WITH_NOTE and OPEN_TEXT payloads', () => {
      const single = questions[0];
      const choiceWithNote = questions[1];
      const openText = questions[4];

      expect(
        RevelationPolicy.validateAnswerInput(single, 'WITHOUT_FAITH', {
          selectedOptionKey: ' OPT_1 ',
        }),
      ).toEqual({
        selectedOptionKey: 'OPT_1',
        selectedOptionLabel: 'Option 1 1',
        textResponse: null,
      });

      expect(() =>
        RevelationPolicy.validateAnswerInput(single, 'WITHOUT_FAITH', {
          selectedOptionKey: 'OPT_1',
          textResponse: 'Note interdite',
        }),
      ).toThrow(AnswerValidationError);

      expect(() =>
        RevelationPolicy.validateAnswerInput(single, 'WITHOUT_FAITH', {
          selectedOptionKey: 'UNKNOWN',
        }),
      ).toThrow(AnswerValidationError);

      expect(() =>
        RevelationPolicy.validateAnswerInput(single, 'WITHOUT_FAITH', {
          selectedOptionKey: 'A'.repeat(MAX_ANSWER_OPTION_KEY_LENGTH + 1),
        }),
      ).toThrow(AnswerValidationError);

      expect(() =>
        RevelationPolicy.validateAnswerInput(choiceWithNote, 'WITHOUT_FAITH', {
          textResponse: 'Seulement texte',
        }),
      ).toThrow(AnswerValidationError);

      expect(
        RevelationPolicy.validateAnswerInput(choiceWithNote, 'WITHOUT_FAITH', {
          selectedOptionKey: 'OPT_2',
          textResponse: '  Ma nuance personnelle  ',
        }),
      ).toEqual({
        selectedOptionKey: 'OPT_2',
        selectedOptionLabel: 'Option 2 2',
        textResponse: 'Ma nuance personnelle',
      });

      expect(
        RevelationPolicy.validateAnswerInput(openText, 'WITHOUT_FAITH', {
          textResponse: '  Ma réponse ouverte  ',
        }),
      ).toEqual({
        selectedOptionKey: null,
        selectedOptionLabel: null,
        textResponse: 'Ma réponse ouverte',
      });

      expect(() =>
        RevelationPolicy.validateAnswerInput(openText, 'WITHOUT_FAITH', {
          selectedOptionKey: 'OPT_1',
          textResponse: 'Texte',
        }),
      ).toThrow(AnswerValidationError);

      expect(() =>
        RevelationPolicy.validateAnswerInput(openText, 'WITHOUT_FAITH', {
          textResponse: '   ',
        }),
      ).toThrow(AnswerValidationError);

      expect(() =>
        RevelationPolicy.validateAnswerInput(
          { questionType: 'OPEN_TEXT', variants: [] },
          'WITHOUT_FAITH',
          { textResponse: 'ok' },
        ),
      ).toThrow(AnswerValidationError);
    });

    it('resolves effective faith mode and variant selection (R3)', () => {
      const aFaith = {
        userId: USER_A,
        faithPreference: 'WITH_FAITH' as const,
        hasActiveFaithConsent: true,
      };
      const bFaith = {
        userId: USER_B,
        faithPreference: 'WITH_FAITH' as const,
        hasActiveFaithConsent: true,
      };
      const bRevoked = {
        userId: USER_B,
        faithPreference: 'WITH_FAITH' as const,
        hasActiveFaithConsent: false,
      };

      expect(
        RevelationPolicy.resolveEffectiveFaithMode('WITHOUT_FAITH', 'IN_PROGRESS', aFaith, bFaith),
      ).toBe('WITHOUT_FAITH');
      expect(
        RevelationPolicy.resolveEffectiveFaithMode('WITH_FAITH', 'COMPLETED', aFaith, bRevoked),
      ).toBe('WITH_FAITH');
      expect(
        RevelationPolicy.resolveEffectiveFaithMode('WITH_FAITH', 'IN_PROGRESS', aFaith, bFaith),
      ).toBe('WITH_FAITH');
      expect(
        RevelationPolicy.resolveEffectiveFaithMode('WITH_FAITH', 'IN_PROGRESS', aFaith, bRevoked),
      ).toBe('WITHOUT_FAITH');

      expect(RevelationPolicy.resolvePartnerId(makeJourney(), USER_A)).toBe(USER_B);
      expect(RevelationPolicy.resolvePartnerId(makeJourney(), USER_B)).toBe(USER_A);

      const q = questions[0];
      expect(RevelationPolicy.selectVariant(q.variants, 'WITH_FAITH').faithMode).toBe('WITH_FAITH');
      expect(RevelationPolicy.selectVariant([q.variants[1]], 'WITH_FAITH').faithMode).toBe(
        'WITHOUT_FAITH',
      );
      expect(RevelationPolicy.selectVariant([q.variants[0]], 'WITHOUT_FAITH').faithMode).toBe(
        'WITH_FAITH',
      );
    });
  });
});
