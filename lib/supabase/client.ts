'use client'
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '../types'
import { publicConfig } from './config'

export function createClient() {
  const { url, key } = publicConfig()
  return createBrowserClient<Database>(url, key)
}
