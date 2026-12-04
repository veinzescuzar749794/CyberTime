import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';
import { toPublicUser } from '../services/sessionService.js';
import { validPassword } from '../utils/passwordValidation.js';
import { isPositiveId, moneyFromCents, parseMoneyCents } from '../utils/billing.js';

const roles = ['PATRON', 'CASHIER', 'ADMIN'];
const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export async function createAccount(req, res) {
  const { username, studentId, email, fullName, password, initialDeposit = 0, role = 'PATRON' } = req.body || {};
  const name = typeof username === 'string' ? username.trim() : '';
  const normalizedEmail = typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null;
  const depositCents = parseMoneyCents(initialDeposit);
  if (name.length < 3 || name.length > 40 || !validPassword(password) || depositCents === null || !roles.includes(role) || (normalizedEmail && !validEmail(normalizedEmail))) {
    return res.status(400).json({ error: 'Provide a valid username, password, optional email, role, and non-negative initial deposit.' });
  }
  if (role === 'ADMIN' && req.session.user.role !== 'ADMIN') return res.status(403).json({ error: 'Only an admin can create another admin.' });
  if (role !== 'PATRON' && depositCents !== 0) return res.status(400).json({ error: 'Staff accounts cannot receive a patron balance.' });

  const client = await pool.connect();
  try {
    const deposit = moneyFromCents(depositCents);
    const passwordHash = await bcrypt.hash(password, 12);
    await client.query('BEGIN');
    const { rows } = await client.query(
      'INSERT INTO users(username, student_id, email, full_name, password_hash, role, balance) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
      [name, studentId?.trim() || null, normalizedEmail, typeof fullName === 'string' ? fullName.trim() || null : null, passwordHash, role, deposit],
    );
    const user = rows[0];
    if (deposit > 0) await client.query("INSERT INTO transactions(user_id,amount,payment_method,created_by) VALUES($1,$2,'CASH',$3)", [user.id, deposit, req.session.user.id]);
    await client.query('COMMIT');
    res.status(201).json({ user: toPublicUser(user) });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') return res.status(409).json({ error: 'That username, Student ID, or email is already registered.' });
    console.error('Staff account creation failed:', error);
    res.status(500).json({ error: 'Could not create account.' });
  } finally {
    client.release();
  }
}

export async function listAccounts(_req, res) {
  const { rows } = await pool.query('SELECT id,username,student_id,email,full_name,role,balance,created_at FROM users ORDER BY created_at DESC');
  res.json({ users: rows.map(toPublicUser) });
}

export async function recordCashTopUp(req, res) {
  if (!isPositiveId(req.params.id)) return res.status(400).json({ error: 'Invalid patron account ID.' });
  const amountCents = parseMoneyCents(req.body?.amount);
  if (!amountCents || amountCents <= 0) return res.status(400).json({ error: 'Enter a valid top-up amount greater than zero.' });
  const amount = moneyFromCents(amountCents);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query("UPDATE users SET balance=balance+$1 WHERE id=$2 AND role='PATRON' RETURNING *", [amount, req.params.id]);
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Patron account not found.' });
    }
    await client.query("INSERT INTO transactions(user_id,amount,payment_method,created_by,direction,entry_type) VALUES($1,$2,'CASH',$3,'CREDIT','TOP_UP')", [req.params.id, amount, req.session.user.id]);
    await client.query('COMMIT');
    res.json({ user: toPublicUser(result.rows[0]) });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Cash top-up failed:', error);
    res.status(500).json({ error: 'Top-up failed.' });
  } finally {
    client.release();
  }
}
