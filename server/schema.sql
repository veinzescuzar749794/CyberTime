-- Run this in the Supabase SQL Editor or with psql.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
 id BIGSERIAL PRIMARY KEY,
 username VARCHAR(40) NOT NULL UNIQUE,
 student_id VARCHAR(40) UNIQUE,
 password_hash VARCHAR(100) NOT NULL,
 role VARCHAR(16) NOT NULL CHECK (role IN ('PATRON','CASHIER','ADMIN')),
 balance NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Increment 2 profile fields (safe to apply to an existing Increment 1 database).
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(254);
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(100);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_student_id_lower_unique ON users (lower(student_id)) WHERE student_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique ON users (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS transactions (
 id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id), amount NUMERIC(12,2) NOT NULL CHECK(amount > 0),
 payment_method VARCHAR(20) NOT NULL DEFAULT 'CASH', created_by BIGINT REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
 id BIGSERIAL PRIMARY KEY,
 user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 token_hash CHAR(64) NOT NULL UNIQUE,
 expires_at TIMESTAMPTZ NOT NULL,
 used_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_reset_tokens_user_created_idx ON password_reset_tokens(user_id, created_at DESC);

-- Keep app-managed sessions available only to the backend database connection.
CREATE TABLE IF NOT EXISTS public."session" (
 sid VARCHAR NOT NULL COLLATE "default",
 sess JSON NOT NULL,
 expire TIMESTAMP(6) NOT NULL,
 CONSTRAINT session_pkey PRIMARY KEY (sid)
);
CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON public."session"(expire);

-- The Express backend uses its private PostgreSQL connection; no Supabase API
-- client role should read or modify these sensitive tables.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."session" ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
 public.users,
 public.transactions,
 public.password_reset_tokens,
 public."session"
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES ON SEQUENCE
 public.users_id_seq,
 public.transactions_id_seq,
 public.password_reset_tokens_id_seq
FROM PUBLIC, anon, authenticated;
