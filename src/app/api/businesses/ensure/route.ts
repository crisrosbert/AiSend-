// src/app/api/businesses/ensure/route.ts
//
// Makes sure the signed-in user owns at least one business.
//
// ── WHY THIS EXISTS ──────────────────────────────────────────────────
// The sign-up trigger only creates a profile. Nothing created a
// `businesses` row, so a brand-new account saw an empty Contacts list, no
// campaigns and no inbox, and Add / Import wrote rows with no business at
// all. This is the safety net: the dashboard calls it when the account has
// no business, and it creates the default one.
//
// Safe to call repeatedly: ensureBusiness() returns the existing business
// when there is one, and the unique index on (owner_user_id) where
// is_default means two simultaneous calls cannot create two defaults.
//
// The row is written with the service-role client because the browser
// session may not be allowed to insert into `businesses`. The owner is
// always the user from the verified session, never anything from the
// request body.

import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { ensureBusiness } from '@/lib/business/server'
import { getOrgIdForUser } from '@/lib/billing/credits'

export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('business_name, full_name')
      .eq('user_id', user.id)
      .maybeSingle()

    const name =
      (typeof user.user_metadata?.business_name === 'string' && user.user_metadata.business_name) ||
      profile?.business_name ||
      profile?.full_name ||
      'My Business'

    const orgId = await getOrgIdForUser(supabase, user.id)

    const admin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    )
    const business = await ensureBusiness(admin, user.id, { name, orgId })

    if (!business) {
      return NextResponse.json({ error: 'Could not create a business' }, { status: 500 })
    }
    return NextResponse.json({ business })
  } catch (err) {
    console.error('[businesses/ensure] failed:', err)
    return NextResponse.json({ error: 'Could not set up your business' }, { status: 500 })
  }
}
