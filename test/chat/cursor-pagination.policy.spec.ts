import { InvalidCursorError } from '../../src/modules/chat/domain/errors/chat.errors';
import { CursorPagination } from '../../src/modules/chat/domain/policies/cursor-pagination.policy';

describe('CursorPagination (unit)', () => {
  const MSG_1_ID = '11111111-1111-4111-8111-111111111111';
  const MSG_2_ID = '22222222-2222-4222-8222-222222222222';
  const MSG_3_ID = '33333333-3333-4333-8333-333333333333';

  describe('normalizeLimit', () => {
    it('defaults to 30 when limit is undefined', () => {
      expect(CursorPagination.normalizeLimit(undefined)).toBe(30);
    });

    it('clamps limit between 1 and 100 and floors decimals', () => {
      expect(CursorPagination.normalizeLimit(0)).toBe(1);
      expect(CursorPagination.normalizeLimit(-5)).toBe(1);
      expect(CursorPagination.normalizeLimit(15.9)).toBe(15);
      expect(CursorPagination.normalizeLimit(250)).toBe(100);
    });

    it('throws InvalidCursorError on non-finite limits', () => {
      expect(() => CursorPagination.normalizeLimit(Number.NaN)).toThrow(InvalidCursorError);
      expect(() => CursorPagination.normalizeLimit(Number.POSITIVE_INFINITY)).toThrow(
        InvalidCursorError,
      );
    });
  });

  describe('encode & decode', () => {
    it('round-trips a cursor position and normalizes uppercase UUIDs', () => {
      const createdAt = new Date('2026-11-28T10:35:12.345Z');
      const cursor = CursorPagination.encode(createdAt, MSG_1_ID.toUpperCase());
      const decoded = CursorPagination.decode(cursor);

      expect(decoded.createdAt.toISOString()).toBe('2026-11-28T10:35:12.345Z');
      expect(decoded.id).toBe(MSG_1_ID);
    });

    it('rejects malformed or tampered cursors with InvalidCursorError', () => {
      expect(() => CursorPagination.decode('')).toThrow(InvalidCursorError);
      expect(() => CursorPagination.decode('   ')).toThrow(InvalidCursorError);
      expect(() => CursorPagination.decode('not!base64url!')).toThrow(InvalidCursorError);
      expect(() =>
        CursorPagination.decode(Buffer.from('not-json', 'utf8').toString('base64url')),
      ).toThrow(InvalidCursorError);
      expect(() =>
        CursorPagination.decode(Buffer.from('null', 'utf8').toString('base64url')),
      ).toThrow(InvalidCursorError);
      expect(() =>
        CursorPagination.decode(
          Buffer.from(JSON.stringify({ t: 123, i: MSG_1_ID }), 'utf8').toString('base64url'),
        ),
      ).toThrow(InvalidCursorError);
      expect(() =>
        CursorPagination.decode(
          Buffer.from(JSON.stringify({ t: '2026-11-28T10:35:12Z', i: MSG_1_ID }), 'utf8').toString(
            'base64url',
          ),
        ),
      ).toThrow(InvalidCursorError);
      expect(() =>
        CursorPagination.decode(
          Buffer.from(
            JSON.stringify({ t: '2026-11-28T10:35:12.000Z', i: 'not-a-uuid' }),
            'utf8',
          ).toString('base64url'),
        ),
      ).toThrow(InvalidCursorError);
    });
  });

  describe('buildPage', () => {
    it('returns hasMore=false and nextCursor=null when fetched items fit within limit', () => {
      const items = [
        { id: MSG_1_ID, createdAt: new Date('2026-11-28T10:02:00.000Z') },
        { id: MSG_2_ID, createdAt: new Date('2026-11-28T10:01:00.000Z') },
      ];

      const page = CursorPagination.buildPage(items, 2);
      expect(page.items).toHaveLength(2);
      expect(page.meta).toEqual({ nextCursor: null, hasMore: false });
    });

    it('returns empty items and null cursor when no messages exist', () => {
      const page = CursorPagination.buildPage([], 30);
      expect(page.items).toEqual([]);
      expect(page.meta).toEqual({ nextCursor: null, hasMore: false });
    });

    it('slices to limit and encodes nextCursor from the last returned item when limit+1 rows are fetched', () => {
      const items = [
        { id: MSG_1_ID, createdAt: new Date('2026-11-28T10:03:00.000Z') },
        { id: MSG_2_ID, createdAt: new Date('2026-11-28T10:02:00.000Z') },
        { id: MSG_3_ID, createdAt: new Date('2026-11-28T10:01:00.000Z') },
      ];

      const page = CursorPagination.buildPage(items, 2);
      expect(page.items.map((item) => item.id)).toEqual([MSG_1_ID, MSG_2_ID]);
      expect(page.meta.hasMore).toBe(true);
      expect(page.meta.nextCursor).not.toBeNull();

      const decoded = CursorPagination.decode(page.meta.nextCursor!);
      expect(decoded.id).toBe(MSG_2_ID);
      expect(decoded.createdAt.toISOString()).toBe('2026-11-28T10:02:00.000Z');
    });
  });
});
