import { AdminQuestionRecord } from '../../src/modules/admin/domain/entities/admin.types';
import { InvalidQuestionVariantError } from '../../src/modules/admin/domain/errors/admin.errors';
import { QuestionDualVariantPolicy } from '../../src/modules/admin/domain/policies/question-dual-variant.policy';

describe('QuestionDualVariantPolicy (R3)', () => {
  const validVariant = {
    promptText: '  Quelle place accordez-vous au dialogue ?  ',
    helperText: '  Précisez en quelques mots.  ',
    options: [
      { optionKey: 'OPT_B', label: 'Option B', orderIndex: 2 },
      { optionKey: 'OPT_A', label: 'Option A', orderIndex: 1 },
    ],
  };

  it('normalizes UUIDs with trim and lowercase', () => {
    expect(
      QuestionDualVariantPolicy.normalizeUuid('  A1B2C3D4-E5F6-4789-ABCD-0123456789EF  '),
    ).toBe('a1b2c3d4-e5f6-4789-abcd-0123456789ef');
  });

  it('normalizes valid question codes and rejects empty or >64 char codes', () => {
    expect(QuestionDualVariantPolicy.normalizeCode('  T1_VALUES_01  ')).toBe('T1_VALUES_01');
    expect(() => QuestionDualVariantPolicy.normalizeCode('   ')).toThrow(
      InvalidQuestionVariantError,
    );
    expect(() => QuestionDualVariantPolicy.normalizeCode('A'.repeat(65))).toThrow(
      InvalidQuestionVariantError,
    );
  });

  it('validates tierNumber between 1 and 30', () => {
    for (const tier of [1, 2, 5, 15, 30]) {
      expect(() => QuestionDualVariantPolicy.assertValidTierNumber(tier)).not.toThrow();
    }
    for (const invalidTier of [0, 31, -1, 1.5]) {
      expect(() => QuestionDualVariantPolicy.assertValidTierNumber(invalidTier)).toThrow(
        InvalidQuestionVariantError,
      );
    }
  });

  it('accepts valid dual variants for CHOICE_WITH_NOTE and sorts/trims options', () => {
    const result = QuestionDualVariantPolicy.validateDualVariants(
      'CHOICE_WITH_NOTE',
      validVariant,
      {
        promptText: 'Comment gérez-vous le dialogue au quotidien ?',
        helperText: '   ',
        options: [
          { optionKey: 'FIRST', label: 'Tout de suite', orderIndex: 1 },
          { optionKey: 'SECOND', label: 'Après réflexion', orderIndex: 2 },
        ],
      },
    );

    expect(result.withFaith.promptText).toBe('Quelle place accordez-vous au dialogue ?');
    expect(result.withFaith.helperText).toBe('Précisez en quelques mots.');
    expect(result.withFaith.options.map((o) => o.optionKey)).toEqual(['OPT_A', 'OPT_B']);
    expect(result.withoutFaith.helperText).toBeNull();
  });

  it('rejects when WITH_FAITH or WITHOUT_FAITH variant is missing (R3)', () => {
    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants('SINGLE_CHOICE', validVariant, null),
    ).toThrow(InvalidQuestionVariantError);

    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants('SINGLE_CHOICE', undefined, validVariant),
    ).toThrow(InvalidQuestionVariantError);
  });

  it('rejects promptText shorter than 5 chars or longer than 500 chars', () => {
    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'OPEN_TEXT',
        { promptText: 'Hey', options: [] },
        { promptText: 'Question valide sans foi', options: [] },
      ),
    ).toThrow(InvalidQuestionVariantError);

    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'OPEN_TEXT',
        { promptText: 'x'.repeat(501), options: [] },
        { promptText: 'Question valide sans foi', options: [] },
      ),
    ).toThrow(InvalidQuestionVariantError);
  });

  it('rejects helperText longer than 300 chars', () => {
    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'OPEN_TEXT',
        { promptText: 'Question valide avec foi', helperText: 'a'.repeat(301), options: [] },
        { promptText: 'Question valide sans foi', options: [] },
      ),
    ).toThrow(InvalidQuestionVariantError);
  });

  it('enforces OPEN_TEXT has zero options and choice types have at least 2 unique options', () => {
    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'OPEN_TEXT',
        { promptText: 'Question ouverte avec foi', options: [] },
        { promptText: 'Question ouverte sans foi', options: [] },
      ),
    ).not.toThrow();

    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants('OPEN_TEXT', validVariant, {
        promptText: 'Question ouverte sans foi',
        options: [],
      }),
    ).toThrow(InvalidQuestionVariantError);

    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'SINGLE_CHOICE',
        {
          promptText: 'Une seule option',
          options: [{ optionKey: 'ONLY', label: 'Seule', orderIndex: 1 }],
        },
        validVariant,
      ),
    ).toThrow(InvalidQuestionVariantError);

    // Duplicate optionKey
    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'SINGLE_CHOICE',
        {
          promptText: 'Clés dupliquées',
          options: [
            { optionKey: 'DUP', label: 'Un', orderIndex: 1 },
            { optionKey: 'DUP', label: 'Deux', orderIndex: 2 },
          ],
        },
        validVariant,
      ),
    ).toThrow(InvalidQuestionVariantError);

    // Duplicate orderIndex
    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'SINGLE_CHOICE',
        {
          promptText: 'Ordres dupliqués',
          options: [
            { optionKey: 'A', label: 'Un', orderIndex: 1 },
            { optionKey: 'B', label: 'Deux', orderIndex: 1 },
          ],
        },
        validVariant,
      ),
    ).toThrow(InvalidQuestionVariantError);

    // Invalid option fields
    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'SINGLE_CHOICE',
        {
          promptText: 'Clé vide',
          options: [
            { optionKey: ' ', label: 'Un', orderIndex: 1 },
            { optionKey: 'B', label: 'Deux', orderIndex: 2 },
          ],
        },
        validVariant,
      ),
    ).toThrow(InvalidQuestionVariantError);

    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'SINGLE_CHOICE',
        {
          promptText: 'Libellé trop long',
          options: [
            { optionKey: 'A', label: 'x'.repeat(161), orderIndex: 1 },
            { optionKey: 'B', label: 'Deux', orderIndex: 2 },
          ],
        },
        validVariant,
      ),
    ).toThrow(InvalidQuestionVariantError);

    expect(() =>
      QuestionDualVariantPolicy.validateDualVariants(
        'SINGLE_CHOICE',
        {
          promptText: 'OrderIndex invalide',
          options: [
            { optionKey: 'A', label: 'Un', orderIndex: 0 },
            { optionKey: 'B', label: 'Deux', orderIndex: 2 },
          ],
        },
        validVariant,
      ),
    ).toThrow(InvalidQuestionVariantError);
  });

  it('assertCanPublish blocks publication when a variant is missing and allows when both are complete', () => {
    const now = new Date('2026-11-29T10:00:00.000Z');
    const baseQuestion: AdminQuestionRecord = {
      id: 'q-1',
      code: 'T1_TEST',
      tierNumber: 1,
      category: 'VALUES',
      questionType: 'SINGLE_CHOICE',
      status: 'DRAFT',
      createdAt: now,
      updatedAt: now,
      withFaith: {
        id: 'v-1',
        questionId: 'q-1',
        faithMode: 'WITH_FAITH',
        promptText: 'Question avec foi suffisamment longue',
        helperText: null,
        options: [
          { id: 'o-1', variantId: 'v-1', optionKey: 'A', label: 'Option A', orderIndex: 1 },
          { id: 'o-2', variantId: 'v-1', optionKey: 'B', label: 'Option B', orderIndex: 2 },
        ],
      },
      withoutFaith: null,
    };

    expect(() => QuestionDualVariantPolicy.assertCanPublish(baseQuestion)).toThrow(
      InvalidQuestionVariantError,
    );

    baseQuestion.withoutFaith = {
      id: 'v-2',
      questionId: 'q-1',
      faithMode: 'WITHOUT_FAITH',
      promptText: 'Question sans foi suffisamment longue',
      helperText: null,
      options: [
        { id: 'o-3', variantId: 'v-2', optionKey: 'A', label: 'Option A', orderIndex: 1 },
        { id: 'o-4', variantId: 'v-2', optionKey: 'B', label: 'Option B', orderIndex: 2 },
      ],
    };

    expect(() => QuestionDualVariantPolicy.assertCanPublish(baseQuestion)).not.toThrow();
  });
});
