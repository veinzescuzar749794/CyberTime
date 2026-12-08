import { pool } from '../db/pool.js';
import { isIP } from 'node:net';
import { isPositiveId, moneyFromCents, parseMoneyCents, parseRatePackage } from '../utils/billing.js';
import { parseSessionHistoryQuery } from '../utils/sessionHistory.js';

const databaseFor = (req) => req.app.locals.database || pool;

export async function listPackages(req, res) {
  const { rows } = await databaseFor(req).query(
    `SELECT id, name, duration_minutes, price, enabled FROM rate_packages
     WHERE ($1::boolean = false OR enabled = true)
     ORDER BY duration_minutes, name`,
    [req.session.user.role === 'PATRON'],
  );
  res.json({ packages: rows.map((row) => ({ id: row.id, name: row.name, durationMinutes: row.duration_minutes, price: Number(row.price), enabled: row.enabled })) });
}

export async function getMySession(req, res) {
  const { rows } = await databaseFor(req).query(
    `SELECT s.id, s.pc_id AS "computerId", c.pc_name AS "computerName",
            s.rate_package_id AS "ratePackageId", s.rate_name AS "rateName",
            s.started_at AS "startedAt", s.ends_at AS "endsAt", now() AS "serverNow",
            GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (s.ends_at - now()))))::int AS "remainingSeconds",
            u.balance
     FROM sessions s
     JOIN computers c ON c.id = s.pc_id
     JOIN users u ON u.id = s.user_id
     WHERE s.user_id = $1 AND s.status = 'ACTIVE'
     ORDER BY s.started_at DESC
     LIMIT 1`,
    [req.session.user.id],
  );
  const row = rows[0];
  res.json({
    session: row ? { ...row, balance: Number(row.balance) } : null,
  });
}

export async function createPackage(req, res) {
  const values = parseRatePackage(req.body);
  if (!values) return res.status(400).json({ error: 'Enter a package name, duration from 1 to 1440 minutes, and a valid price.' });
  try {
    const { rows } = await databaseFor(req).query(
      'INSERT INTO rate_packages(name, duration_minutes, price) VALUES($1,$2,$3) RETURNING id,name,duration_minutes,price,enabled',
      [values.name, values.durationMinutes, values.price],
    );
    const row = rows[0];
    res.status(201).json({ package: { id: row.id, name: row.name, durationMinutes: row.duration_minutes, price: Number(row.price), enabled: row.enabled } });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'A rate package with that name already exists.' });
    console.error('Rate package creation failed:', error);
    res.status(500).json({ error: 'Could not create rate package.' });
  }
}

export async function updatePackage(req, res) {
  if (!isPositiveId(req.params.id)) return res.status(400).json({ error: 'Invalid rate package ID.' });
  const values = parseRatePackage(req.body);
  if (!values || typeof req.body?.enabled !== 'boolean') return res.status(400).json({ error: 'Enter a valid package name, duration, price, and enabled status.' });
  try {
    const { rows } = await databaseFor(req).query(
      `UPDATE rate_packages SET name=$1,duration_minutes=$2,price=$3,enabled=$4
       WHERE id=$5 RETURNING id,name,duration_minutes,price,enabled`,
      [values.name, values.durationMinutes, values.price, req.body.enabled, req.params.id],
    );
    if (!rows[0]) return res.status(404).json({ error: 'Rate package not found.' });
    const row = rows[0];
    res.json({ package: { id: row.id, name: row.name, durationMinutes: row.duration_minutes, price: Number(row.price), enabled: row.enabled } });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'A rate package with that name already exists.' });
    console.error('Rate package update failed:', error);
    res.status(500).json({ error: 'Could not update rate package.' });
  }
}

export async function getOperationsOverview(req, res) {
  const database = databaseFor(req);
  const [stationResult, revenueResult] = await Promise.all([
    database.query(
      `SELECT c.id, c.pc_name AS "pcName", c.ip_address AS "ipAddress", c.status AS "configuredStatus",
              s.id AS "sessionId", s.user_id AS "userId", u.username,
              s.rate_name AS "rateName", s.ends_at AS "endsAt",
              GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (s.ends_at - now()))))::int AS "remainingSeconds",
              u.balance
       FROM computers c
       LEFT JOIN sessions s ON s.pc_id = c.id AND s.status = 'ACTIVE'
       LEFT JOIN users u ON u.id = s.user_id
       ORDER BY c.pc_name`,
    ),
    database.query(
      `SELECT
         COALESCE(SUM(amount) FILTER (WHERE direction='CREDIT' AND entry_type='TOP_UP' AND payment_method='CASH'), 0) AS cash_topups,
         COALESCE(SUM(amount) FILTER (WHERE direction='DEBIT'), 0) AS session_charges,
         now() AS server_now
       FROM transactions
       WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'Asia/Manila'`,
    ),
  ]);
  const stations = stationResult.rows.map((row) => ({
    ...row,
    balance: row.balance === null ? null : Number(row.balance),
    status: row.sessionId ? (row.remainingSeconds > 0 ? 'IN_USE' : 'TIME_EXPIRED') : row.configuredStatus,
  }));
  res.json({
    stations,
    serverNow: new Date(revenueResult.rows[0].server_now).toISOString(),
    revenue: {
      cashTopups: Number(revenueResult.rows[0].cash_topups),
      sessionCharges: Number(revenueResult.rows[0].session_charges),
    },
  });
}

export async function listSessionHistory(req, res) {
  const filters = parseSessionHistoryQuery(req.query);
  if (!filters) return res.status(400).json({ error: 'Choose a valid date range of up to 31 days and a valid page.' });

  const dateFilter = `started_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Manila')
                      AND started_at < (($2::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Manila')`;
  const sessionDateFilter = `s.started_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Manila')
                             AND s.started_at < (($2::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Manila')`;
  const offset = (filters.page - 1) * filters.pageSize;
  const database = databaseFor(req);
  const [countResult, historyResult] = await Promise.all([
    database.query(`SELECT COUNT(*)::int AS total FROM sessions WHERE ${dateFilter}`, [filters.from, filters.to]),
    database.query(
      `SELECT s.id, s.status, s.rate_name AS "rateName",
              s.started_at AS "startedAt", s.ended_at AS "endedAt",
              s.end_reason AS "endReason", u.username AS "patronUsername",
              c.pc_name AS "stationName", ended_by.username AS "endedBy",
              COALESCE(charges.total, 0) AS "amountCharged"
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN computers c ON c.id = s.pc_id
       LEFT JOIN users ended_by ON ended_by.id = s.ended_by
       LEFT JOIN LATERAL (
         SELECT SUM(t.amount) AS total
         FROM transactions t
         WHERE t.session_id = s.id AND t.direction = 'DEBIT'
       ) charges ON true
       WHERE ${sessionDateFilter}
       ORDER BY s.started_at DESC, s.id DESC
       LIMIT $3 OFFSET $4`,
      [filters.from, filters.to, filters.pageSize, offset],
    ),
  ]);
  res.json({
    sessions: historyResult.rows.map((row) => ({ ...row, amountCharged: Number(row.amountCharged) })),
    total: countResult.rows[0].total,
    page: filters.page,
    pageSize: filters.pageSize,
  });
}

export async function createStation(req, res) {
  const pcName = typeof req.body?.pcName === 'string' ? req.body.pcName.trim() : '';
  const ipAddress = typeof req.body?.ipAddress === 'string' ? req.body.ipAddress.trim() : '';
  if (pcName.length < 2 || pcName.length > 80 || (ipAddress && isIP(ipAddress) !== 4)) {
    return res.status(400).json({ error: 'Enter a station name and a valid optional IPv4 address.' });
  }
  try {
    const { rows } = await databaseFor(req).query(
      'INSERT INTO computers(pc_name,ip_address) VALUES($1,$2) RETURNING id,pc_name,ip_address,status',
      [pcName, ipAddress || null],
    );
    const row = rows[0];
    res.status(201).json({
      station: { id: row.id, pcName: row.pc_name, ipAddress: row.ip_address, status: row.status },
    });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'That station name or IP address is already registered.' });
    console.error('Station creation failed:', error);
    res.status(500).json({ error: 'Could not create station.' });
  }
}

export async function startSession(req, res) {
  const { stationId } = req.params;
  const { userId, packageId } = req.body || {};
  if (!isPositiveId(stationId) || !isPositiveId(String(userId ?? '')) || !isPositiveId(String(packageId ?? ''))) {
    return res.status(400).json({ error: 'Select a valid station, patron, and rate package.' });
  }

  const client = await databaseFor(req).connect();
  try {
    await client.query('BEGIN');
    const station = await client.query('SELECT id,status FROM computers WHERE id=$1 FOR UPDATE', [stationId]);
    if (!station.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Station not found.' });
    }
    if (station.rows[0].status !== 'AVAILABLE') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This station is not available for a session.' });
    }
    const patron = await client.query('SELECT id,balance,role FROM users WHERE id=$1 FOR UPDATE', [userId]);
    if (!patron.rows[0] || patron.rows[0].role !== 'PATRON') {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Patron account not found.' });
    }
    const rate = await client.query('SELECT id,name,duration_minutes,price FROM rate_packages WHERE id=$1 AND enabled=true FOR SHARE', [packageId]);
    if (!rate.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Rate package not found or is disabled.' });
    }
    if (Number(patron.rows[0].balance) < Number(rate.rows[0].price)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'The patron does not have enough balance for this package.' });
    }

    await client.query('UPDATE users SET balance=balance-$1 WHERE id=$2', [rate.rows[0].price, userId]);
    const session = await client.query(
      `INSERT INTO sessions(user_id,pc_id,rate_package_id,rate_name,ends_at)
       VALUES($1,$2,$3,$4,now()+($5::int * interval '1 minute'))
       RETURNING id,user_id,pc_id,rate_name,started_at,ends_at`,
      [userId, stationId, packageId, rate.rows[0].name, rate.rows[0].duration_minutes],
    );
    await client.query(
      `INSERT INTO transactions(user_id,amount,payment_method,created_by,direction,entry_type,session_id)
       VALUES($1,$2,'BALANCE',$3,'DEBIT','SESSION_START',$4)`,
      [userId, rate.rows[0].price, req.session.user.id, session.rows[0].id],
    );
    const updatedUser = await client.query('SELECT balance FROM users WHERE id=$1', [userId]);
    await client.query('COMMIT');
    res.status(201).json({
      session: session.rows[0],
      balance: Number(updatedUser.rows[0].balance),
    });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') return res.status(409).json({ error: 'The station or patron already has an active session.' });
    console.error('Session start failed:', error);
    res.status(500).json({ error: 'Could not start session.' });
  } finally {
    client.release();
  }
}

export async function extendMySession(req, res) {
  const { packageId } = req.body || {};
  if (!isPositiveId(String(packageId ?? ''))) return res.status(400).json({ error: 'Select a valid rate package.' });
  const userId = req.session.user.id;
  const client = await databaseFor(req).connect();
  try {
    await client.query('BEGIN');
    const activeSession = await client.query(
      "SELECT id,ends_at FROM sessions WHERE user_id=$1 AND status='ACTIVE' FOR UPDATE",
      [userId],
    );
    if (!activeSession.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'There is no active session to extend.' });
    }
    const rate = await client.query('SELECT id,name,duration_minutes,price FROM rate_packages WHERE id=$1 AND enabled=true FOR SHARE', [packageId]);
    if (!rate.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Rate package not found or is disabled.' });
    }
    const patron = await client.query('SELECT balance FROM users WHERE id=$1 FOR UPDATE', [userId]);
    if (Number(patron.rows[0].balance) < Number(rate.rows[0].price)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Not enough balance for this extension. Ask staff to top up your account.' });
    }
    await client.query('UPDATE users SET balance=balance-$1 WHERE id=$2', [rate.rows[0].price, userId]);
    const updatedSession = await client.query(
      `UPDATE sessions SET ends_at=GREATEST(ends_at,now())+($1::int * interval '1 minute'),
                           rate_package_id=$2,rate_name=$3
       WHERE id=$4
       RETURNING id,pc_id AS "computerId",rate_name AS "rateName",started_at AS "startedAt",ends_at AS "endsAt",now() AS "serverNow"`,
      [rate.rows[0].duration_minutes, packageId, rate.rows[0].name, activeSession.rows[0].id],
    );
    await client.query(
      `INSERT INTO transactions(user_id,amount,payment_method,created_by,direction,entry_type,session_id)
       VALUES($1,$2,'BALANCE',$1,'DEBIT','SESSION_EXTENSION',$3)`,
      [userId, rate.rows[0].price, activeSession.rows[0].id],
    );
    const updatedUser = await client.query('SELECT balance FROM users WHERE id=$1', [userId]);
    await client.query('COMMIT');
    res.json({ session: updatedSession.rows[0], balance: Number(updatedUser.rows[0].balance) });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Session extension failed:', error);
    res.status(500).json({ error: 'Could not extend session.' });
  } finally {
    client.release();
  }
}

export async function topUpStation(req, res) {
  const { stationId } = req.params;
  const amountCents = parseMoneyCents(req.body?.amount);
  if (!isPositiveId(stationId) || !amountCents || amountCents <= 0) return res.status(400).json({ error: 'Enter a valid cash top-up amount.' });
  const client = await databaseFor(req).connect();
  try {
    await client.query('BEGIN');
    const activeSession = await client.query(
      "SELECT user_id FROM sessions WHERE pc_id=$1 AND status='ACTIVE' FOR UPDATE",
      [stationId],
    );
    if (!activeSession.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'There is no active patron session at this station.' });
    }
    const userId = activeSession.rows[0].user_id;
    const amount = moneyFromCents(amountCents);
    const patron = await client.query(
      "UPDATE users SET balance=balance+$1 WHERE id=$2 AND role='PATRON' RETURNING id,balance",
      [amount, userId],
    );
    if (!patron.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Patron account not found.' });
    }
    await client.query(
      `INSERT INTO transactions(user_id,amount,payment_method,created_by,direction,entry_type)
       VALUES($1,$2,'CASH',$3,'CREDIT','TOP_UP')`,
      [userId, amount, req.session.user.id],
    );
    await client.query('COMMIT');
    res.json({ userId, balance: Number(patron.rows[0].balance) });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Station cash top-up failed:', error);
    res.status(500).json({ error: 'Cash top-up failed.' });
  } finally {
    client.release();
  }
}

export async function endStationSession(req, res) {
  const { stationId } = req.params;
  if (!isPositiveId(stationId)) return res.status(400).json({ error: 'Invalid station ID.' });
  const { rows } = await databaseFor(req).query(
    `UPDATE sessions SET status='ENDED',ended_at=now(),ended_by=$2,end_reason='STAFF'
     WHERE pc_id=$1 AND status='ACTIVE'
     RETURNING id,user_id,pc_id`,
    [stationId, req.session.user.id],
  );
  if (!rows[0]) return res.status(404).json({ error: 'No active session was found for this station.' });
  res.json({ session: rows[0] });
}
