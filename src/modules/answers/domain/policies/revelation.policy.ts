import {
  AnswerJourneyQuestionRecord,
  AnswerJourneyRecord,
  AnswerParticipantFaithState,
  AnswerQuestionVariantRecord,
  AnswerTierProgressRecord,
  FaithPreference,
  JourneyAnswerRecord,
  QuestionCategory,
  TierRevelationBundle,
  TierStatus,
} from '../entities/answer-types';
import {
  AnswerJourneyNotActiveError,
  AnswerJourneyParticipantForbiddenError,
  AnswerValidationError,
  DailyTierLimitReachedError,
  QuestionAlreadyAnsweredError,
  TierAlreadyCompletedError,
  TierLockedForAnswerError,
  TierNotRevealedError,
} from '../errors/answers.errors';
import {
  AnswerText,
  AnswerTierNumber,
  MAX_ANSWER_OPTION_KEY_LENGTH,
  MIN_QUESTIONS_PER_TIER,
  normalizeUuid,
} from '../value-objects/answer-values.vo';

export interface ValidatedAnswerSubmission {
  selectedOptionKey: string | null;
  selectedOptionLabel: string | null;
  textResponse: string | null;
}

export interface ProjectedAnswerItem {
  answerId: string;
  selectedOptionKey: string | null;
  selectedOptionLabel: string | null;
  textResponse: string | null;
  submittedAt: Date;
}

export interface ProjectedRevealedQuestionPair {
  journeyQuestionId: string;
  orderIndex: number;
  category: QuestionCategory;
  promptText: string;
  myAnswer: ProjectedAnswerItem;
  partnerAnswer: ProjectedAnswerItem;
}

export interface ProjectedTierRevelation {
  journeyId: string;
  tierNumber: number;
  totalTiers: number;
  revealedAt: Date;
  nextTierUnlocked: boolean;
  nextTierNumber: number | null;
  nextTierAvailableAt: Date | null;
  items: ProjectedRevealedQuestionPair[];
}

/**
 * Pure domain policy enforcing R1 (server-side deferred revelation) and R2 (two-party sequential tier progression).
 */
export class RevelationPolicy {
  static assertValidTierNumber(tierNumber: number): AnswerTierNumber {
    return AnswerTierNumber.create(tierNumber);
  }

  static assertParticipant(
    journey: Pick<AnswerJourneyRecord, 'participantAId' | 'participantBId'>,
    viewerId: string,
  ): void {
    const normalizedViewerId = normalizeUuid(viewerId);
    if (
      normalizedViewerId !== normalizeUuid(journey.participantAId) &&
      normalizedViewerId !== normalizeUuid(journey.participantBId)
    ) {
      throw new AnswerJourneyParticipantForbiddenError();
    }
  }

  static resolvePartnerId(
    journey: Pick<AnswerJourneyRecord, 'participantAId' | 'participantBId'>,
    viewerId: string,
  ): string {
    const normalizedViewerId = normalizeUuid(viewerId);
    const participantAId = normalizeUuid(journey.participantAId);
    const participantBId = normalizeUuid(journey.participantBId);
    return normalizedViewerId === participantAId ? participantBId : participantAId;
  }

  static resolveEffectiveFaithMode(
    journeyFaithMode: FaithPreference,
    tierStatus: TierStatus,
    participantAState: AnswerParticipantFaithState | null | undefined,
    participantBState: AnswerParticipantFaithState | null | undefined,
  ): FaithPreference {
    if (journeyFaithMode === 'WITHOUT_FAITH') {
      return 'WITHOUT_FAITH';
    }
    if (tierStatus === 'COMPLETED') {
      return journeyFaithMode;
    }
    const aAllowsFaith = Boolean(
      participantAState &&
      participantAState.faithPreference === 'WITH_FAITH' &&
      participantAState.hasActiveFaithConsent,
    );
    const bAllowsFaith = Boolean(
      participantBState &&
      participantBState.faithPreference === 'WITH_FAITH' &&
      participantBState.hasActiveFaithConsent,
    );
    return aAllowsFaith && bAllowsFaith ? 'WITH_FAITH' : 'WITHOUT_FAITH';
  }

  static selectVariant(
    variants: readonly AnswerQuestionVariantRecord[],
    targetFaithMode: FaithPreference,
  ): AnswerQuestionVariantRecord {
    const preferred = variants.find((v) => v.faithMode === targetFaithMode);
    if (preferred) {
      return preferred;
    }

    const fallback = variants.find((v) => v.faithMode === 'WITHOUT_FAITH');
    if (fallback) {
      return fallback;
    }

    if (variants.length > 0) {
      return variants[0];
    }

    throw new AnswerValidationError('La question ne dispose d’aucune variante publiable.');
  }

  static canSubmitAnswer(
    journey: Pick<AnswerJourneyRecord, 'participantAId' | 'participantBId' | 'status'>,
    tier: Pick<AnswerTierProgressRecord, 'tierNumber' | 'status' | 'unlockedAt'>,
    authorId: string,
    journeyQuestionId: string,
    existingAnswers: readonly Pick<JourneyAnswerRecord, 'journeyQuestionId' | 'authorUserId'>[],
    nowUtc: Date = new Date(),
  ): void {
    RevelationPolicy.assertParticipant(journey, authorId);

    if (journey.status === 'UNMATCHED' || journey.status === 'BLOCKED') {
      throw new AnswerJourneyNotActiveError();
    }

    if (tier.status === 'LOCKED') {
      throw new TierLockedForAnswerError(tier.tierNumber);
    }

    if (
      tier.status === 'IN_PROGRESS' &&
      tier.unlockedAt &&
      tier.unlockedAt.getTime() > nowUtc.getTime()
    ) {
      throw new DailyTierLimitReachedError(tier.tierNumber, tier.unlockedAt);
    }

    if (tier.status === 'COMPLETED') {
      throw new TierAlreadyCompletedError(tier.tierNumber);
    }

    const normalizedAuthorId = normalizeUuid(authorId);
    const normalizedQuestionId = normalizeUuid(journeyQuestionId);
    const alreadyAnswered = existingAnswers.some(
      (answer) =>
        normalizeUuid(answer.journeyQuestionId) === normalizedQuestionId &&
        normalizeUuid(answer.authorUserId) === normalizedAuthorId,
    );

    if (alreadyAnswered) {
      throw new QuestionAlreadyAnsweredError(normalizedQuestionId);
    }
  }

  static validateAnswerInput(
    question: Pick<AnswerJourneyQuestionRecord, 'questionType' | 'variants'>,
    effectiveFaithMode: FaithPreference,
    rawInput: { selectedOptionKey?: string | null; textResponse?: string | null },
  ): ValidatedAnswerSubmission {
    const variant = RevelationPolicy.selectVariant(question.variants, effectiveFaithMode);
    const rawOptionKey =
      typeof rawInput.selectedOptionKey === 'string' ? rawInput.selectedOptionKey.trim() : '';
    const selectedOptionKey = rawOptionKey.length > 0 ? rawOptionKey : null;

    if (selectedOptionKey && selectedOptionKey.length > MAX_ANSWER_OPTION_KEY_LENGTH) {
      throw new AnswerValidationError(
        `La clé d'option ne peut pas dépasser ${MAX_ANSWER_OPTION_KEY_LENGTH} caractères.`,
      );
    }

    const textVo = AnswerText.createOptional(rawInput.textResponse);
    const textResponse = textVo ? textVo.value : null;

    if (question.questionType === 'OPEN_TEXT') {
      if (selectedOptionKey !== null) {
        throw new AnswerValidationError('Une question ouverte n’accepte pas de choix d’option.');
      }
      if (textResponse === null) {
        throw new AnswerValidationError('Une réponse texte est requise pour cette question.');
      }
      return {
        selectedOptionKey: null,
        selectedOptionLabel: null,
        textResponse,
      };
    }

    if (selectedOptionKey === null) {
      throw new AnswerValidationError('Veuillez sélectionner une option pour cette question.');
    }

    if (question.questionType === 'SINGLE_CHOICE' && textResponse !== null) {
      throw new AnswerValidationError('Cette question à choix unique n’accepte pas de note libre.');
    }

    const matchedOption = variant.options.find((opt) => opt.optionKey === selectedOptionKey);
    if (variant.options.length > 0 && !matchedOption) {
      throw new AnswerValidationError("L'option sélectionnée est invalide pour cette question.", {
        selectedOptionKey,
      });
    }

    return {
      selectedOptionKey,
      selectedOptionLabel: matchedOption ? matchedOption.label : null,
      textResponse,
    };
  }

  static areBothParticipantsCompleted(
    tier: Pick<AnswerTierProgressRecord, 'id' | 'questionsCount'>,
    questions: readonly Pick<AnswerJourneyQuestionRecord, 'id'>[],
    answers: readonly Pick<
      JourneyAnswerRecord,
      'tierProgressId' | 'journeyQuestionId' | 'authorUserId'
    >[],
    participantAId: string,
    participantBId: string,
  ): boolean {
    const requiredQuestionsCount = Math.max(
      MIN_QUESTIONS_PER_TIER,
      tier.questionsCount,
      questions.length,
    );
    if (questions.length < requiredQuestionsCount) {
      return false;
    }

    const questionIdSet = new Set(questions.map((q) => normalizeUuid(q.id)));
    const normalizedA = normalizeUuid(participantAId);
    const normalizedB = normalizeUuid(participantBId);
    const normalizedTierId = normalizeUuid(tier.id);

    const answeredByA = new Set<string>();
    const answeredByB = new Set<string>();

    for (const answer of answers) {
      if (normalizeUuid(answer.tierProgressId) !== normalizedTierId) {
        continue;
      }
      const qId = normalizeUuid(answer.journeyQuestionId);
      if (!questionIdSet.has(qId)) {
        continue;
      }
      const authorId = normalizeUuid(answer.authorUserId);
      if (authorId === normalizedA) {
        answeredByA.add(qId);
      } else if (authorId === normalizedB) {
        answeredByB.add(qId);
      }
    }

    return answeredByA.size >= questionIdSet.size && answeredByB.size >= questionIdSet.size;
  }

  static canRevealTier(
    tier: Pick<AnswerTierProgressRecord, 'id' | 'status' | 'questionsCount'>,
    questions: readonly Pick<AnswerJourneyQuestionRecord, 'id'>[],
    answers: readonly Pick<
      JourneyAnswerRecord,
      'tierProgressId' | 'journeyQuestionId' | 'authorUserId'
    >[],
    participantAId: string,
    participantBId: string,
  ): boolean {
    if (tier.status !== 'COMPLETED') {
      return false;
    }

    return RevelationPolicy.areBothParticipantsCompleted(
      tier,
      questions,
      answers,
      participantAId,
      participantBId,
    );
  }

  /**
   * R1 unique projection surface for partner answers.
   * Throws 403 TIER_NOT_REVEALED unless the tier is COMPLETED and both participants answered all questions.
   */
  static projectTierRevelation(
    bundle: TierRevelationBundle,
    viewerId: string,
    nowUtc: Date = new Date(),
  ): ProjectedTierRevelation {
    const {
      journey,
      tier,
      nextTierStatus,
      nextTierUnlockedAt,
      questions,
      answers,
      participantAState,
      participantBState,
    } = bundle;

    RevelationPolicy.assertParticipant(journey, viewerId);

    if (
      !RevelationPolicy.canRevealTier(
        tier,
        questions,
        answers,
        journey.participantAId,
        journey.participantBId,
      )
    ) {
      throw new TierNotRevealedError(tier.tierNumber);
    }

    const normalizedViewerId = normalizeUuid(viewerId);
    const partnerId = RevelationPolicy.resolvePartnerId(journey, normalizedViewerId);
    const effectiveFaithMode = RevelationPolicy.resolveEffectiveFaithMode(
      journey.faithMode,
      tier.status,
      participantAState,
      participantBState,
    );

    const answerLookup = new Map<string, JourneyAnswerRecord>();
    for (const answer of answers) {
      const key = `${normalizeUuid(answer.journeyQuestionId)}:${normalizeUuid(answer.authorUserId)}`;
      answerLookup.set(key, answer);
    }

    const sortedQuestions = [...questions].sort((a, b) => a.orderIndex - b.orderIndex);
    const items: ProjectedRevealedQuestionPair[] = sortedQuestions.map((question) => {
      const variant = RevelationPolicy.selectVariant(question.variants, effectiveFaithMode);
      const qId = normalizeUuid(question.id);
      const myRaw = answerLookup.get(`${qId}:${normalizedViewerId}`);
      const partnerRaw = answerLookup.get(`${qId}:${partnerId}`);

      if (!myRaw || !partnerRaw) {
        throw new TierNotRevealedError(tier.tierNumber);
      }

      return {
        journeyQuestionId: question.id,
        orderIndex: question.orderIndex,
        category: question.category,
        promptText: variant.promptText,
        myAnswer: RevelationPolicy.mapProjectedAnswer(myRaw, variant, question.variants),
        partnerAnswer: RevelationPolicy.mapProjectedAnswer(partnerRaw, variant, question.variants),
      };
    });

    const hasNextTier = tier.tierNumber < journey.totalTiers;
    const isDelayedForDailyLimit =
      hasNextTier &&
      nextTierStatus === 'IN_PROGRESS' &&
      Boolean(nextTierUnlockedAt && nextTierUnlockedAt.getTime() > nowUtc.getTime());
    const nextTierUnlocked =
      hasNextTier &&
      nextTierStatus !== null &&
      nextTierStatus !== 'LOCKED' &&
      !isDelayedForDailyLimit;

    return {
      journeyId: journey.id,
      tierNumber: tier.tierNumber,
      totalTiers: journey.totalTiers,
      revealedAt: tier.completedAt ?? new Date(0),
      nextTierUnlocked,
      nextTierNumber: nextTierUnlocked ? tier.tierNumber + 1 : null,
      nextTierAvailableAt: isDelayedForDailyLimit ? (nextTierUnlockedAt ?? null) : null,
      items,
    };
  }

  private static mapProjectedAnswer(
    answer: JourneyAnswerRecord,
    preferredVariant: AnswerQuestionVariantRecord,
    allVariants: readonly AnswerQuestionVariantRecord[],
  ): ProjectedAnswerItem {
    let selectedOptionLabel: string | null = null;
    if (answer.selectedOptionKey) {
      const preferredOption = preferredVariant.options.find(
        (opt) => opt.optionKey === answer.selectedOptionKey,
      );
      if (preferredOption) {
        selectedOptionLabel = preferredOption.label;
      } else {
        for (const variant of allVariants) {
          const fallbackOption = variant.options.find(
            (opt) => opt.optionKey === answer.selectedOptionKey,
          );
          if (fallbackOption) {
            selectedOptionLabel = fallbackOption.label;
            break;
          }
        }
      }
    }

    return {
      answerId: answer.id,
      selectedOptionKey: answer.selectedOptionKey,
      selectedOptionLabel,
      textResponse: answer.textResponse,
      submittedAt: answer.submittedAt,
    };
  }
}
