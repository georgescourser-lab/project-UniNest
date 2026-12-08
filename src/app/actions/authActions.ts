'use server'

import { createClient } from '@/utils/supabase/server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ensureUserInSupabase, normalizeUserUuid } from '@/lib/supabaseUsers'
import { findAgentByEmail, SUPER_ADMIN_EMAILS } from '@/lib/access'
import {
  SESSION_COOKIE_NAME,
  type SessionUser,
  clearSessionCookies,
  toSessionUser,
  verifySession,
  verifySupabaseAccessToken,
  writeSessionCookies,
} from '@/lib/session'

export async function isVerifiedAgentEmail(email?: string | null): Promise<boolean> {
  return Boolean(await findAgentByEmail(email))
}

/** Issue the signed session. Only call after Supabase Auth has verified the identity. */
async function setSessionCookie(user: { id: string; email: string; name?: string }) {
  try {
    const cleanEmail = user.email.trim().toLowerCase()
    const sessionUser: SessionUser = {
      id: normalizeUserUuid(user.id, cleanEmail),
      email: cleanEmail,
      name: user.name || cleanEmail.split('@')[0],
    }
    await ensureUserInSupabase(sessionUser).catch(() => {})
    writeSessionCookies(await cookies(), sessionUser)
    return true
  } catch (err) {
    console.error('Failed to set session cookie:', err)
    return false
  }
}

async function clearSessionCookie() {
  try {
    clearSessionCookies(await cookies())
  } catch (err) {
    console.error('Failed to clear session cookie:', err)
  }
}

/**
 * Turn a browser-side Supabase session into a server session.
 * The access token is verified with Supabase Auth; a bare user object is not accepted.
 */
export async function syncUserSession(input: { accessToken?: string | null } & Record<string, unknown>) {
  const verified = await verifySupabaseAccessToken(input?.accessToken)
  if (!verified) return { success: false, error: 'Session could not be verified.' }
  if (!(await setSessionCookie(verified))) return { success: false, error: 'Session could not be saved.' }
  const agent = await findAgentByEmail(verified.email)
  const isSuperAdmin = Boolean(
    SUPER_ADMIN_EMAILS.includes(verified.email.toLowerCase()) || agent?.role === 'super_admin'
  )
  const role = isSuperAdmin ? ('super_admin' as const) : agent ? ('agent' as const) : ('student' as const)
  return {
    success: true,
    user: {
      ...verified,
      role,
      isVerifiedAgent: isSuperAdmin || Boolean(agent),
      isSuperAdmin,
    },
  }
}

export async function clearUserSession() {
  await clearSessionCookie()
  return { success: true }
}

export async function getCurrentUser() {
  // 1. Signed UniNest session (issued only after Supabase verified the identity)
  try {
    const cookieStore = await cookies()
    const session = verifySession(cookieStore.get(SESSION_COOKIE_NAME)?.value)
    if (session) {
      return {
        id: session.id,
        email: session.email,
        name: session.name || session.email.split('@')[0],
        user_metadata: { full_name: session.name, display_name: session.name },
      } as any
    }
  } catch {}

  // 2. Supabase SSR session cookies (verified against Supabase Auth)
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const sessionUser = toSessionUser(user)
      if (sessionUser) {
        return { ...user, id: sessionUser.id, email: sessionUser.email, name: sessionUser.name } as any
      }
    }
  } catch {}

  return null
}

export async function logout() {
  try {
    const supabase = await createClient()
    await supabase.auth.signOut()
  } catch (e) {}

  await clearSessionCookie()
  redirect('/login')
}

const GOOGLE_ONLY_ERROR = 'Only Google sign-in is enabled. Please continue with Google.'

export async function sendMagicLinkAction(_email: string, _origin: string, _next: string) {
  return { error: GOOGLE_ONLY_ERROR }
}

export async function sendEmailOtpAction(_userEmail: string) {
  return { error: GOOGLE_ONLY_ERROR }
}

export async function verifyEmailOtpAction(
  _userEmail: string,
  _sixDigitCode: string,
  _otpType: 'email' | 'signup' = 'email'
) {
  return { error: GOOGLE_ONLY_ERROR }
}

export async function getGoogleOAuthUrl(origin: string, next: string) {
  const supabase = await createClient()
  let redirectTo = 'https://www.uni-nest.app/'
  try {
    const parsed = new URL(origin)
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      const port = parsed.port || '3000'
      redirectTo = `http://127.0.0.1:${port}/auth/callback?next=${encodeURIComponent(next)}`
    }
  } catch {}

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
    },
  })

  if (error) {
    return { error: error.message }
  }

  return { url: data.url }
}

export async function sendPhoneOtpAction(_phone: string) {
  return { error: GOOGLE_ONLY_ERROR }
}

export async function verifyPhoneOtpAction(_phone: string, _token: string) {
  return { error: GOOGLE_ONLY_ERROR }
}
