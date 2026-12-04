import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSessionHistoryQuery } from '../server/utils/sessionHistory.js';

test('accepts a valid session history date range and defaults the page', () => {
  assert.deepEqual(parseSessionHistoryQuery({ from: '2026-12-01', to: '2026-12-31' }), {
    from: '2026-12-01',
    to: '2026-12-31',
    page: 1,
    pageSize: 50,
  });
});

test('rejects invalid dates, reversed or oversized ranges, and invalid pages', () => {
  const invalidQueries = [
    { from: '2026-02-30', to: '2026-03-01' },
    { from: '2026-12-02', to: '2026-12-01' },
    { from: '2026-01-01', to: '2026-02-01' },
    { from: '2026-12-01', to: '2026-12-02', page: '0' },
    { from: '2026-12-01', to: '2026-12-02', page: '1001' },
  ];
  for (const query of invalidQueries) assert.equal(parseSessionHistoryQuery(query), null);
});
