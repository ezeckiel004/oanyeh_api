import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { DuoJourneyRecord } from '../../domain/entities/journey-types';
import {
  MatchNotActiveForJourneyError,
  MatchNotFoundForJourneyError,
} from '../../domain/errors/journey.errors';
import { JourneyFaithModePolicy } from '../../domain/policies/journey-faith-mode.policy';
import { TierAccessPolicy } from '../../domain/policies/tier-access.policy';
import { IJourneyProfileReader } from '../../domain/ports/journey-profile-reader.port';
import { IJourneyQuestionRepository } from '../../domain/ports/journey-question.repository.port';
import { IJourneyRepository } from '../../domain/ports/journey.repository.port';
import {
  IJourneyUnitOfWork,
  InitializeJourneyTierInput,
} from '../../domain/ports/journey-unit-of-work.port';
import {
  DEFAULT_QUESTIONS_PER_TIER,
  MIN_TIER_NUMBER,
  TOTAL_TIERS,
  normalizeUuid,
} from '../../domain/value-objects/tier-number.vo';
import { InitializeJourneyInput } from '../dtos/journey.dtos';

const INITIAL_SEEDED_TIERS = [MIN_TIER_NUMBER] as const;

export class InitializeJourneyUseCase {
  constructor(
    private readonly journeyRepo: IJourneyRepository,
    private readonly questionRepo: IJourneyQuestionRepository,
    private readonly profileReader: IJourneyProfileReader,
    private readonly unitOfWork: IJourneyUnitOfWork,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: InitializeJourneyInput): Promise<DuoJourneyRecord> {
    const matchId = normalizeUuid(input.matchId);

    const existing = await this.journeyRepo.findByMatchId(matchId);
    if (existing) {
      return existing;
    }

    const match = await this.profileReader.findMatchById(matchId);
    if (!match) {
      throw new MatchNotFoundForJourneyError();
    }
    if (match.status !== 'ACTIVE') {
      throw new MatchNotActiveForJourneyError();
    }

    const [participantStates, questionsByTier] = await Promise.all([
      this.profileReader.findParticipantStates([match.userLowId, match.userHighId]),
      this.questionRepo.findPublishedQuestionsForTiers(
        INITIAL_SEEDED_TIERS,
        DEFAULT_QUESTIONS_PER_TIER,
      ),
    ]);

    TierAccessPolicy.assertSufficientPublishedQuestions(
      questionsByTier,
      DEFAULT_QUESTIONS_PER_TIER,
      INITIAL_SEEDED_TIERS,
    );

    const stateA = participantStates.get(match.userLowId);
    const stateB = participantStates.get(match.userHighId);
    const faithMode = JourneyFaithModePolicy.resolveFaithMode(stateA, stateB);

    const now = this.clock.now();
    const tierPlan = TierAccessPolicy.buildInitialTiersPlan(now);

    const tiers: InitializeJourneyTierInput[] = tierPlan.map((spec) => {
      const selectedQuestions =
        spec.tierNumber === MIN_TIER_NUMBER
          ? (questionsByTier.get(spec.tierNumber) ?? []).slice(0, DEFAULT_QUESTIONS_PER_TIER)
          : [];

      return {
        id: this.idGenerator.nextUuid(),
        tierNumber: spec.tierNumber,
        status: spec.status,
        questionsCount:
          selectedQuestions.length > 0 ? selectedQuestions.length : DEFAULT_QUESTIONS_PER_TIER,
        unlockedAt: spec.unlockedAt,
        questions: selectedQuestions.map((question, index) => ({
          id: this.idGenerator.nextUuid(),
          questionId: question.id,
          orderIndex: index + 1,
        })),
      };
    });

    return this.unitOfWork.initializeJourneyForMatch({
      journeyId: this.idGenerator.nextUuid(),
      matchId,
      participantAId: match.userLowId,
      participantBId: match.userHighId,
      mode: match.effectiveMode,
      faithMode,
      totalTiers: TOTAL_TIERS,
      startedAt: now,
      tiers,
    });
  }
}
