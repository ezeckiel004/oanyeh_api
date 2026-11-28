import { CanonicalUserPair } from '../../src/modules/matching/domain/value-objects/canonical-user-pair.vo';
import { ForbiddenDomainError, ValidationDomainError } from '../../src/shared/domain/domain-error';

describe('CanonicalUserPair', () => {
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const userC = '33333333-3333-4333-8333-333333333333';

  it('orders userLowId < userHighId regardless of argument order', () => {
    const pairAB = CanonicalUserPair.create(userA, userB);
    const pairBA = CanonicalUserPair.create(userB, userA);

    expect(pairAB.userLowId).toBe(userA);
    expect(pairAB.userHighId).toBe(userB);
    expect(pairBA.userLowId).toBe(userA);
    expect(pairBA.userHighId).toBe(userB);
    expect(pairAB.equals(pairBA)).toBe(true);
  });

  it('rejects self-pairing and empty IDs', () => {
    expect(() => CanonicalUserPair.create(userA, userA)).toThrow(ValidationDomainError);
    expect(() => CanonicalUserPair.create('   ', userB)).toThrow(ValidationDomainError);
    expect(() => CanonicalUserPair.create(userA, '')).toThrow(ValidationDomainError);
  });

  it('normalizes uppercase and mixed-case UUIDs to lowercase before ordering and comparison', () => {
    const upperA = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA';
    const lowerB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const mixedA = '  Aaaaaaaa-AAAA-4aaa-8AAA-aaaaaaaaaaaa ';

    const pair = CanonicalUserPair.create(upperA, lowerB);
    expect(pair.userLowId).toBe(upperA.toLowerCase());
    expect(pair.userHighId).toBe(lowerB);
    expect(pair.contains(upperA)).toBe(true);
    expect(pair.partnerOf(upperA)).toBe(lowerB);
    expect(pair.partnerOf(lowerB.toUpperCase())).toBe(upperA.toLowerCase());
    expect(() => CanonicalUserPair.create(upperA, mixedA)).toThrow(ValidationDomainError);
  });

  it('resolves partnerOf and contains accurately', () => {
    const pair = CanonicalUserPair.create(userB, userA);

    expect(pair.contains(userA)).toBe(true);
    expect(pair.contains(userB)).toBe(true);
    expect(pair.contains(userC)).toBe(false);

    expect(pair.partnerOf(userA)).toBe(userB);
    expect(pair.partnerOf(userB)).toBe(userA);
    expect(() => pair.partnerOf(userC)).toThrow(ForbiddenDomainError);
  });
});
