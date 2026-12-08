import 'server-only'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import type { Database } from '../types'
import { publicConfig } from './config'

/** Read-only for Server Components; choose writable for Route Handlers and Server Actions. */
export async function createClient<DB = Database>(mode: 'readonly' | 'writable' = 'readonly') {
  const jar = await cookies()
  const { url, key } = publicConfig()
  return createServerClient<DB>(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(updates) {
        if (mode === 'writable') {
          for (const { name, value, options } of updates) jar.set(name, value, options)
        }
      },
    },
  })
}
