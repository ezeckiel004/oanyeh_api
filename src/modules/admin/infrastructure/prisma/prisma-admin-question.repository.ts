import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AdminQuestionRecord,
  AdminQuestionVariantRecord,
  FaithPreference,
  NormalizedQuestionVariant,
  QuestionStatus,
} from '../../domain/entities/admin.types';
import { QuestionCodeAlreadyExistsError } from '../../domain/errors/admin.errors';
import {
  CreateQuestionData,
  IAdminQuestionRepository,
  ListQuestionsFilter,
  ListQuestionsResult,
  UpdateQuestionData,
} from '../../domain/ports/admin-question.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

const QUESTION_INCLUDE = {
  variants: {
    include: {
      options: {
        orderBy: { orderIndex: 'asc' as const },
      },
    },
  },
};

type PrismaQuestionWithVariants = Prisma.QuestionGetPayload<{
  include: typeof QUESTION_INCLUDE;
}>;

export class PrismaAdminQuestionRepository implements IAdminQuestionRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async list(filter: ListQuestionsFilter): Promise<ListQuestionsResult> {
    const where: Prisma.QuestionWhereInput = {
      ...(filter.tierNumber !== undefined ? { tierNumber: filter.tierNumber } : {}),
      ...(filter.status !== undefined ? { status: filter.status } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.question.findMany({
        where,
        include: QUESTION_INCLUDE,
        orderBy: [{ tierNumber: 'asc' }, { createdAt: 'desc' }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      this.prisma.question.count({ where }),
    ]);

    return {
      items: rows.map((row) => mapQuestionRecord(row)),
      total,
    };
  }

  async findById(questionId: string): Promise<AdminQuestionRecord | null> {
    const row = await this.prisma.question.findUnique({
      where: { id: questionId },
      include: QUESTION_INCLUDE,
    });
    return row ? mapQuestionRecord(row) : null;
  }

  async findByCode(code: string): Promise<AdminQuestionRecord | null> {
    const row = await this.prisma.question.findUnique({
      where: { code },
      include: QUESTION_INCLUDE,
    });
    return row ? mapQuestionRecord(row) : null;
  }

  async create(data: CreateQuestionData): Promise<AdminQuestionRecord> {
    try {
      const created = await this.prisma.question.create({
        data: {
          id: data.id,
          code: data.code,
          tierNumber: data.tierNumber,
          category: data.category,
          questionType: data.questionType,
          status: 'DRAFT',
          variants: {
            create: [
              toVariantCreateInput('WITH_FAITH', data.withFaith),
              toVariantCreateInput('WITHOUT_FAITH', data.withoutFaith),
            ],
          },
        },
        include: QUESTION_INCLUDE,
      });

      return mapQuestionRecord(created);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new QuestionCodeAlreadyExistsError(data.code);
      }
      throw error;
    }
  }

  async update(questionId: string, data: UpdateQuestionData): Promise<AdminQuestionRecord> {
    return this.runTransaction(async (tx) => {
      if (
        data.tierNumber !== undefined ||
        data.category !== undefined ||
        data.questionType !== undefined
      ) {
        await tx.question.update({
          where: { id: questionId },
          data: {
            ...(data.tierNumber !== undefined ? { tierNumber: data.tierNumber } : {}),
            ...(data.category !== undefined ? { category: data.category } : {}),
            ...(data.questionType !== undefined ? { questionType: data.questionType } : {}),
          },
        });
      }

      if (data.withFaith !== undefined) {
        await upsertVariant(tx, questionId, 'WITH_FAITH', data.withFaith);
      }
      if (data.withoutFaith !== undefined) {
        await upsertVariant(tx, questionId, 'WITHOUT_FAITH', data.withoutFaith);
      }

      const updated = await tx.question.findUniqueOrThrow({
        where: { id: questionId },
        include: QUESTION_INCLUDE,
      });

      return mapQuestionRecord(updated);
    });
  }

  async updateStatus(questionId: string, status: QuestionStatus): Promise<AdminQuestionRecord> {
    const updated = await this.prisma.question.update({
      where: { id: questionId },
      data: { status },
      include: QUESTION_INCLUDE,
    });
    return mapQuestionRecord(updated);
  }

  private async runTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    if ('$transaction' in this.prisma && typeof this.prisma.$transaction === 'function') {
      return this.prisma.$transaction((tx) => work(tx));
    }
    return work(this.prisma as Prisma.TransactionClient);
  }
}

function toVariantCreateInput(
  faithMode: FaithPreference,
  variant: NormalizedQuestionVariant,
): Prisma.QuestionVariantCreateWithoutQuestionInput {
  return {
    faithMode,
    promptText: variant.promptText,
    helperText: variant.helperText,
    options:
      variant.options.length > 0
        ? {
            create: variant.options.map((opt) => ({
              optionKey: opt.optionKey,
              label: opt.label,
              orderIndex: opt.orderIndex,
            })),
          }
        : undefined,
  };
}

async function upsertVariant(
  tx: Prisma.TransactionClient,
  questionId: string,
  faithMode: FaithPreference,
  variant: NormalizedQuestionVariant,
): Promise<void> {
  const savedVariant = await tx.questionVariant.upsert({
    where: {
      questionId_faithMode: {
        questionId,
        faithMode,
      },
    },
    create: {
      questionId,
      faithMode,
      promptText: variant.promptText,
      helperText: variant.helperText,
    },
    update: {
      promptText: variant.promptText,
      helperText: variant.helperText,
    },
  });

  await tx.questionOption.deleteMany({
    where: { variantId: savedVariant.id },
  });

  if (variant.options.length > 0) {
    await tx.questionOption.createMany({
      data: variant.options.map((opt) => ({
        variantId: savedVariant.id,
        optionKey: opt.optionKey,
        label: opt.label,
        orderIndex: opt.orderIndex,
      })),
    });
  }
}

function mapQuestionRecord(row: PrismaQuestionWithVariants): AdminQuestionRecord {
  const withFaithRow = row.variants.find((v) => v.faithMode === 'WITH_FAITH') ?? null;
  const withoutFaithRow = row.variants.find((v) => v.faithMode === 'WITHOUT_FAITH') ?? null;

  return {
    id: row.id,
    code: row.code,
    tierNumber: row.tierNumber,
    category: row.category,
    questionType: row.questionType,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    withFaith: withFaithRow ? mapVariantRecord(withFaithRow) : null,
    withoutFaith: withoutFaithRow ? mapVariantRecord(withoutFaithRow) : null,
  };
}

function mapVariantRecord(
  row: PrismaQuestionWithVariants['variants'][number],
): AdminQuestionVariantRecord {
  return {
    id: row.id,
    questionId: row.questionId,
    faithMode: row.faithMode,
    promptText: row.promptText,
    helperText: row.helperText,
    options: row.options.map((opt) => ({
      id: opt.id,
      variantId: opt.variantId,
      optionKey: opt.optionKey,
      label: opt.label,
      orderIndex: opt.orderIndex,
    })),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
