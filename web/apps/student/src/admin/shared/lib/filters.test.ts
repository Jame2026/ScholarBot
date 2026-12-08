import { describe, expect, it } from 'vitest';

import {
  buildListSearchParams,
  DEFAULT_PAGE_SIZE,
  flattenSearchParams,
  feedbackListQuerySchema,
  MAX_PAGE_SIZE,
  orderListQuerySchema,
  pageRange,
  parseListQuery,
  toApiListParams,
  toSortingState,
  totalPages,
  userListQuerySchema,
} from '@admin/shared/lib/filters';

/**
 * Filter parsing is the contract between a URL and the backend query, so these
 * tests pin the parts that would silently leak or corrupt data: defaults, bounds,
 * allow-listed sort fields, and the `string | string[]` shape Next hands us.
 */
describe('parseListQuery', () => {
  it('applies the API defaults when the URL is empty', () => {
    const query = parseListQuery(userListQuerySchema, {});
    expect(query.page).toBe(1);
    expect(query.per_page).toBe(DEFAULT_PAGE_SIZE);
    expect(query.direction).toBe('desc');
    expect(query.q).toBeUndefined();
    expect(query.status).toBeUndefined();
  });

  it('coerces numeric strings and keeps a valid filter', () => {
    const query = parseListQuery(orderListQuerySchema, {
      page: '3',
      per_page: '50',
      status: 'paid',
      q: '  ord_123  ',
    });
    expect(query.page).toBe(3);
    expect(query.per_page).toBe(50);
    expect(query.status).toBe('paid');
    expect(query.q).toBe('ord_123');
  });

  it('clamps per_page to the documented maximum of 100', () => {
    const query = parseListQuery(orderListQuerySchema, { per_page: '5000' });
    expect(query.per_page).toBe(MAX_PAGE_SIZE);
  });

  it('falls back to defaults instead of throwing on a hand-edited URL', () => {
    const query = parseListQuery(orderListQuerySchema, {
      page: '-4',
      per_page: 'zero',
      status: 'not_a_status',
      direction: 'sideways',
    });
    expect(query.page).toBe(1);
    expect(query.per_page).toBe(DEFAULT_PAGE_SIZE);
    expect(query.status).toBeUndefined();
    expect(query.direction).toBe('desc');
  });

  it('only accepts allow-listed sort fields', () => {
    const valid = parseListQuery(orderListQuerySchema, { sort: 'amount_minor' });
    expect(valid.sort).toBe('amount_minor');

    const rejected = parseListQuery(orderListQuerySchema, { sort: 'user_id; DROP TABLE' });
    expect(rejected.sort).toBeUndefined();
  });

  it('uses the first value when Next supplies an array for a repeated param', () => {
    const query = parseListQuery(userListQuerySchema, { status: ['blocked', 'active'] });
    expect(query.status).toBe('blocked');
  });

  it('drops an empty search term rather than sending q=', () => {
    const query = parseListQuery(userListQuerySchema, { q: '   ' });
    expect(query.q).toBeUndefined();
  });

  it('keeps the feedback rating filter as a readable slug', () => {
    const query = parseListQuery(feedbackListQuerySchema, { rating: 'down' });
    expect(query.rating).toBe('down');
  });
});

describe('flattenSearchParams', () => {
  it('keeps only defined values', () => {
    expect(flattenSearchParams({ a: '1', b: undefined, c: ['x', 'y'] })).toEqual({
      a: '1',
      c: 'x',
    });
  });
});

describe('buildListSearchParams', () => {
  it('serialises values and drops empties', () => {
    expect(buildListSearchParams({ page: 2, per_page: 20, status: undefined, q: '' })).toBe(
      '?page=2&per_page=20',
    );
  });

  it('preserves existing params that are not overridden', () => {
    expect(buildListSearchParams({ page: 2 }, new URLSearchParams('status=paid'))).toBe(
      '?status=paid&page=2',
    );
  });

  it('returns an empty string when nothing is set', () => {
    expect(buildListSearchParams({})).toBe('');
  });
});

describe('pageRange', () => {
  it('reports a 1-based inclusive range', () => {
    expect(pageRange(2, 20, 45)).toEqual({ from: 21, to: 40 });
  });

  it('clamps the last page to the total', () => {
    expect(pageRange(3, 20, 45)).toEqual({ from: 41, to: 45 });
  });

  it('reports 0–0 for an empty result set', () => {
    expect(pageRange(1, 20, 0)).toEqual({ from: 0, to: 0 });
  });

  it('never reports a start past the total', () => {
    expect(pageRange(9, 20, 5)).toEqual({ from: 5, to: 5 });
  });
});

describe('totalPages', () => {
  it('never returns less than one page', () => {
    expect(totalPages(0, 20)).toBe(1);
  });

  it('rounds up partial pages', () => {
    expect(totalPages(41, 20)).toBe(3);
  });
});

describe('toSortingState', () => {
  it('maps sort + direction to a single TanStack sorting entry', () => {
    expect(toSortingState({ page: 1, per_page: 20, direction: 'asc', sort: 'created_at' })).toEqual([
      { id: 'created_at', desc: false },
    ]);
  });

  it('is empty when no sort is requested (server default order wins)', () => {
    expect(toSortingState({ page: 1, per_page: 20, direction: 'desc' })).toEqual([]);
  });
});

describe('toApiListParams', () => {
  it('sends exactly the parameters the admin API documents', () => {
    const query = parseListQuery(userListQuerySchema, {
      page: '2',
      per_page: '10',
      q: 'sok',
      role: 'student',
      sort: 'created_at',
      direction: 'asc',
    });
    expect(toApiListParams(query)).toEqual({
      page: 2,
      per_page: 10,
      q: 'sok',
      status: undefined,
      sort: 'created_at',
      direction: 'asc',
    });
  });
});
