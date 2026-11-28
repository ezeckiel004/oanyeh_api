import { QuestionVariantRecord } from '../../src/modules/journey/domain/entities/journey-types';
import {
  FaithParticipantState,
  JourneyFaithModePolicy,
} from '../../src/modules/journey/domain/policies/journey-faith-mode.policy';

describe('JourneyFaithModePolicy (R3)', () => {
  const withFaithAndConsent: FaithParticipantState = {
    faithPreference: 'WITH_FAITH',
    hasActiveFaithConsent: true,
  };

  const withFaithNoConsent: FaithParticipantState = {
    faithPreference: 'WITH_FAITH',
    hasActiveFaithConsent: false,
  };

  const withoutFaithNoConsent: FaithParticipantState = {
    faithPreference: 'WITHOUT_FAITH',
    hasActiveFaithConsent: false,
  };

  const withoutFaithWithConsent: FaithParticipantState = {
    faithPreference: 'WITHOUT_FAITH',
    hasActiveFaithConsent: true,
  };

  describe('resolveFaithMode', () => {
    it('returns WITH_FAITH when both participants have WITH_FAITH and active consent', () => {
      expect(
        JourneyFaithModePolicy.resolveFaithMode(withFaithAndConsent, withFaithAndConsent),
      ).toBe('WITH_FAITH');
    });

    it('returns WITHOUT_FAITH when one participant has WITHOUT_FAITH', () => {
      expect(
        JourneyFaithModePolicy.resolveFaithMode(withFaithAndConsent, withoutFaithNoConsent),
      ).toBe('WITHOUT_FAITH');
      expect(
        JourneyFaithModePolicy.resolveFaithMode(withFaithAndConsent, withoutFaithWithConsent),
      ).toBe('WITHOUT_FAITH');
    });

    it('returns WITHOUT_FAITH when one participant lacks active SENSITIVE_DATA_FAITH_AND_VALUES consent', () => {
      expect(JourneyFaithModePolicy.resolveFaithMode(withFaithAndConsent, withFaithNoConsent)).toBe(
        'WITHOUT_FAITH',
      );
      expect(JourneyFaithModePolicy.resolveFaithMode(withFaithNoConsent, withFaithNoConsent)).toBe(
        'WITHOUT_FAITH',
      );
    });

    it('returns WITHOUT_FAITH when a participant state is missing', () => {
      expect(JourneyFaithModePolicy.resolveFaithMode(withFaithAndConsent, null)).toBe(
        'WITHOUT_FAITH',
      );
      expect(JourneyFaithModePolicy.resolveFaithMode(undefined, withFaithAndConsent)).toBe(
        'WITHOUT_FAITH',
      );
    });
  });

  describe('resolveEffectiveTierFaithMode', () => {
    it('returns WITHOUT_FAITH immediately if journey faithMode is WITHOUT_FAITH', () => {
      expect(
        JourneyFaithModePolicy.resolveEffectiveTierFaithMode(
          'WITHOUT_FAITH',
          'IN_PROGRESS',
          withFaithAndConsent,
          withFaithAndConsent,
        ),
      ).toBe('WITHOUT_FAITH');
    });

    it('preserves WITH_FAITH for already COMPLETED tiers even if consent was later revoked', () => {
      expect(
        JourneyFaithModePolicy.resolveEffectiveTierFaithMode(
          'WITH_FAITH',
          'COMPLETED',
          withFaithAndConsent,
          withFaithNoConsent,
        ),
      ).toBe('WITH_FAITH');
    });

    it('falls back to WITHOUT_FAITH on IN_PROGRESS or LOCKED tiers when consent is revoked (INV-R3-03)', () => {
      expect(
        JourneyFaithModePolicy.resolveEffectiveTierFaithMode(
          'WITH_FAITH',
          'IN_PROGRESS',
          withFaithAndConsent,
          withFaithNoConsent,
        ),
      ).toBe('WITHOUT_FAITH');

      expect(
        JourneyFaithModePolicy.resolveEffectiveTierFaithMode(
          'WITH_FAITH',
          'LOCKED',
          withFaithAndConsent,
          withoutFaithNoConsent,
        ),
      ).toBe('WITHOUT_FAITH');
    });

    it('keeps WITH_FAITH on IN_PROGRESS tier when both still consent', () => {
      expect(
        JourneyFaithModePolicy.resolveEffectiveTierFaithMode(
          'WITH_FAITH',
          'IN_PROGRESS',
          withFaithAndConsent,
          withFaithAndConsent,
        ),
      ).toBe('WITH_FAITH');
    });
  });

  describe('selectVariant', () => {
    const withFaithVariant: QuestionVariantRecord = {
      id: 'v-faith',
      faithMode: 'WITH_FAITH',
      promptText: 'Prompt foi',
      helperText: 'Aide foi',
      options: [{ optionKey: 'A', label: 'Option A foi', orderIndex: 1 }],
    };

    const withoutFaithVariant: QuestionVariantRecord = {
      id: 'v-nofaith',
      faithMode: 'WITHOUT_FAITH',
      promptText: 'Prompt sans foi',
      helperText: null,
      options: [{ optionKey: 'A', label: 'Option A sans foi', orderIndex: 1 }],
    };

    it('selects matching faith variant when available', () => {
      expect(
        JourneyFaithModePolicy.selectVariant([withFaithVariant, withoutFaithVariant], 'WITH_FAITH'),
      ).toEqual(withFaithVariant);
      expect(
        JourneyFaithModePolicy.selectVariant(
          [withFaithVariant, withoutFaithVariant],
          'WITHOUT_FAITH',
        ),
      ).toEqual(withoutFaithVariant);
    });

    it('falls back to WITHOUT_FAITH variant if preferred variant is absent', () => {
      expect(JourneyFaithModePolicy.selectVariant([withoutFaithVariant], 'WITH_FAITH')).toEqual(
        withoutFaithVariant,
      );
    });

    it('falls back to first available variant if WITHOUT_FAITH is absent', () => {
      expect(JourneyFaithModePolicy.selectVariant([withFaithVariant], 'WITHOUT_FAITH')).toEqual(
        withFaithVariant,
      );
    });

    it('throws if variants array is empty', () => {
      expect(() => JourneyFaithModePolicy.selectVariant([], 'WITHOUT_FAITH')).toThrow();
    });
  });
});
