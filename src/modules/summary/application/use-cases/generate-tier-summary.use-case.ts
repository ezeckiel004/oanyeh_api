import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { SummaryReadyEvent } from '../../../../shared/events/summary.events';
import { SummarySource } from '../../domain/entities/summary-types';
import { SummaryValidationError } from '../../domain/errors/summary.errors';
import { AiPayloadMinimizer } from '../../domain/policies/ai-payload-minimizer';
import {
  AiGeneratedSummaryCandidate,
  NonJudgmentalSummaryGuard,
} from '../../domain/policies/non-judgmental-summary.guard';
import { SummaryAccessPolicy } from '../../domain/policies/summary-access.policy';
import { IAiSummaryPort } from '../../domain/ports/ai-summary.port';
import { ISummaryRepository } from '../../domain/ports/summary-repository.port';
import {
  MAX_FAILURE_REASON_LENGTH,
  normalizeUuid,
} from '../../domain/value-objects/summary-values.vo';
import { GenerateTierSummaryInput, GenerateTierSummaryOutput } from '../dtos/summary.dtos';

interface ResolvedSummaryContent {
  content: AiGeneratedSummaryCandidate;
  source: SummarySource;
  usedFallback: boolean;
  fallbackReason: string | null;
}

export class GenerateTierSummaryUseCase {
  constructor(
    private readonly summaryRepository: ISummaryRepository,
    private readonly aiSummaryPort: IAiSummaryPort,
    private readonly heuristicSummaryPort: IAiSummaryPort,
    private readonly eventBus: IDomainEventBus,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: GenerateTierSummaryInput): Promise<GenerateTierSummaryOutput> {
    const journeyId = normalizeUuid(input.journeyId);
    const tierNumber = SummaryAccessPolicy.assertValidTierNumber(input.tierNumber).value;

    const bundle = await this.summaryRepository.findGenerationBundle(journeyId, tierNumber);
    if (!bundle || bundle.tier.status !== 'COMPLETED') {
      return {
        summary: null,
        usedFallback: false,
        fallbackReason: null,
        alreadyReady: false,
      };
    }

    if (bundle.summary?.status === 'READY' && bundle.summary.convergencePercentage !== null) {
      return {
        summary: bundle.summary,
        usedFallback: false,
        fallbackReason: null,
        alreadyReady: true,
      };
    }

    const summaryId =
      bundle.summary?.id ??
      (input.summaryId && input.summaryId.trim().length > 0
        ? normalizeUuid(input.summaryId)
        : this.idGenerator.nextUuid());

    const minimizedPayload = AiPayloadMinimizer.minimize({
      journeyId: bundle.journey.id,
      tierNumber: bundle.tier.tierNumber,
      faithMode: bundle.journey.faithMode,
      participantAId: bundle.journey.participantAId,
      participantBId: bundle.journey.participantBId,
      questions: bundle.questions,
      answers: bundle.answers,
    });

    const bothParticipantsConsented = bundle.participantAConsent && bundle.participantBConsent;

    let resolved: ResolvedSummaryContent;
    try {
      resolved = await this.resolveSafeContent(minimizedPayload, bothParticipantsConsented);
    } catch (error: unknown) {
      const failureReason = (
        error instanceof Error ? error.message : 'Erreur inattendue lors de la génération.'
      ).slice(0, MAX_FAILURE_REASON_LENGTH);
      const failedAt = this.clock.now();

      await this.summaryRepository.saveFailedSummary({
        summaryId,
        tierProgressId: bundle.tier.id,
        journeyId: bundle.journey.id,
        tierNumber: bundle.tier.tierNumber,
        source: this.heuristicSummaryPort.source,
        failureReason,
      });

      await this.eventBus.publish(
        new SummaryReadyEvent(
          {
            journeyId: bundle.journey.id,
            tierNumber: bundle.tier.tierNumber,
            participantAId: bundle.journey.participantAId,
            participantBId: bundle.journey.participantBId,
            summaryStatus: 'FAILED',
            readyAt: failedAt,
          },
          input.correlationId,
          failedAt,
        ),
      );

      throw error;
    }

    const generatedAt = this.clock.now();
    const savedSummary = await this.summaryRepository.saveReadySummary({
      summaryId,
      tierProgressId: bundle.tier.id,
      journeyId: bundle.journey.id,
      tierNumber: bundle.tier.tierNumber,
      source: resolved.source,
      headline: resolved.content.headline,
      summaryText: resolved.content.summaryText,
      sharedPoints: resolved.content.sharedPoints,
      topicsToExplore: resolved.content.topicsToExplore,
      suggestedIcebreakers: resolved.content.suggestedIcebreakers,
      convergencePercentage: resolved.content.convergencePercentage,
      generatedAt,
    });

    const readyAt = savedSummary.generatedAt ?? generatedAt;
    await this.eventBus.publish(
      new SummaryReadyEvent(
        {
          journeyId: bundle.journey.id,
          tierNumber: bundle.tier.tierNumber,
          participantAId: bundle.journey.participantAId,
          participantBId: bundle.journey.participantBId,
          summaryStatus: 'READY',
          readyAt,
        },
        input.correlationId,
        readyAt,
      ),
    );

    return {
      summary: savedSummary,
      usedFallback: resolved.usedFallback,
      fallbackReason: resolved.fallbackReason,
      alreadyReady: false,
    };
  }

  private async resolveSafeContent(
    minimizedPayload: ReturnType<typeof AiPayloadMinimizer.minimize>,
    bothParticipantsConsented: boolean,
  ): Promise<ResolvedSummaryContent> {
    if (!bothParticipantsConsented) {
      return this.generateValidatedHeuristic(
        minimizedPayload,
        'AI_SUMMARY_PROCESSING_CONSENT_MISSING',
      );
    }

    try {
      const candidate = await this.aiSummaryPort.generateSummary(minimizedPayload);
      const guardResult = NonJudgmentalSummaryGuard.inspect(candidate);
      if (guardResult.isSafe) {
        return {
          content: guardResult.content,
          source: this.aiSummaryPort.source,
          usedFallback: false,
          fallbackReason: null,
        };
      }

      return this.generateValidatedHeuristic(minimizedPayload, guardResult.reason);
    } catch (error: unknown) {
      if (this.aiSummaryPort.source === 'HEURISTIC_FALLBACK') {
        throw error;
      }

      return this.generateValidatedHeuristic(
        minimizedPayload,
        error instanceof Error ? error.message : 'AI_PROVIDER_ERROR',
      );
    }
  }

  private async generateValidatedHeuristic(
    minimizedPayload: ReturnType<typeof AiPayloadMinimizer.minimize>,
    fallbackReason: string,
  ): Promise<ResolvedSummaryContent> {
    const fallbackCandidate = await this.heuristicSummaryPort.generateSummary(minimizedPayload);
    const fallbackGuard = NonJudgmentalSummaryGuard.inspect(fallbackCandidate);
    if (!fallbackGuard.isSafe) {
      throw new SummaryValidationError(fallbackGuard.reason);
    }

    return {
      content: fallbackGuard.content,
      source: this.heuristicSummaryPort.source,
      usedFallback: true,
      fallbackReason,
    };
  }
}
