import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { SafetyUserDataExportBundle } from '../../domain/entities/safety.types';
import { ISafetyDataExportRepository } from '../../domain/ports/safety-data-export.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaSafetyDataExportRepository implements ISafetyDataExportRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findUserExportBundle(userId: string): Promise<SafetyUserDataExportBundle | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });

    if (!user) {
      return null;
    }

    const consents = await this.prisma.userConsent.findMany({
      where: { userId },
      orderBy: { grantedAt: 'asc' },
    });

    // R1 + R4: strictly filter by authorUserId === userId so partner answers are never fetched or exported.
    const ownAnswers = await this.prisma.journeyAnswer.findMany({
      where: { authorUserId: userId },
      orderBy: { submittedAt: 'asc' },
      include: {
        journey: { select: { faithMode: true } },
        tierProgress: { select: { tierNumber: true } },
        journeyQuestion: {
          include: {
            question: {
              include: {
                variants: {
                  include: { options: true },
                },
              },
            },
          },
        },
      },
    });

    // Strictly filter by senderId === userId so only caller's own messages are exported.
    const ownMessages = await this.prisma.message.findMany({
      where: { senderId: userId },
      orderBy: { createdAt: 'asc' },
      select: {
        conversationId: true,
        body: true,
        createdAt: true,
      },
    });

    return {
      account: {
        id: user.id,
        email: user.email,
        passwordHash: user.passwordHash,
        birthDate: user.birthDate,
        role: user.role,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt,
        phoneVerifiedAt: user.phoneVerifiedAt,
        createdAt: user.createdAt,
        hasCompletedProfile: user.profile !== null,
      },
      profile: user.profile
        ? {
            userId: user.profile.userId,
            displayName: user.profile.displayName,
            bio: user.profile.bio,
            city: user.profile.city,
            countryCode: user.profile.countryCode,
            hasCoordinates: user.profile.latitude !== null && user.profile.longitude !== null,
            searchRadiusKm: user.profile.searchRadiusKm,
            avatarUrl: user.profile.avatarUrl,
            gender: user.profile.gender,
            seekingGenders: user.profile.seekingGenders,
            relationshipMode: user.profile.relationshipMode,
            faithPreference: user.profile.faithPreference,
            intentions: user.profile.intentions,
            values: user.profile.values,
            ageRangeMin: user.profile.ageRangeMin,
            ageRangeMax: user.profile.ageRangeMax,
            isDiscoverable: user.profile.isDiscoverable,
            updatedAt: user.profile.updatedAt,
          }
        : null,
      consents: consents.map((c) => ({
        consentType: c.consentType,
        policyVersion: c.policyVersion,
        grantedAt: c.grantedAt,
        revokedAt: c.revokedAt,
      })),
      ownAnswers: ownAnswers.map((answer) => {
        const variants = answer.journeyQuestion.question.variants;
        const matchedVariant =
          variants.find((v) => v.faithMode === answer.journey.faithMode) ?? variants[0];
        const selectedOptionLabel =
          answer.selectedOptionKey && matchedVariant
            ? (matchedVariant.options.find((o) => o.optionKey === answer.selectedOptionKey)
                ?.label ?? null)
            : null;

        return {
          journeyId: answer.journeyId,
          tierNumber: answer.tierProgress.tierNumber,
          promptText: matchedVariant?.promptText ?? '',
          selectedOptionLabel,
          textResponse: answer.textResponse,
          submittedAt: answer.submittedAt,
        };
      }),
      ownMessages: ownMessages.map((msg) => ({
        conversationId: msg.conversationId,
        body: msg.body,
        createdAt: msg.createdAt,
      })),
    };
  }
}
