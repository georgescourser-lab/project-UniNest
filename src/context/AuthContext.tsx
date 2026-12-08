'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { syncUserSession, clearUserSession } from '@/app/actions/authActions'

/**
 * Client-side view of the signed-in user.
 *
 * The server session (a signed httpOnly cookie issued only after Supabase verified the
 * identity) is the source of truth. The root layout reads it and passes it in as
 * `initialUser`; the browser only ever upgrades that by handing a Supabase access token to
 * the server, which verifies it before issuing a session.
 */

export type AuthUser = {
  id: string
  email: string
  name?: string
  role?: 'agent' | 'student' | 'super_admin'
  isVerifiedAgent?: boolean
  isSuperAdmin?: boolean
  user_metadata?: {
    full_name?: string
    display_name?: string
  }
}

export const SUPER_ADMIN_EMAILS = ['georgescourser@gmail.com']
export const VERIFIED_AGENT_EMAILS = ['georgescourser@gmail.com', 'oderocarilus@gmail.com']

export function checkIsVerifiedAgent(email?: string | null): boolean {
  if (!email) return false
  return VERIFIED_AGENT_EMAILS.includes(email.trim().toLowerCase())
}

export function checkIsSuperAdmin(email?: string | null): boolean {
  if (!email) return false
  return SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase())
}

const NEXT_KEY = 'uninest_auth_next'

/**
 * OAuth redirect that matches the Supabase allowlist: http://127.0.0.1:* in local dev,
 * the site root in production (a `?code=` landing on any page is forwarded to /auth/callback).
 */
export function getValidOAuthRedirectUrl(currentOrigin: string, nextPath = '/search'): string {
  try {
    const url = new URL(currentOrigin)
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      return `http://127.0.0.1:${url.port || '3000'}/auth/callback?next=${encodeURIComponent(nextPath)}`
    }
  } catch {}
  return 'https://www.uni-nest.app/'
}

export function saveNextDestination(path: string) {
  if (typeof window === 'undefined' || !path.startsWith('/')) return
  try {
    localStorage.setItem(NEXT_KEY, path)
  } catch {}
}

export function getSavedNextDestination(fallback = '/search'): string {
  if (typeof window === 'undefined') return fallback
  try {
    const saved = localStorage.getItem(NEXT_KEY)
    if (saved && saved.startsWith('/') && !saved.startsWith('//')) {
      localStorage.removeItem(NEXT_KEY)
      return saved
    }
  } catch {}
  return fallback
}

/** Display copy of the user written by the server next to the signed session. */
export function getStoredUser(): AuthUser | null {
  if (typeof document === 'undefined') return null
  try {
    const raw = document.cookie
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith('uninest_user_client='))
    if (!raw) return null
    const parsed = JSON.parse(decodeURIComponent(raw.slice('uninest_user_client='.length)))
    if (!parsed?.id || !parsed?.email) return null
    return toAuthUser(parsed)
  } catch {
    return null
  }
}

function toAuthUser(u: {
  id: string
  email: string
  name?: string
  role?: 'agent' | 'student' | 'super_admin'
  isVerifiedAgent?: boolean
  isSuperAdmin?: boolean
}): AuthUser {
  const email = String(u.email).toLowerCase()
  const name = u.name || email.split('@')[0]
  return {
    id: u.id,
    email,
    name,
    role: u.role,
    isVerifiedAgent: u.isVerifiedAgent,
    isSuperAdmin: u.isSuperAdmin,
    user_metadata: { full_name: name, display_name: name },
  }
}

type AuthContextValue = {
  user: AuthUser | null
  isLoading: boolean
  isAuthenticated: boolean
  isVerifiedAgent: boolean
  isSuperAdmin: boolean
  role: 'student' | 'agent' | 'super_admin'
  requireAuth: (action: () => void | Promise<void>, returnUrl?: string) => Promise<boolean>
  logout: () => Promise<void>
  /** Exchange a Supabase access token for a server session and update the UI. */
  completeSignIn: (accessToken: string) => Promise<AuthUser | null>
  /** Update the UI after the server already issued a session (e.g. OTP verify). */
  setSessionUser: (u: AuthUser | null) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({
  children,
  initialUser = null,
}: {
  children: React.ReactNode
  initialUser?: AuthUser | null
}) {
  const [user, setUser] = useState<AuthUser | null>(initialUser)
  const [isLoading, setIsLoading] = useState(!initialUser)
  const router = useRouter()
  const syncingRef = useRef<{ token: string; result: Promise<AuthUser | null> } | null>(null)
  const userRef = useRef<AuthUser | null>(user)
  userRef.current = user

  const completeSignIn = useCallback((accessToken: string) => {
    if (!accessToken) return Promise.resolve(null)
    // The callback page and the auth listener can ask for the same token at once: share one result.
    if (syncingRef.current?.token === accessToken) return syncingRef.current.result
    const result = syncUserSession({ accessToken })
      .catch(() => null)
      .then((res) => {
        if (!res?.success || !res.user) {
          syncingRef.current = null
          return null
        }
        const next = toAuthUser(res.user)
        setUser(next)
        return next
      })
    syncingRef.current = { token: accessToken, result }
    return result
  }, [])

  const setSessionUser = useCallback((u: AuthUser | null) => setUser(u), [])

  useEffect(() => {
    let cancelled = false

    // Local dev: Supabase only allows http://127.0.0.1:* redirects, so keep one origin.
    if (window.location.hostname === 'localhost') {
      const port = window.location.port ? `:${window.location.port}` : ''
      window.location.replace(
        `${window.location.protocol}//127.0.0.1${port}${window.location.pathname}${window.location.search}${window.location.hash}`
      )
      return
    }

    // Production OAuth returns to the site root: forward ?code / errors to the callback page.
    if (!window.location.pathname.startsWith('/auth/callback')) {
      const params = new URLSearchParams(window.location.search)
      if (params.get('code') || params.get('error') || params.get('error_description')) {
        const next = getSavedNextDestination('/search')
        window.location.replace(`/auth/callback${window.location.search ? window.location.search + '&' : '?'}next=${encodeURIComponent(next)}${window.location.hash}`)
        return
      }
    }

    // The server didn't see a session, but the browser still has a Supabase one
    // (e.g. after the old cookie format was retired): verify it once on the server.
    const supabase = createClient()
    if (!initialUser) {
      supabase.auth
        .getSession()
        .then(async ({ data }) => {
          const token = data?.session?.access_token
          if (token && !cancelled) {
            const signedIn = await completeSignIn(token)
            if (signedIn && !cancelled) router.refresh()
          }
        })
        .catch(() => {})
        .finally(() => !cancelled && setIsLoading(false))
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.access_token && !userRef.current) {
        completeSignIn(session.access_token).then((u) => u && router.refresh())
      }
    })

    return () => {
      cancelled = true
      subscription?.unsubscribe?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const requireAuth = useCallback(
    async (actionCallback: () => void | Promise<void>, returnUrl?: string) => {
      if (!user) {
        const fallbackUrl =
          returnUrl || (typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/search')
        saveNextDestination(fallbackUrl)
        router.push(`/login?next=${encodeURIComponent(fallbackUrl)}`)
        return false
      }
      try {
        await actionCallback()
        return true
      } catch (err) {
        console.error('Error executing protected action:', err)
        return false
      }
    },
    [user, router]
  )

  const logout = useCallback(async () => {
    syncingRef.current = null
    try {
      await createClient().auth.signOut()
    } catch {}
    try {
      const win = window as any
      if (win.supabaseClient?.auth?.signOut) await win.supabaseClient.auth.signOut()
    } catch {}
    try {
      localStorage.removeItem('uninest_user')
      localStorage.removeItem(NEXT_KEY)
      Object.keys(localStorage)
        .filter((k) => k.startsWith('sb-'))
        .forEach((k) => localStorage.removeItem(k))
    } catch {}
    await clearUserSession().catch(() => {})
    setUser(null)
    router.refresh()
    router.push('/login')
  }, [router])

  const isSuperAdmin = useMemo(() => {
    if (!user) return false
    if (typeof user.isSuperAdmin === 'boolean') return user.isSuperAdmin
    if (user.role) return user.role === 'super_admin'
    return checkIsSuperAdmin(user.email)
  }, [user])

  const isVerifiedAgent = useMemo(() => {
    if (!user) return false
    if (isSuperAdmin) return true
    if (typeof user.isVerifiedAgent === 'boolean') return user.isVerifiedAgent
    if (user.role) return user.role === 'agent' || user.role === 'super_admin'
    return checkIsVerifiedAgent(user.email)
  }, [user, isSuperAdmin])

  const role: 'student' | 'agent' | 'super_admin' = isSuperAdmin
    ? 'super_admin'
    : isVerifiedAgent
      ? 'agent'
      : 'student'

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: !!user,
      isVerifiedAgent,
      isSuperAdmin,
      role,
      requireAuth,
      logout,
      completeSignIn,
      setSessionUser,
    }),
    [user, isLoading, isVerifiedAgent, isSuperAdmin, role, requireAuth, logout, completeSignIn, setSessionUser]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}
