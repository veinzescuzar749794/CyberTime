-- Apply this in the Supabase SQL Editor or with psql. It is additive to an existing project database.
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

CREATE TABLE IF NOT EXISTS computers (
 id BIGSERIAL PRIMARY KEY,
 pc_name VARCHAR(80) NOT NULL UNIQUE,
 ip_address INET UNIQUE,
 status VARCHAR(16) NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','MAINTENANCE')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rate_packages (
 id BIGSERIAL PRIMARY KEY,
 name VARCHAR(40) NOT NULL UNIQUE,
 duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
 price NUMERIC(12,2) NOT NULL CHECK (price > 0),
 enabled BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
 id BIGSERIAL PRIMARY KEY,
 user_id BIGINT NOT NULL REFERENCES users(id),
 pc_id BIGINT NOT NULL REFERENCES computers(id),
 rate_package_id BIGINT NOT NULL REFERENCES rate_packages(id),
 rate_name VARCHAR(40) NOT NULL,
 started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 ends_at TIMESTAMPTZ NOT NULL,
 ended_at TIMESTAMPTZ,
 status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ENDED')),
 CHECK ((status = 'ACTIVE' AND ended_at IS NULL) OR (status = 'ENDED' AND ended_at IS NOT NULL))
);
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS ended_by BIGINT REFERENCES users(id);
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS end_reason VARCHAR(24);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_one_active_pc_idx ON sessions(pc_id) WHERE status='ACTIVE';
CREATE UNIQUE INDEX IF NOT EXISTS sessions_one_active_user_idx ON sessions(user_id) WHERE status='ACTIVE';
CREATE INDEX IF NOT EXISTS sessions_status_ends_at_idx ON sessions(status, ends_at);

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS direction VARCHAR(6) NOT NULL DEFAULT 'CREDIT'
 CHECK (direction IN ('CREDIT','DEBIT'));
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS entry_type VARCHAR(24) NOT NULL DEFAULT 'TOP_UP'
 CHECK (entry_type IN ('TOP_UP','SESSION_START','SESSION_EXTENSION'));
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS session_id BIGINT REFERENCES sessions(id);
CREATE INDEX IF NOT EXISTS transactions_created_direction_idx ON transactions(created_at, direction);
CREATE INDEX IF NOT EXISTS transactions_session_idx ON transactions(session_id) WHERE session_id IS NOT NULL;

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
ALTER TABLE public.computers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
 public.users,
 public.transactions,
 public.password_reset_tokens,
 public.computers,
 public.rate_packages,
 public.sessions,
 public."session"
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES ON SEQUENCE
 public.users_id_seq,
 public.transactions_id_seq,
 public.password_reset_tokens_id_seq,
 public.computers_id_seq,
 public.rate_packages_id_seq,
 public.sessions_id_seq
FROM PUBLIC, anon, authenticated;
