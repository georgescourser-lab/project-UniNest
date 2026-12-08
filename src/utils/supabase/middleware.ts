import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const SESSION_COOKIE_NAME = 'uninest_user_session'
const PROTECTED_ROUTES = ['/post-property', '/profile', '/favorites', '/agent', '/admin']

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

async function verifySignedSessionEdge(token?: string | null): Promise<boolean> {
  if (!token) return false
  const secret = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) return false

  let raw = token
  if (raw.includes('%')) {
    try {
      raw = decodeURIComponent(raw)
    } catch {
      return false
    }
  }

  const dot = raw.lastIndexOf('.')
  if (dot <= 0) return false
  const body = raw.slice(0, dot)
  const sig = raw.slice(dot + 1)

  try {
    const enc = new TextEncoder()
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    )
    const sigBytes = base64UrlToUint8Array(sig)
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer as ArrayBuffer,
      enc.encode(body)
    )
    if (!valid) return false

    const payloadJson = new TextDecoder().decode(base64UrlToUint8Array(body))
    const payload = JSON.parse(payloadJson)
    if (!payload?.id || !payload?.email) return false
    if (typeof payload.exp === 'number' && payload.exp < Date.now()) return false
    return true
  } catch {
    return false
  }
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const pathname = request.nextUrl.pathname
  const isProtectedRoute = PROTECTED_ROUTES.some((route) => pathname.startsWith(route))

  // Fast path: locally verify the httpOnly HMAC-signed session cookie (<0.1ms).
  // Never trust the non-httpOnly display cookie (`uninest_user_client`).
  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value
  const hasVerifiedSession = await verifySignedSessionEdge(sessionToken)

  let isAuthenticated = hasVerifiedSession

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  const hasSupabaseAuthCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith('sb-'))
  const isAuthRoute = pathname.startsWith('/auth')

  // Only perform a remote Supabase auth.getUser() round-trip when there is no valid
  // local HMAC session and the browser has Supabase SSR auth cookies (or on /auth routes).
  if (supabaseUrl && supabaseKey && ((!hasVerifiedSession && hasSupabaseAuthCookie) || isAuthRoute)) {
    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    })

    // IMPORTANT: Avoid writing any logic between createServerClient and
    // supabase.auth.getUser(). A simple mistake could make it very hard to debug
    const {
      data: { user },
    } = await supabase.auth.getUser()
    isAuthenticated = isAuthenticated || Boolean(user)
  }

  if (isProtectedRoute && !isAuthenticated) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', pathname + request.nextUrl.search)
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
