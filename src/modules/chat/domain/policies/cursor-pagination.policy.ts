import { CursorPaginationMeta } from '../../../../shared/domain/pagination';
import { InvalidCursorError } from '../errors/chat.errors';
import { isValidUuidV4, normalizeUuid } from '../value-objects/uuid.vo';

export interface CursorPosition {
  createdAt: Date;
  id: string;
}

export interface CursorPageResult<T> {
  items: T[];
  meta: CursorPaginationMeta;
}

interface EncodedCursorPayload {
  t: string;
  i: string;
}

export class CursorPagination {
  static readonly DEFAULT_LIMIT = 30;
  static readonly MIN_LIMIT = 1;
  static readonly MAX_LIMIT = 100;

  static normalizeLimit(limit?: number): number {
    if (limit === undefined || limit === null) {
      return CursorPagination.DEFAULT_LIMIT;
    }
    if (!Number.isFinite(limit)) {
      throw new InvalidCursorError();
    }
    const floored = Math.floor(limit);
    return Math.min(CursorPagination.MAX_LIMIT, Math.max(CursorPagination.MIN_LIMIT, floored));
  }

  static encode(createdAt: Date, id: string): string {
    const payload: EncodedCursorPayload = {
      t: createdAt.toISOString(),
      i: normalizeUuid(id),
    };
    return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  }

  static decode(cursor: string): CursorPosition {
    if (typeof cursor !== 'string' || cursor.trim().length === 0) {
      throw new InvalidCursorError();
    }

    const trimmed = cursor.trim();
    if (!/^[A-Za-z0-9_-]+$/.test(trimmed)) {
      throw new InvalidCursorError();
    }

    let parsed: unknown;
    try {
      const json = Buffer.from(trimmed, 'base64url').toString('utf8');
      parsed = JSON.parse(json);
    } catch {
      throw new InvalidCursorError();
    }

    if (typeof parsed !== 'object' || parsed === null) {
      throw new InvalidCursorError();
    }

    const candidate = parsed as Partial<EncodedCursorPayload>;
    if (typeof candidate.t !== 'string' || typeof candidate.i !== 'string') {
      throw new InvalidCursorError();
    }

    const createdAt = new Date(candidate.t);
    if (Number.isNaN(createdAt.getTime()) || createdAt.toISOString() !== candidate.t) {
      throw new InvalidCursorError();
    }

    const normalizedId = normalizeUuid(candidate.i);
    if (!isValidUuidV4(normalizedId)) {
      throw new InvalidCursorError();
    }

    return {
      createdAt,
      id: normalizedId,
    };
  }

  static buildPage<T extends { createdAt: Date; id: string }>(
    fetchedItems: readonly T[],
    limit: number,
  ): CursorPageResult<T> {
    const hasMore = fetchedItems.length > limit;
    const items = hasMore ? fetchedItems.slice(0, limit) : [...fetchedItems];
    const lastItem = items.length > 0 ? items[items.length - 1] : null;
    const nextCursor =
      hasMore && lastItem ? CursorPagination.encode(lastItem.createdAt, lastItem.id) : null;

    return {
      items,
      meta: {
        nextCursor,
        hasMore,
      },
    };
  }
}
