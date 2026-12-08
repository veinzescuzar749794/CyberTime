import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import operationsRoutes from '../server/routes/operationsRoutes.js';
import profileRoutes from '../server/routes/profileRoutes.js';
import sessionRoutes from '../server/routes/sessionRoutes.js';
import { apiErrorHandler } from '../server/middleware/apiErrorHandler.js';

function createDatabase({ balance = '100.00', stationMissing = false, failOn, failQuery } = {}) {
  const calls = [];
  let connectCount = 0;
  return {
    calls,
    get connectCount() { return connectCount; },
    async query(sql, values = []) {
      calls.push({ sql, values });
      if (failQuery && sql.includes(failQuery)) throw new Error('simulated database failure with private details');
      if (sql.includes('FROM users WHERE id = $1')) {
        return {
          rows: [{
            id: '1',
            username: 'patron',
            student_id: null,
            email: 'patron@example.com',
            full_name: null,
            role: 'PATRON',
            balance,
          }],
        };
      }
      if (sql.includes('FROM sessions s')) {
        return {
          rows: [{
            id: 'session-1',
            computerId: '4',
            computerName: 'PC-04',
            ratePackageId: '2',
            rateName: '1 Hour',
            startedAt: '2026-12-01T10:00:00.000Z',
            endsAt: '2026-12-01T11:00:00.000Z',
            serverNow: '2026-12-01T10:05:00.000Z',
            remainingSeconds: 3300,
            balance,
          }],
        };
      }
      return { rows: [] };
    },
    async connect() {
      connectCount += 1;
      return {
        async query(sql, values = []) {
          calls.push({ sql, values });
          if (failOn && sql.includes(failOn)) throw new Error('simulated database failure with private details');
          if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
          if (sql.includes('FROM computers WHERE')) {
            return { rows: stationMissing ? [] : [{ id: values[0], status: 'AVAILABLE' }] };
          }
          if (sql.includes('FROM users WHERE id=$1 FOR UPDATE')) {
            return { rows: [{ id: values[0], balance, role: 'PATRON' }] };
          }
          if (sql.includes('FROM rate_packages WHERE')) {
            return { rows: [{ id: values[0], name: '1 Hour', duration_minutes: 60, price: '25.00' }] };
          }
          if (sql.includes('INSERT INTO sessions')) {
            return {
              rows: [{
                id: 'session-2',
                user_id: '1',
                pc_id: values[1],
                rate_name: '1 Hour',
                started_at: '2026-12-01T10:00:00.000Z',
                ends_at: '2026-12-01T11:00:00.000Z',
              }],
            };
          }
          if (sql.includes('SELECT balance FROM users')) return { rows: [{ balance: '75.00' }] };
          return { rows: [] };
        },
        release() {},
      };
    },
  };
}

function createTestApp(database) {
  const app = express();
  app.locals.database = database;
  app.use(express.json({ limit: '32kb' }));
  app.use((req, _res, next) => {
    const id = req.get('x-test-user-id');
    req.session = id ? { user: { id, role: req.get('x-test-user-role') } } : {};
    next();
  });
  app.use('/api/profile', profileRoutes);
  app.use('/api/sessions', sessionRoutes);
  app.use('/api/operations', operationsRoutes);
  app.get('/api/test-error', (_req, _res, next) => next(new Error('private SQL details')));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  app.use(apiErrorHandler);
  return app;
}

async function request(app, path, options = {}) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    return await fetch(`http://127.0.0.1:${address.port}${path}`, options);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

const staffHeaders = {
  'content-type': 'application/json',
  'x-test-user-id': '9',
  'x-test-user-role': 'CASHIER',
};
const patronHeaders = {
  'content-type': 'application/json',
  'x-test-user-id': '1',
  'x-test-user-role': 'PATRON',
};
const validSessionRequest = {
  userId: '1',
  packageId: '2',
};

test('starts a paid session and records the balance deduction', async () => {
  const database = createDatabase();
  const response = await request(createTestApp(database), '/api/operations/stations/4/sessions', {
    method: 'POST',
    headers: staffHeaders,
    body: JSON.stringify(validSessionRequest),
  });

  assert.equal(response.status, 201);
  assert.equal((await response.json()).balance, 75);
  assert.ok(database.calls.some(({ sql }) => sql.includes('INSERT INTO transactions')));
});

test('rejects invalid session input before opening a database connection', async () => {
  const database = createDatabase();
  const response = await request(createTestApp(database), '/api/operations/stations/not-an-id/sessions', {
    method: 'POST',
    headers: staffHeaders,
    body: JSON.stringify(validSessionRequest),
  });

  assert.equal(response.status, 400);
  assert.equal(database.connectCount, 0);
});

test('rejects unauthenticated access to session operations', async () => {
  const response = await request(createTestApp(createDatabase()), '/api/operations/floor');
  assert.equal(response.status, 401);
});

test('denies patrons access to staff operations', async () => {
  const response = await request(createTestApp(createDatabase()), '/api/operations/floor', {
    headers: { 'x-test-user-id': '1', 'x-test-user-role': 'PATRON' },
  });
  assert.equal(response.status, 403);
});

test('uses the signed-in user for profile lookup and rejects another profile ID', async () => {
  const database = createDatabase();
  const app = createTestApp(database);
  const ownProfile = await request(app, '/api/profile?userId=2', { headers: patronHeaders });
  const otherProfile = await request(app, '/api/profile/2', { headers: patronHeaders });

  assert.equal(ownProfile.status, 200);
  assert.equal((await ownProfile.json()).profile.id, '1');
  assert.deepEqual(database.calls[0].values, ['1']);
  assert.equal(otherProfile.status, 404);
});

test('returns conflict when a patron has insufficient balance', async () => {
  const response = await request(createTestApp(createDatabase({ balance: '0.00' })), '/api/operations/stations/4/sessions', {
    method: 'POST',
    headers: staffHeaders,
    body: JSON.stringify(validSessionRequest),
  });
  assert.equal(response.status, 409);
});

test('returns not found when the requested workstation does not exist', async () => {
  const response = await request(createTestApp(createDatabase({ stationMissing: true })), '/api/operations/stations/44/sessions', {
    method: 'POST',
    headers: staffHeaders,
    body: JSON.stringify(validSessionRequest),
  });
  assert.equal(response.status, 404);
});

test('rejects malformed JSON with a safe 400 response', async () => {
  const response = await request(createTestApp(createDatabase()), '/api/operations/stations/4/sessions', {
    method: 'POST',
    headers: staffHeaders,
    body: '{',
  });
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error, 'Invalid JSON request body.');
  assert.equal('stack' in body, false);
});

test('returns a consistent JSON 404 for unknown API routes', async () => {
  const response = await request(createTestApp(createDatabase()), '/api/missing');
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'API endpoint not found.' });
});

test('hides internal exception details from API responses', async () => {
  const response = await request(createTestApp(createDatabase()), '/api/test-error');
  const body = await response.json();
  assert.equal(response.status, 500);
  assert.equal(body.error, 'Unexpected server error. Please try again.');
  assert.equal(JSON.stringify(body).includes('private SQL details'), false);
});

test('handles database outage without exposing internal error details', async () => {
  const database = createDatabase({ failQuery: 'FROM sessions s' });
  const response = await request(createTestApp(database), '/api/sessions/me', {
    headers: patronHeaders,
  });
  const body = await response.json();

  assert.equal(response.status, 500);
  assert.equal(body.error, 'Unexpected server error. Please try again.');
  assert.equal(JSON.stringify(body).includes('private details'), false);
});
