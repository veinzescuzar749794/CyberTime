import test from 'node:test';
import assert from 'node:assert/strict';
import { apiRequest } from '../src/api/client.js';

async function requestWithUnauthorizedResponse(path) {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const events = [];
  globalThis.window = { dispatchEvent: (event) => events.push(event.type) };
  globalThis.fetch = async () => new Response(JSON.stringify({ error: 'Unauthorized.' }), {
    status: 401,
    headers: { 'content-type': 'application/json' },
  });

  try {
    await assert.rejects(apiRequest(path), /Unauthorized\./);
    return events;
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
}

test('does not show an expired-session notice for an anonymous session check', async () => {
  assert.deepEqual(await requestWithUnauthorizedResponse('/api/auth/me'), []);
});

test('shows an expired-session notice for an authenticated request that returns 401', async () => {
  assert.deepEqual(
    await requestWithUnauthorizedResponse('/api/sessions/me'),
    ['cybertime:session-expired'],
  );
});
