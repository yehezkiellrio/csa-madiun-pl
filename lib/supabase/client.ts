'use client'
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '../types'
import { publicConfig } from './config'

export function createClient<DB = Database>() {
  const { url, key } = publicConfig()
  return createBrowserClient<DB>(url, key)
}
