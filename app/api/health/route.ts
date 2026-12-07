import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../../lib/types'
import { publicConfig } from '../../../lib/supabase/config'

export const dynamic = 'force-dynamic'

export async function GET() {
  let ok = false
  try {
    const { url, key } = publicConfig()
    const db = createClient<Database>(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: (input, init) =>
          fetch(input, { ...init, cache: 'no-store' }),
      },
    })
    const { error } = await db
      .from('products')
      .select('sku_code')
      .eq('is_active', true)
      .limit(1)
      .abortSignal(AbortSignal.timeout(6000))
    ok = !error
  } catch {
    ok = false
  }
  return Response.json(
    { ok },
    {
      status: ok ? 200 : 503,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    }
  )
}