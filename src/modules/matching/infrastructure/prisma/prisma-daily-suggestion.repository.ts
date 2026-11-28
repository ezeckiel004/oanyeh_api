import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { DailySuggestionRecord } from '../../domain/entities/matching-types';
import {
  CreateDailySuggestionData,
  IDailySuggestionRepository,
} from '../../domain/ports/daily-suggestion.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaDailySuggestionRepository implements IDailySuggestionRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findForUserAndDate(userId: string, suggestionDate: Date): Promise<DailySuggestionRecord[]> {
    const rows = await this.prisma.dailySuggestion.findMany({
      where: {
        userId,
        suggestionDateUtc: suggestionDate,
      },
      orderBy: {
        rank: 'asc',
      },
    });

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      suggestedUserId: row.suggestedUserId,
      suggestionDateUtc: row.suggestionDateUtc,
      rank: row.rank,
      reasonTags: [...row.reasonTags],
      createdAt: row.createdAt,
    }));
  }

  async hasSuggestionForDate(
    userId: string,
    suggestedUserId: string,
    suggestionDate: Date,
  ): Promise<boolean> {
    const found = await this.prisma.dailySuggestion.findUnique({
      where: {
        userId_suggestionDateUtc_suggestedUserId: {
          userId,
          suggestionDateUtc: suggestionDate,
          suggestedUserId,
        },
      },
      select: { id: true },
    });

    return Boolean(found);
  }

  async createMany(suggestions: readonly CreateDailySuggestionData[]): Promise<void> {
    if (suggestions.length === 0) {
      return;
    }

    await this.prisma.dailySuggestion.createMany({
      data: suggestions.map((s) => ({
        id: s.id,
        userId: s.userId,
        suggestedUserId: s.suggestedUserId,
        suggestionDateUtc: s.suggestionDateUtc,
        rank: s.rank,
        reasonTags: [...s.reasonTags],
        createdAt: s.createdAt,
      })),
      skipDuplicates: true,
    });
  }
}
