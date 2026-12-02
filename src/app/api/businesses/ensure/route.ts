// src/app/api/businesses/ensure/route.ts
//
// Makes sure the signed-in user has a workspace: an organization (billing)
// and a default business.
//
// ── WHY THIS EXISTS ──────────────────────────────────────────────────
// The sign-up trigger (handle_new_user) only creates an organization when
// the sign-up form passes a `slug`. Google sign-ins and older accounts have
// none, so they got a profile and nothing else: no organization, so wallet
// top-ups and plans failed with "No organization found", and no business,
// so Contacts, Campaigns and Inbox looked empty.
//
// This is the safety net. The dashboard calls it when the account is
// missing either one. It is safe to call repeatedly:
//   • an existing organization is returned, never duplicated;
//   • ensureBusiness() returns the existing business when there is one, and
//     the unique index on (owner_user_id) where is_default stops two
//     simultaneous calls creating two defaults.
//
// Everything is written with the service-role client because the browser
// session may not be allowed to insert these rows. The owner is always the
// user from the verified session, never anything from the request body.

import { NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'
import { createClient as createAdminClient, type SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { ensureBusiness } from '@/lib/business/server'

export const dynamic = 'force-dynamic'

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

/**
 * The user's organization id, creating it when the profile has none.
 * Returns null when there is no profile row to attach it to, or when the
 * insert fails; the caller then carries on without it.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ensureOrganization(admin: SupabaseClient<any, any, any>, userId: string, name: string) {
  const { data: profile } = await admin
    .from('profiles')
    .select('org_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (!profile) return null
  if (profile.org_id) return profile.org_id as string

  const base = slugify(name) || 'workspace'
  for (let attempt = 0; attempt < 5; attempt++) {
    // A random suffix keeps the unique slug from colliding with other tenants.
    const slug = `${base}-${randomBytes(3).toString('hex')}`
    const { data: org, error } = await admin
      .from('organizations')
      .insert({ name, slug, owner_id: userId, status: 'active' })
      .select('id')
      .single()

    if (error) {
      if (error.code === '23505') continue // slug taken, try another
      console.error('[businesses/ensure] organization insert failed:', error.code, error.message)
      return null
    }

    // Attach it only if the profile still has none. If a parallel request
    // got there first, drop ours and use theirs.
    const { data: attached } = await admin
      .from('profiles')
      .update({ org_id: org.id })
      .eq('user_id', userId)
      .is('org_id', null)
      .select('user_id')
    if (!attached || attached.length === 0) {
      await admin.from('organizations').delete().eq('id', org.id)
      const { data: again } = await admin
        .from('profiles')
        .select('org_id')
        .eq('user_id', userId)
        .maybeSingle()
      return (again?.org_id as string | null) ?? null
    }
    return org.id as string
  }
  return null
}

export async function POST() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const admin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    )

    const { data: profile } = await admin
      .from('profiles')
      .select('business_name, full_name')
      .eq('user_id', user.id)
      .maybeSingle()

    const name =
      (typeof user.user_metadata?.business_name === 'string' && user.user_metadata.business_name) ||
      profile?.business_name ||
      profile?.full_name ||
      'My Business'

    const orgId = await ensureOrganization(admin, user.id, name)
    const business = await ensureBusiness(admin, user.id, { name, orgId })

    if (!business) {
      return NextResponse.json({ error: 'Could not create a business' }, { status: 500 })
    }

    // A business made before the organization existed has no account_id.
    if (orgId) {
      await admin
        .from('businesses')
        .update({ account_id: orgId })
        .eq('owner_user_id', user.id)
        .is('account_id', null)
    }

    return NextResponse.json({ business, org_id: orgId })
  } catch (err) {
    console.error('[businesses/ensure] failed:', err)
    return NextResponse.json({ error: 'Could not set up your workspace' }, { status: 500 })
  }
}
