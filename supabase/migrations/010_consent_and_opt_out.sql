-- ============================================================
-- 010_consent_and_opt_out.sql
--
-- A-04 / A-14: consent capture + ONE opt-out model.
--
-- IMPORTANT: the production schema is not in this repo (earlier changes were
-- applied outside migrations), so every statement is idempotent and safe if a
-- column/table/index already exists. Run in the Supabase SQL editor.
--
-- Adds to contacts:
--   opt_in_status   'opted_in' | 'opted_out' | 'pending' | 'unknown'
--   opt_in_source   where consent came from (csv_import, manual_add, whatsapp_reply, ...)
--   opt_in_at       when consent was recorded
--   opt_in_proof    the attestation text shown at capture time
--   opt_out_at      } both timestamps are written together by
--   opted_out_at    } src/lib/optin/consent.ts (UI reads opted_out_at)
--   opt_out_keyword the keyword that triggered the opt-out (or MANUAL)
-- ============================================================

ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opt_in_status   TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opt_in_source   TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opt_in_at       TIMESTAMPTZ;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opt_in_proof    TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opt_out_at      TIMESTAMPTZ;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opted_out_at    TIMESTAMPTZ;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opt_out_keyword TEXT;

-- Reconcile the two historical opt-out representations (A-14) so every reader
-- and sender sees the same answer. Anyone with ANY opt-out marker is opted out.
UPDATE contacts
   SET opt_in_status = 'opted_out',
       opted_out_at  = COALESCE(opted_out_at, opt_out_at),
       opt_out_at    = COALESCE(opt_out_at, opted_out_at)
 WHERE opt_in_status <> 'opted_out'
   AND (opted_out_at IS NOT NULL OR opt_out_at IS NOT NULL);

UPDATE contacts
   SET opted_out_at = COALESCE(opted_out_at, opt_out_at),
       opt_out_at   = COALESCE(opt_out_at, opted_out_at)
 WHERE opt_in_status = 'opted_out'
   AND (opted_out_at IS NULL OR opt_out_at IS NULL)
   AND (opted_out_at IS NOT NULL OR opt_out_at IS NOT NULL);

-- NOTE: existing contacts that are not opted out stay 'unknown'. They keep
-- receiving UTILITY templates but are excluded from MARKETING broadcasts until
-- the owner records consent (re-import with the consent checkbox, or add
-- individually). We deliberately do NOT back-fill 'opted_in': that would be a
-- fabricated consent record.

CREATE INDEX IF NOT EXISTS idx_contacts_user_phone ON contacts (user_id, phone);
CREATE INDEX IF NOT EXISTS idx_contacts_user_optin ON contacts (user_id, opt_in_status);

-- ------------------------------------------------------------
-- optin_events: audit trail written by src/lib/optin/manager.ts
-- (service role only; RLS on, no client policies).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS optin_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id  UUID REFERENCES contacts(id) ON DELETE SET NULL,
  phone       TEXT,
  event       TEXT NOT NULL CHECK (event IN ('opt_in', 'opt_out')),
  source      TEXT,
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_optin_events_user    ON optin_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_optin_events_contact ON optin_events (contact_id);
ALTER TABLE optin_events ENABLE ROW LEVEL SECURITY;
-- no policies: only the service role (which bypasses RLS) reads/writes it.

-- ------------------------------------------------------------
-- opt_out_log: manual opt-out / re-subscribe log written from
-- /api/contacts/opt-out with the signed-in user's session, so it needs
-- own-row policies (and nothing else).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS opt_out_log (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id  UUID REFERENCES contacts(id) ON DELETE SET NULL,
  action      TEXT NOT NULL CHECK (action IN ('opt_in', 'opt_out')),
  keyword     TEXT,
  source      TEXT,
  actor_id    UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_opt_out_log_contact ON opt_out_log (contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_opt_out_log_user    ON opt_out_log (user_id);
ALTER TABLE opt_out_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own opt_out_log"   ON opt_out_log;
DROP POLICY IF EXISTS "Users insert own opt_out_log" ON opt_out_log;
CREATE POLICY "Users read own opt_out_log"   ON opt_out_log FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own opt_out_log" ON opt_out_log FOR INSERT WITH CHECK (auth.uid() = user_id);
