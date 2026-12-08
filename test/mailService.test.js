import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasswordResetMailer } from '../server/services/mailService.js';

test('sends password recovery through the configured mail transport', async () => {
  let message;
  const sendPasswordResetEmail = createPasswordResetMailer({
    async sendMail(value) {
      message = value;
    },
  }, { error() {} });

  await sendPasswordResetEmail('patron@example.com', 'https://cybertime.example/reset');

  assert.equal(message.to, 'patron@example.com');
  assert.equal(message.subject, 'Reset your CyberTime password');
  assert.match(message.text, /https:\/\/cybertime\.example\/reset/);
});

test('logs and surfaces SMTP delivery failures without leaking transport details', async () => {
  const logEntries = [];
  const sendPasswordResetEmail = createPasswordResetMailer({
    async sendMail() {
      const error = new Error('Remote mail server unavailable');
      error.code = 'ECONNECTION';
      throw error;
    },
  }, { error: (...args) => logEntries.push(args) });

  await assert.rejects(
    sendPasswordResetEmail('patron@example.com', 'https://cybertime.example/reset'),
    { message: 'Password recovery email delivery failed.' },
  );
  assert.equal(logEntries.length, 1);
  assert.deepEqual(logEntries[0][1], {
    code: 'ECONNECTION',
    message: 'Remote mail server unavailable',
  });
});
