import crypto from 'crypto';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';

const VERIFIED_AGENT_EMAILS = [
  'georgescourser@gmail.com',
  'oderocarilus@gmail.com',
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Generates a deterministic RFC-4122 v4-formatted UUID from an email address
 * so fallback/OAuth users always have a valid Postgres UUID.
 */
export function deterministicUuidFromEmail(rawEmail: string): string {
  const clean = rawEmail.trim().toLowerCase();
  const hash = crypto.createHash('sha256').update(`uninest-user:${clean}`).digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function normalizeUserUuid(id: string | undefined, email: string): string {
  if (id && UUID_REGEX.test(id.trim())) {
    return id.trim().toLowerCase();
  }
  return deterministicUuidFromEmail(email);
}

/**
 * Records a signed-in user in public.users (Supabase Table Editor → users).
 *
 * Only call this for an identity Supabase Auth has already verified (OAuth code exchange,
 * OTP verification, or a checked access token). It never creates Auth users or sets
 * passwords: Supabase creates the Auth user itself during Google / email-code sign-in.
 */
export async function ensureUserInSupabase(user: {
  id?: string;
  email: string;
  name?: string;
}): Promise<{
  id: string;
  email: string;
  name: string;
  synced: boolean;
  authSynced: boolean;
  tableSynced: boolean;
}> {
  const cleanEmail = (user.email || '').trim().toLowerCase();
  const displayName = (user.name || '').trim() || cleanEmail.split('@')[0] || 'Student';
  const resolvedId = normalizeUserUuid(user.id, cleanEmail);
  const result = { id: resolvedId, email: cleanEmail, name: displayName, synced: false, authSynced: true, tableSynced: false };
  if (!cleanEmail.includes('@')) return result;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !serviceRoleKey) return result;

  try {
    const admin = createSupabaseClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error } = await admin.from('users').upsert(
      {
        id: resolvedId,
        email: cleanEmail,
        full_name: displayName,
        role: VERIFIED_AGENT_EMAILS.includes(cleanEmail) ? 'agent' : 'student',
        last_sign_in_at: new Date().toISOString(),
      },
      { onConflict: 'email' }
    );
    result.tableSynced = !error;
    result.synced = !error;
  } catch {}
  return result;
}
