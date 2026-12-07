import crypto from 'crypto';
import { createServiceRoleClient } from '@/utils/supabase/server';
import { normalizeUserUuid } from '@/lib/supabaseUsers';

/**
 * UniNest server session.
 *
 * The httpOnly cookie is HMAC-signed by the server and is only ever issued after the
 * identity was verified by Supabase Auth (OAuth code exchange, OTP verification, or a
 * Supabase access token checked with auth.getUser). Unsigned or tampered cookies are
 * ignored, so a user cannot make themselves someone else by editing a cookie.
 *
 * The non-httpOnly "client" cookie is a display copy for browser scripts (navbar avatar,
 * favourite hearts). The server never trusts it.
 */

export const SESSION_COOKIE_NAME = 'uninest_user_session';
export const CLIENT_COOKIE_NAME = 'uninest_user_client';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export type SessionUser = { id: string; email: string; name: string };

function getSecret(): string {
  const secret = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Set SESSION_SECRET (or SUPABASE_SERVICE_ROLE_KEY) to sign sessions.');
  return secret;
}

function hmac(body: string): string {
  return crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
}

export function signSession(user: SessionUser): string {
  const payload = { id: user.id, email: user.email, name: user.name, exp: Date.now() + SESSION_MAX_AGE * 1000 };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${body}.${hmac(body)}`;
}

export function verifySession(token?: string | null): SessionUser | null {
  if (!token) return null;
  const raw = token.includes('%') ? safeDecode(token) : token;
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;
  const body = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  let expected: string;
  try {
    expected = hmac(body);
  } catch {
    return null;
  }
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload?.id || !payload?.email) return null;
    if (typeof payload.exp === 'number' && payload.exp < Date.now()) return null;
    return { id: String(payload.id), email: String(payload.email), name: String(payload.name || '') };
  } catch {
    return null;
  }
}

function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** Display-only copy for browser scripts. Never read on the server. */
export function clientCookieValue(user: SessionUser): string {
  return encodeURIComponent(JSON.stringify({ id: user.id, email: user.email, name: user.name, createdAt: Date.now() }));
}

export function toSessionUser(u: { id: string; email?: string | null; user_metadata?: any; phone?: string | null }): SessionUser | null {
  const email = (u.email || '').trim().toLowerCase();
  if (!email && !u.phone) return null;
  const identity = email || String(u.phone);
  const name =
    u.user_metadata?.full_name || u.user_metadata?.name || u.user_metadata?.display_name || identity.split('@')[0];
  return { id: normalizeUserUuid(u.id, identity), email: identity, name };
}

/** Verify a Supabase access token (JWT) with Supabase Auth and return the user it belongs to. */
export async function verifySupabaseAccessToken(accessToken?: string | null): Promise<SessionUser | null> {
  if (!accessToken || typeof accessToken !== 'string' || accessToken.split('.').length !== 3) return null;
  try {
    const admin = createServiceRoleClient();
    const { data, error } = await admin.auth.getUser(accessToken);
    if (error || !data?.user) return null;
    return toSessionUser(data.user);
  } catch {
    return null;
  }
}

type CookieWriter = {
  set: (name: string, value: string, options?: any) => unknown;
  delete: (name: string) => unknown;
};

export function writeSessionCookies(store: CookieWriter, user: SessionUser) {
  const secure = process.env.NODE_ENV === 'production';
  store.set(SESSION_COOKIE_NAME, signSession(user), {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
  store.set(CLIENT_COOKIE_NAME, clientCookieValue(user), {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
}

export function clearSessionCookies(store: CookieWriter) {
  store.delete(SESSION_COOKIE_NAME);
  store.delete(CLIENT_COOKIE_NAME);
}
