import test from 'node:test';
import assert from 'node:assert/strict';
import { isPositiveId, moneyFromCents, parseMoneyCents, parseRatePackage, remainingSeconds } from '../server/utils/billing.js';

test('parses valid PHP currency values to exact cents', () => {
  assert.equal(parseMoneyCents('0'), 0);
  assert.equal(parseMoneyCents('25'), 2500);
  assert.equal(parseMoneyCents('25.5'), 2550);
  assert.equal(parseMoneyCents('25.05'), 2505);
  assert.equal(parseMoneyCents(25.05), 2505);
  assert.equal(moneyFromCents(2505), '25.05');
});

test('rejects invalid or out-of-range currency values', () => {
  for (const value of ['', '-1', '1.001', '1e2', '01.00', '10000000000', 'NaN', null, undefined]) {
    assert.equal(parseMoneyCents(value), null, `expected ${String(value)} to be rejected`);
  }
});

test('accepts only positive integer record IDs', () => {
  assert.equal(isPositiveId('1'), true);
  assert.equal(isPositiveId('987654321012345678'), true);
  for (const value of ['', '0', '-1', '1.2', ' 1', '9223372036854775808', 1, null]) assert.equal(isPositiveId(value), false);
});

test('validates rate package duration and exact positive price', () => {
  assert.deepEqual(parseRatePackage({ name: ' 1 Hour ', durationMinutes: 60, price: '25.00' }), {
    name: '1 Hour',
    durationMinutes: 60,
    price: '25.00',
  });
  for (const value of [
    { name: 'x', durationMinutes: 60, price: '20' },
    { name: 'Night rate', durationMinutes: 1441, price: '20' },
    { name: '1 Hour', durationMinutes: 60.5, price: '20' },
    { name: '1 Hour', durationMinutes: 60, price: '0' },
  ]) assert.equal(parseRatePackage(value), null);
});

test('calculates a non-negative, rounded-up session countdown', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  assert.equal(remainingSeconds('2026-12-03T12:00:01.100Z', now), 2);
  assert.equal(remainingSeconds('2026-12-03T12:00:00Z', now), 0);
  assert.equal(remainingSeconds('invalid', now), 0);
});
