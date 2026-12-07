import { createBrowserClient } from '@supabase/ssr'

/**
 * Browser Supabase client. Uses the PKCE flow and keeps the session in cookies, so the
 * server client and the proxy read the same session. /auth/callback exchanges the code
 * itself, so automatic URL detection is off.
 */
export function createClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing Supabase client env vars. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).')
  }

  return createBrowserClient(supabaseUrl, supabaseKey, { auth: { detectSessionInUrl: false } })
}
