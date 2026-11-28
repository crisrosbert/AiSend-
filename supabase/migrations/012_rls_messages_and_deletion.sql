-- ============================================================
-- 012_rls_messages_and_deletion.sql
--
-- A-16: messages INSERT policy was `WITH CHECK (true)` for EVERY role, so any
--       signed-in user could insert messages into any conversation. Drop it and
--       replace it with an ownership-checked INSERT policy. (The service role
--       bypasses RLS, so webhooks/cron are unaffected.)
-- A-15 / A-29: data_deletion_requests (used by the Meta data-deletion callback,
--       the status page and the cron) was never created in a migration.
-- Idempotent; safe if objects already exist.
-- ============================================================

-- ---------- messages ----------
DROP POLICY IF EXISTS "Service role can insert messages" ON messages;
DROP POLICY IF EXISTS "Users can insert own messages" ON messages;
CREATE POLICY "Users can insert own messages" ON messages FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM conversations
       WHERE conversations.id = messages.conversation_id
         AND conversations.user_id = auth.uid()
    )
  );
-- "Users can view own messages" (FOR ALL ... USING owner) from 001 stays and also
-- covers SELECT/UPDATE/DELETE; its USING clause doubles as the INSERT check.

-- ---------- data_deletion_requests ----------
CREATE TABLE IF NOT EXISTS data_deletion_requests (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  meta_user_id       TEXT,
  tenant_id          UUID,
  confirmation_code  TEXT NOT NULL UNIQUE,
  status             TEXT NOT NULL DEFAULT 'received'
                     CHECK (status IN ('received','processing','completed','failed','no_data')),
  requested_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at       TIMESTAMPTZ,
  deleted_counts     JSONB,
  failure_reason     TEXT
);
CREATE INDEX IF NOT EXISTS idx_data_deletion_status ON data_deletion_requests (status, requested_at);
ALTER TABLE data_deletion_requests ENABLE ROW LEVEL SECURITY;
-- Deliberately NO policies: the browser must never read this table. Only the
-- service role (callback, status page, cron) touches it.
