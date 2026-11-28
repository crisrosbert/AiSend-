-- ============================================================
-- 011_whatsapp_config_hardening.sql
--
-- A-08 / A-09 / A-10 / A-15 / A-20 / A-22 / A-25.
-- Idempotent; the production schema is not in the repo, so every statement
-- tolerates existing objects. Run in the Supabase SQL editor.
-- ============================================================

-- Columns the code already uses but 001 never created.
ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS meta_user_id        TEXT;
ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS two_step_pin        TEXT;
ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS business_id         UUID;
-- A-20: quality / account state written by webhook handlers.
ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS quality_rating      TEXT;
ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS messaging_limit_tier TEXT;
ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS quality_event       TEXT;
ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS quality_updated_at  TIMESTAMPTZ;
ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS account_status      TEXT;
ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS account_status_at   TIMESTAMPTZ;

-- A-10: "Disconnect WhatsApp" clears the token to NULL instead of deleting the row.
ALTER TABLE whatsapp_config ALTER COLUMN access_token DROP NOT NULL;

-- A-08 / A-22: one tenant per WhatsApp number. Guarded: if duplicates already
-- exist the index is NOT created (resolve them by hand, then re-run).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM whatsapp_config
     WHERE phone_number_id IS NOT NULL
     GROUP BY phone_number_id HAVING COUNT(*) > 1
  ) THEN
    RAISE NOTICE 'whatsapp_config has duplicate phone_number_id rows; UNIQUE index NOT created. Find them with: SELECT phone_number_id, COUNT(*) FROM whatsapp_config GROUP BY 1 HAVING COUNT(*) > 1;';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS uq_whatsapp_config_phone_number_id
      ON whatsapp_config (phone_number_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_whatsapp_config_waba_id ON whatsapp_config (waba_id);

-- ------------------------------------------------------------
-- messages: persist the reason a message failed (webhook statuses[].errors[0]).
-- ------------------------------------------------------------
ALTER TABLE messages ADD COLUMN IF NOT EXISTS error_code  INTEGER;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS error_title TEXT;

-- ------------------------------------------------------------
-- message_templates: PAUSED / FLAGGED / DISABLED are not "Rejected" (A-20).
-- Widen the status CHECK (constraint name unknown in prod, so find it).
-- ------------------------------------------------------------
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS meta_template_id TEXT;
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS status_reason    TEXT;
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS quality_score    TEXT;

DO $$
DECLARE c TEXT;
BEGIN
  IF to_regclass('public.message_templates') IS NOT NULL THEN
    FOR c IN
      SELECT conname FROM pg_constraint
       WHERE conrelid = 'public.message_templates'::regclass
         AND contype = 'c'
         AND pg_get_constraintdef(oid) ILIKE '%status%'
    LOOP
      EXECUTE format('ALTER TABLE public.message_templates DROP CONSTRAINT %I', c);
    END LOOP;
    ALTER TABLE public.message_templates
      ADD CONSTRAINT message_templates_status_check
      CHECK (status IN ('Draft','Pending','Approved','Rejected','Paused','Flagged','Disabled'));
  END IF;
END $$;
