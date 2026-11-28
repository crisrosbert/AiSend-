-- ============================================================
-- supabase/seed/reviewer-demo.sql
--
-- Seeds demo data for the Meta App Review reviewer account (A-18).
-- NO PASSWORD OR SECRET IS IN THIS FILE. Create the confirmed demo user first
-- (see reviews/REVIEWER_ACCOUNT_STEPS.md), then set demo_email below and run
-- this whole script once in the Supabase SQL editor.
--
-- What it creates for that user (all clearly fake data):
--   * 5 contacts with fake numbers +91 90000 0000x, recorded as opted in
--     (csv_import) plus one contact that has opted OUT, to show STOP handling
--   * 1 APPROVED utility message template (local row; sync/submit the real
--     one through Meta before demoing a live send)
--   * 2 conversations: one inside the 24 h window, one outside it
--     (shows the "window closed -> use a template" behaviour)
--   * organization plan = growth, active, with 500 demo wallet credits
--
-- Idempotent: re-running does not duplicate contacts/templates/conversations.
-- Depends on migrations 010-012 (consent columns).
-- ============================================================

DO $$
DECLARE
  demo_email   TEXT := 'reviewer@CHANGE-ME.example';   -- <<< EDIT THIS to the demo user's email
  uid          UUID;
  bid          UUID;
  oid          UUID;
  cid          UUID;
  conv         UUID;
  r            RECORD;
  has_business BOOLEAN;
BEGIN
  SELECT id INTO uid FROM auth.users WHERE lower(email) = lower(demo_email);
  IF uid IS NULL THEN
    RAISE EXCEPTION 'No auth user with email %. Create + confirm the demo user in Supabase Auth first.', demo_email;
  END IF;

  -- The app scopes lists by business when the column exists.
  SELECT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema='public' AND table_name='contacts' AND column_name='business_id')
    INTO has_business;
  IF has_business AND to_regclass('public.businesses') IS NOT NULL THEN
    BEGIN
      EXECUTE 'SELECT id FROM businesses WHERE user_id = $1 ORDER BY created_at LIMIT 1' INTO bid USING uid;
    EXCEPTION WHEN undefined_column THEN
      bid := NULL;
    END;
  END IF;

  -- ---------- contacts ----------
  FOR r IN
    SELECT * FROM (VALUES
      ('+919000000001', 'Demo Customer One',   'opted_in'),
      ('+919000000002', 'Demo Customer Two',   'opted_in'),
      ('+919000000003', 'Demo Customer Three', 'opted_in'),
      ('+919000000004', 'Demo Customer Four',  'opted_in'),
      ('+919000000005', 'Demo Opted-Out',      'opted_out')
    ) AS t(phone, name, consent)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM contacts WHERE user_id = uid AND phone = r.phone) THEN
      INSERT INTO contacts (user_id, phone, name, company,
                            opt_in_status, opt_in_source, opt_in_at, opt_in_proof,
                            opt_out_at, opted_out_at, opt_out_keyword)
      VALUES (uid, r.phone, r.name, 'Demo Co',
              r.consent,
              CASE WHEN r.consent = 'opted_in' THEN 'csv_import' END,
              CASE WHEN r.consent = 'opted_in' THEN NOW() END,
              CASE WHEN r.consent = 'opted_in'
                   THEN 'I confirm these contacts opted in to receive WhatsApp messages from my business' END,
              CASE WHEN r.consent = 'opted_out' THEN NOW() END,
              CASE WHEN r.consent = 'opted_out' THEN NOW() END,
              CASE WHEN r.consent = 'opted_out' THEN 'stop' END);
    END IF;
  END LOOP;
  IF has_business AND bid IS NOT NULL THEN
    EXECUTE 'UPDATE contacts SET business_id = $1 WHERE user_id = $2 AND business_id IS NULL' USING bid, uid;
  END IF;

  -- ---------- one approved utility template (local row) ----------
  IF NOT EXISTS (SELECT 1 FROM message_templates WHERE user_id = uid AND name = 'order_update_demo') THEN
    INSERT INTO message_templates (user_id, name, category, language, body_text, footer_text, status)
    VALUES (uid, 'order_update_demo', 'Utility', 'en_US',
            'Hi {{1}}, this is a demo update about your order {{2}}. Reply here if you need help.',
            'PerfChat demo', 'Approved');
  END IF;

  -- ---------- conversation A: inside the 24 h window ----------
  SELECT id INTO cid FROM contacts WHERE user_id = uid AND phone = '+919000000001';
  SELECT id INTO conv FROM conversations WHERE user_id = uid AND contact_id = cid LIMIT 1;
  IF conv IS NULL THEN
    INSERT INTO conversations (user_id, contact_id, status, last_message_text, last_message_at, unread_count)
    VALUES (uid, cid, 'open', 'Sure, we can help with that.', NOW() - INTERVAL '5 minutes', 1)
    RETURNING id INTO conv;
    INSERT INTO messages (conversation_id, sender_type, content_type, content_text, status, created_at)
    VALUES (conv, 'customer', 'text', 'Hi! Do you have this in stock?',        'delivered', NOW() - INTERVAL '20 minutes'),
           (conv, 'agent',    'text', 'Sure, we can help with that.',          'read',      NOW() - INTERVAL '5 minutes');
  END IF;

  -- ---------- conversation B: OUTSIDE the 24 h window (template only) ----------
  SELECT id INTO cid FROM contacts WHERE user_id = uid AND phone = '+919000000002';
  SELECT id INTO conv FROM conversations WHERE user_id = uid AND contact_id = cid LIMIT 1;
  IF conv IS NULL THEN
    INSERT INTO conversations (user_id, contact_id, status, last_message_text, last_message_at, unread_count)
    VALUES (uid, cid, 'open', 'Thanks, noted.', NOW() - INTERVAL '3 days', 0)
    RETURNING id INTO conv;
    INSERT INTO messages (conversation_id, sender_type, content_type, content_text, status, created_at)
    VALUES (conv, 'customer', 'text', 'Can you share the price list?', 'delivered', NOW() - INTERVAL '3 days 1 hour'),
           (conv, 'agent',    'text', 'Thanks, noted.',                'read',      NOW() - INTERVAL '3 days');
  END IF;
  IF has_business AND bid IS NOT NULL THEN
    EXECUTE 'UPDATE conversations SET business_id = $1 WHERE user_id = $2 AND business_id IS NULL' USING bid, uid;
  END IF;

  -- ---------- plan = growth, with demo wallet credits ----------
  SELECT org_id INTO oid FROM profiles WHERE user_id = uid;
  IF oid IS NOT NULL THEN
    UPDATE organizations
       SET plan_id = 'growth',
           plan_status = 'active',
           plan_renews_at = NOW() + INTERVAL '365 days',
           credit_balance = GREATEST(COALESCE(credit_balance, 0), 500)
     WHERE id = oid;
  ELSE
    RAISE NOTICE 'Profile has no org_id yet: log in once as the demo user (creates the org), then re-run this script to set the plan.';
  END IF;

  RAISE NOTICE 'Reviewer demo data ready for %', demo_email;
END $$;
