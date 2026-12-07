'use server'

import { createClient } from '@/utils/supabase/server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ensureUserInSupabase, normalizeUserUuid } from '@/lib/supabaseUsers'
import {
  SESSION_COOKIE_NAME,
  type SessionUser,
  clearSessionCookies,
  toSessionUser,
  verifySession,
  verifySupabaseAccessToken,
  writeSessionCookies,
} from '@/lib/session'

const VERIFIED_AGENT_EMAILS = [
  'georgescourser@gmail.com',
  'oderocarilus@gmail.com',
]

export async function isVerifiedAgentEmail(email?: string | null): Promise<boolean> {
  if (!email) return false
  return VERIFIED_AGENT_EMAILS.includes(email.trim().toLowerCase())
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
  } catch (err) {
    console.error('Failed to set session cookie:', err)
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
  await setSessionCookie(verified)
  return { success: true, user: verified }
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

export async function exchangeOAuthCodeOnServer(code: string) {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      return { error: error.message }
    }
    if (data?.user) {
      const userPayload = {
        id: data.user.id,
        email: data.user.email || '',
        name:
          data.user.user_metadata?.full_name ||
          data.user.user_metadata?.name ||
          data.user.email?.split('@')[0] ||
          'Student',
      }
      await setSessionCookie(userPayload)
      return { success: true, user: userPayload }
    }
    return { error: 'No user returned from OAuth code exchange.' }
  } catch (err: any) {
    return { error: err?.message || 'Server OAuth code exchange failed.' }
  }
}

export async function logout() {
  try {
    const supabase = await createClient()
    await supabase.auth.signOut()
  } catch (e) {}

  await clearSessionCookie()
  redirect('/login')
}

export async function sendMagicLinkAction(email: string, origin: string, next: string) {
  const supabase = await createClient()
  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(next)}`

  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: {
      emailRedirectTo: redirectTo,
      shouldCreateUser: true,
    },
  })

  if (error) {
    return { error: error.message }
  }

  return { success: true }
}

export async function sendEmailOtpAction(userEmail: string) {
  const cleanEmail = userEmail.trim().toLowerCase()
  const supabase = await createClient()

  // 1. Send the 6-digit OTP to any email (including custom @uni-nest.app email)
  const { data, error } = await supabase.auth.signInWithOtp({
    email: cleanEmail,
    options: {
      shouldCreateUser: true,
    },
  })

  if (error) {
    return { error: error.message }
  }

  return { success: true, data }
}

export async function verifyEmailOtpAction(
  userEmail: string,
  sixDigitCode: string,
  otpType: 'email' | 'signup' = 'email'
) {
  const cleanEmail = userEmail.trim().toLowerCase()
  const cleanToken = sixDigitCode.trim()
  const supabase = await createClient()

  // 2. Verify the 6-digit code when the user types it in
  let { data: sessionData, error: verifyError } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: otpType,
  })

  // Fallback between 'email' and 'signup' in case OTP was triggered via the other method
  if (verifyError) {
    const fallbackType = otpType === 'email' ? 'signup' : 'email'
    const fallbackRes = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: fallbackType,
    })
    if (!fallbackRes.error && fallbackRes.data) {
      sessionData = fallbackRes.data
      verifyError = null
    }
  }

  if (verifyError) {
    return { error: verifyError.message }
  }

  if (sessionData?.user) {
    await setSessionCookie({
      id: sessionData.user.id,
      email: sessionData.user.email || cleanEmail,
      name: sessionData.user.user_metadata?.full_name || cleanEmail.split('@')[0],
    })
  }

  return { success: true, session: sessionData?.session, user: sessionData?.user }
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

export async function sendPhoneOtpAction(phone: string) {
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithOtp({
    phone: phone.trim(),
  })

  if (error) {
    return { error: error.message }
  }

  return { success: true }
}

export async function verifyPhoneOtpAction(phone: string, token: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.verifyOtp({
    phone: phone.trim(),
    token: token.trim(),
    type: 'sms',
  })

  if (error) {
    return { error: error.message }
  }

  if (data?.user) {
    await setSessionCookie({
      id: data.user.id,
      email: data.user.email || phone,
      name: data.user.user_metadata?.full_name || phone
    })
  }

  return { success: true, user: data.user }
}
