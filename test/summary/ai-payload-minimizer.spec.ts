import { SummaryQuestionRecord } from '../../src/modules/summary/domain/entities/summary-types';
import { AiPayloadMinimizer } from '../../src/modules/summary/domain/policies/ai-payload-minimizer';

describe('AiPayloadMinimizer (R7)', () => {
  const participantAId = '11111111-1111-4111-8111-111111111111';
  const participantBId = '22222222-2222-4222-8222-222222222222';
  const q1Id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const q2Id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  const questions: SummaryQuestionRecord[] = [
    {
      journeyQuestionId: q2Id,
      orderIndex: 2,
      category: 'COMMUNICATION',
      questionType: 'OPEN_TEXT',
      variants: [
        {
          faithMode: 'WITHOUT_FAITH',
          promptText: 'Comment préférez-vous résoudre un désaccord ?',
          options: [],
        },
      ],
    },
    {
      journeyQuestionId: q1Id,
      orderIndex: 1,
      category: 'VALUES',
      questionType: 'CHOICE_WITH_NOTE',
      variants: [
        {
          faithMode: 'WITH_FAITH',
          promptText: 'Quelle place accordez-vous à la spiritualité au quotidien ?',
          options: [
            { optionKey: 'CENTRAL', label: 'Une place centrale', orderIndex: 1 },
            { optionKey: 'PERSONAL', label: 'Une démarche personnelle', orderIndex: 2 },
          ],
        },
        {
          faithMode: 'WITHOUT_FAITH',
          promptText: 'Quelles valeurs guident vos décisions importantes ?',
          options: [{ optionKey: 'HONESTY', label: 'La transparence', orderIndex: 1 }],
        },
      ],
    },
  ];

  it('strips all PII (userId, displayName, email, city, journeyId) and labels participants A and B', () => {
    const payload = AiPayloadMinimizer.minimize({
      journeyId: '99999999-9999-4999-8999-999999999999',
      tierNumber: 1,
      faithMode: 'WITH_FAITH',
      participantAId: ` ${participantAId.toUpperCase()} `,
      participantBId,
      participantAMetadata: {
        userId: participantAId,
        displayName: 'SarahDupont',
        email: 'sarah.dupont@exemple.fr',
        city: 'Paris',
      },
      participantBMetadata: {
        userId: participantBId,
        displayName: 'DavidMartin',
        email: 'david.martin@exemple.fr',
        city: 'Lyon',
      },
      questions,
      answers: [
        {
          journeyQuestionId: q1Id.toUpperCase(),
          authorUserId: participantAId.toUpperCase(),
          selectedOptionKey: 'CENTRAL',
          textResponse: 'J’aime prier le matin et échanger sereinement.',
        },
        {
          journeyQuestionId: q1Id,
          authorUserId: participantBId,
          selectedOptionKey: 'PERSONAL',
          textResponse: 'Contacte-moi sur david@exemple.fr ou au +33 6 12 34 56 78.',
        },
        {
          journeyQuestionId: q2Id,
          authorUserId: participantAId,
          selectedOptionKey: null,
          textResponse: '  En discutant calmement après un temps de recul.  ',
        },
      ],
    });

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain(participantAId);
    expect(serialized).not.toContain(participantBId);
    expect(serialized).not.toContain('99999999-9999-4999-8999-999999999999');
    expect(serialized).not.toContain('SarahDupont');
    expect(serialized).not.toContain('DavidMartin');
    expect(serialized).not.toContain('sarah.dupont@exemple.fr');
    expect(serialized).not.toContain('david@exemple.fr');
    expect(serialized).not.toContain('+33 6 12 34 56 78');
    expect(serialized).not.toContain('Paris');
    expect(serialized).not.toContain('Lyon');

    expect(payload.tierNumber).toBe(1);
    expect(payload.faithMode).toBe('WITH_FAITH');
    expect(payload.language).toBe('fr');
    expect(payload.items).toHaveLength(2);
    expect(payload.items[0].orderIndex).toBe(1);
    expect(payload.items[0].participantA).toEqual({
      participantLabel: 'Participant A',
      selectedOptionKey: 'CENTRAL',
      selectedOptionLabel: 'Une place centrale',
      textResponse: 'J’aime prier le matin et échanger sereinement.',
    });
    expect(payload.items[0].participantB).toEqual({
      participantLabel: 'Participant B',
      selectedOptionKey: 'PERSONAL',
      selectedOptionLabel: 'Une démarche personnelle',
      textResponse: 'Contacte-moi sur [email masqué] ou au [numéro masqué].',
    });
    expect(payload.items[1].participantA.textResponse).toBe(
      'En discutant calmement après un temps de recul.',
    );
    expect(payload.items[1].participantB).toEqual({
      participantLabel: 'Participant B',
      selectedOptionKey: null,
      selectedOptionLabel: null,
      textResponse: null,
    });
  });

  it('resolves option label across fallback variants and handles empty variants safely', () => {
    const payload = AiPayloadMinimizer.minimize({
      tierNumber: 2,
      faithMode: 'WITH_FAITH',
      participantAId,
      participantBId,
      questions: [
        {
          journeyQuestionId: q1Id,
          orderIndex: 1,
          category: 'VALUES',
          questionType: 'SINGLE_CHOICE',
          variants: [
            {
              faithMode: 'WITH_FAITH',
              promptText: 'Variante foi',
              options: [],
            },
            {
              faithMode: 'WITHOUT_FAITH',
              promptText: 'Variante sans foi',
              options: [{ optionKey: 'HONESTY', label: 'La transparence', orderIndex: 1 }],
            },
          ],
        },
        {
          journeyQuestionId: q2Id,
          orderIndex: 2,
          category: 'DAILY_LIFE',
          questionType: 'OPEN_TEXT',
          variants: [],
        },
      ],
      answers: [
        {
          journeyQuestionId: q1Id,
          authorUserId: participantAId,
          selectedOptionKey: 'HONESTY',
          textResponse: '   ',
        },
        {
          journeyQuestionId: q1Id,
          authorUserId: participantBId,
          selectedOptionKey: 'UNKNOWN_OPT',
          textResponse: null,
        },
      ],
    });

    expect(payload.items[0].participantA.selectedOptionLabel).toBe('La transparence');
    expect(payload.items[0].participantA.textResponse).toBeNull();
    expect(payload.items[0].participantB.selectedOptionLabel).toBeNull();
    expect(payload.items[1].promptText).toBe('');
  });

  it('falls back to first available variant when neither target nor WITHOUT_FAITH exists', () => {
    const payload = AiPayloadMinimizer.minimize({
      tierNumber: 1,
      faithMode: 'WITHOUT_FAITH',
      participantAId,
      participantBId,
      questions: [
        {
          journeyQuestionId: q1Id,
          orderIndex: 1,
          category: 'FAITH_AND_MEANING',
          questionType: 'OPEN_TEXT',
          variants: [
            {
              faithMode: 'WITH_FAITH',
              promptText: 'Variante uniquement foi',
              options: [],
            },
          ],
        },
      ],
      answers: [],
    });

    expect(payload.items[0].promptText).toBe('Variante uniquement foi');
  });
});
