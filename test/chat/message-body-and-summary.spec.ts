import { InvalidMessageBodyError } from '../../src/modules/chat/domain/errors/chat.errors';
import { PartnerSummaryPolicy } from '../../src/modules/chat/domain/policies/partner-summary.policy';
import { MessageBody } from '../../src/modules/chat/domain/value-objects/message-body.vo';
import { isValidUuidV4, normalizeUuid } from '../../src/modules/chat/domain/value-objects/uuid.vo';

describe('MessageBody, PartnerSummaryPolicy & UUID VO (unit)', () => {
  describe('MessageBody', () => {
    it('trims valid body and accepts 1..2000 characters', () => {
      const body = MessageBody.create('  Bonjour Sarah !  ');
      expect(body.value).toBe('Bonjour Sarah !');

      const maxBody = MessageBody.create('a'.repeat(2000));
      expect(maxBody.value).toHaveLength(2000);
    });

    it('rejects non-string, empty, whitespace-only, or >2000 char bodies', () => {
      expect(() => MessageBody.create(null as unknown as string)).toThrow(InvalidMessageBodyError);
      expect(() => MessageBody.create('')).toThrow(InvalidMessageBodyError);
      expect(() => MessageBody.create('   \n\t  ')).toThrow(InvalidMessageBodyError);
      expect(() => MessageBody.create('a'.repeat(2001))).toThrow(InvalidMessageBodyError);
    });
  });

  describe('PartnerSummaryPolicy', () => {
    it('calculates exact UTC age before and after birthday', () => {
      const nowUtc = new Date('2026-11-28T12:00:00.000Z');
      expect(
        PartnerSummaryPolicy.calculateAgeInYearsUtc(new Date('1996-11-28T00:00:00.000Z'), nowUtc),
      ).toBe(30);
      expect(
        PartnerSummaryPolicy.calculateAgeInYearsUtc(new Date('1996-11-29T00:00:00.000Z'), nowUtc),
      ).toBe(29);
      expect(
        PartnerSummaryPolicy.calculateAgeInYearsUtc(new Date('1996-12-01T00:00:00.000Z'), nowUtc),
      ).toBe(29);
    });

    it('computes rounded Haversine distance or null when coordinates are missing', () => {
      expect(PartnerSummaryPolicy.computeRoundedDistanceKm(null, null)).toBeNull();
      expect(
        PartnerSummaryPolicy.computeRoundedDistanceKm(
          { latitude: 48.8566, longitude: 2.3522 },
          { latitude: null, longitude: 4.8357 },
        ),
      ).toBeNull();

      const paris = { latitude: 48.8566, longitude: 2.3522 };
      const lyon = { latitude: 45.764, longitude: 4.8357 };
      const dist = PartnerSummaryPolicy.computeRoundedDistanceKm(paris, lyon);
      expect(dist).toBeGreaterThan(380);
      expect(dist).toBeLessThan(400);
      expect(PartnerSummaryPolicy.computeRoundedDistanceKm(paris, paris)).toBe(0);
    });
  });

  describe('UUID helpers', () => {
    it('normalizes and validates UUID v4 strings', () => {
      const raw = ' 11111111-1111-4111-8111-111111111111 ';
      expect(normalizeUuid(raw)).toBe('11111111-1111-4111-8111-111111111111');
      expect(isValidUuidV4(raw.toUpperCase())).toBe(true);
      expect(isValidUuidV4('not-a-uuid')).toBe(false);
    });
  });
});
