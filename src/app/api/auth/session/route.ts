import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { ensureUserInSupabase } from '@/lib/supabaseUsers';
import { findAgentByEmail, getSessionContext, SUPER_ADMIN_EMAILS } from '@/lib/access';
import { clearSessionCookies, verifySupabaseAccessToken, writeSessionCookies } from '@/lib/session';

/**
 * POST /api/auth/session  { accessToken }
 * Exchanges a browser-side Supabase session for the UniNest server session.
 * The token is verified with Supabase Auth; a user object or email alone is never trusted.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    // Legacy "pre-register this email before Google sign-in" call: nothing to do any more —
    // Supabase creates the account itself when the sign-in completes.
    if (body?.preRegisterOnly) {
      return NextResponse.json({ success: true, preRegistered: false });
    }

    const accessToken = body?.accessToken || body?.access_token || body?.session?.access_token;
    const user = await verifySupabaseAccessToken(accessToken);
    if (!user) {
      return NextResponse.json({ error: 'Sign-in could not be verified. Please sign in again.' }, { status: 401 });
    }

    await ensureUserInSupabase(user).catch(() => {});
    writeSessionCookies(await cookies(), user);
    const agent = await findAgentByEmail(user.email);
    const isSuperAdmin = Boolean(
      SUPER_ADMIN_EMAILS.includes(user.email.toLowerCase()) || agent?.role === 'super_admin'
    );
    const role = isSuperAdmin ? ('super_admin' as const) : agent ? ('agent' as const) : ('student' as const);
    return NextResponse.json({
      success: true,
      user: {
        ...user,
        role,
        isVerifiedAgent: isSuperAdmin || Boolean(agent),
        isSuperAdmin,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to sync session' }, { status: 500 });
  }
}

/** GET → the verified signed-in user (or null), for static pages to reconcile their UI. */
export async function GET() {
  const { user, role, isAgent, isSuperAdmin } = await getSessionContext().catch(() => ({
    user: null,
    agent: null,
    role: 'student' as const,
    isAgent: false,
    isSuperAdmin: false,
  }));
  return NextResponse.json(
    {
      user: user
        ? { id: user.id, email: user.email, name: user.name, role, isVerifiedAgent: isAgent, isSuperAdmin }
        : null,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function DELETE() {
  try {
    clearSessionCookies(await cookies());
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to clear session' }, { status: 500 });
  }
}
