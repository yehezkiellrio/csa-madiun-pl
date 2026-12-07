import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { publicConfig } from './lib/supabase/config'
import type { Database } from './lib/types'

export async function proxy(request: NextRequest) {
  const { url, key } = publicConfig()
  const pending = new Headers({ 'Cache-Control': 'private, no-store' })
  let response = NextResponse.next({ request })
  const db = createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(updates, headers) {
        for (const { name, value } of updates) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of updates) response.cookies.set(name, value, options)
        for (const [key, value] of Object.entries(headers)) pending.set(key, value)
      },
    },
  })
  const { data: { user }, error } = await db.auth.getUser()
  let denial: number | undefined
  if (error || !user) denial = 401
  else {
    const admin = await db.rpc('is_catalog_admin')
    if (admin.error) denial = 503
    else if (!admin.data) denial = 403
  }
  const result = denial ? NextResponse.json({ error: 'Admin access unavailable' }, { status: denial }) : response
  if (denial) for (const cookie of response.cookies.getAll()) result.cookies.set(cookie)
  pending.forEach((value, key) => result.headers.set(key, value))
  return result
}
export const config = { matcher: ['/admin/:path*'] }
