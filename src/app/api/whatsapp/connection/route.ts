// src/app/api/whatsapp/connection/route.ts
//
// Tells the browser whether this account has a WhatsApp number connected,
// WITHOUT sending the access token to the browser. The status pill and the
// inbox used to read whatsapp_config directly (including the token column)
// from the client; Meta's review expects that credentials never reach the
// browser, so the read now happens here, on the server, and only a yes/no
// leaves it.

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data, error } = await supabase
    .from('whatsapp_config')
    .select('status, phone_number_id, access_token')
    .eq('user_id', user.id)
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: 'unavailable' }, { status: 500 })
  }

  return NextResponse.json(
    {
      exists: !!data,
      status: data?.status ?? null,
      phone_number_id: data?.phone_number_id ?? null,
      has_token: !!data?.access_token,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
