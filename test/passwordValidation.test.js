import test from 'node:test';
import assert from 'node:assert/strict';
import { validPassword } from '../server/utils/passwordValidation.js';

test('accepts passwords from 8 through 72 UTF-8 bytes', () => {
  assert.equal(validPassword('12345678'), true);
  assert.equal(validPassword('a'.repeat(72)), true);
});

test('rejects short passwords and passwords over 72 UTF-8 bytes', () => {
  assert.equal(validPassword('1234567'), false);
  assert.equal(validPassword('a'.repeat(73)), false);
  assert.equal(validPassword('é'.repeat(37)), false);
});

test('rejects non-string values', () => {
  assert.equal(validPassword(null), false);
  assert.equal(validPassword(undefined), false);
  assert.equal(validPassword(12345678), false);
});
