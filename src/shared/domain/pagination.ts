export interface PagePaginationQuery {
  page: number;
  limit: number;
}

export interface PagePaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function normalizePagePagination(
  page?: number,
  limit?: number,
  maxLimit = 50,
): PagePaginationQuery {
  const safePage = Math.max(1, Math.floor(page ?? 1));
  const safeLimit = Math.min(maxLimit, Math.max(1, Math.floor(limit ?? 20)));
  return { page: safePage, limit: safeLimit };
}

export function buildPagePaginationMeta(
  page: number,
  limit: number,
  total: number,
): PagePaginationMeta {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
  };
}

export interface CursorPaginationQuery {
  cursor?: string;
  limit: number;
}

export interface CursorPaginationMeta {
  nextCursor: string | null;
  hasMore: boolean;
}
