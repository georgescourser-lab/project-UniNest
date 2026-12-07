"use client";

import { useEffect, useState, Suspense, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AuthShell from '@/components/AuthShell';
import { PinMark } from '@/components/Logo';
import { createClient } from '@/utils/supabase/client';
import { exchangeOAuthCodeOnServer } from '@/app/actions/authActions';
import { getSavedNextDestination, useAuth } from '@/context/AuthContext';

// Capture the URL hash at module load, before Supabase or Strict Mode can strip it.
const INITIAL_CALLBACK_HASH = typeof window !== 'undefined' ? window.location.hash : '';

function resolveNextDestination(queryNext: string | null): string {
  if (queryNext && queryNext.startsWith('/') && !queryNext.startsWith('//')) return queryNext;
  return getSavedNextDestination('/search');
}

function friendlyError(raw: string): string {
  const lower = raw.toLowerCase();
  if (raw === 'access_denied') return 'Google sign-in was cancelled. Try again, or sign in with an email code.';
  if (lower.includes('unable to exchange external code') || lower.includes('4/0a')) {
    return 'Google could not complete the sign-in right now. Use the email code option on the sign-in page instead.';
  }
  if (lower.includes('code verifier') || lower.includes('pkce')) {
    return 'This sign-in link was opened in a different browser or expired. Please start the sign-in again.';
  }
  return raw;
}

function AuthCallbackContent() {
  const searchParams = useSearchParams();
  const { completeSignIn, setSessionUser } = useAuth();
  const handledRef = useRef(false);

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Completing your sign-in…');

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;
    const supabase = createClient();
    const next = resolveNextDestination(searchParams.get('next'));

    const succeed = (name: string) => {
      setStatus('success');
      setMessage(`Welcome, ${name}! Taking you there now…`);
      setTimeout(() => window.location.replace(next), 300);
    };
    const fail = (raw: string) => {
      setStatus('error');
      setMessage(friendlyError(raw));
    };

    (async () => {
      try {
        const hash = window.location.hash || INITIAL_CALLBACK_HASH;
        const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
        const oauthError =
          searchParams.get('error_description') || searchParams.get('error') ||
          hashParams.get('error_description') || hashParams.get('error');
        if (oauthError) return fail(oauthError);

        // 1. PKCE code: exchanged on the server, which issues the signed session.
        const code = searchParams.get('code');
        if (code) {
          const serverRes = await exchangeOAuthCodeOnServer(code).catch((e) => ({ error: e?.message as string }));
          if ('success' in serverRes && serverRes.success && serverRes.user) {
            const u = serverRes.user;
            setSessionUser({ id: u.id, email: u.email, name: u.name, user_metadata: { full_name: u.name, display_name: u.name } });
            return succeed(u.name || u.email);
          }
          // The verifier may live in browser storage instead (older sign-in started on this tab).
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (!error && data?.session?.access_token) {
            const u = await completeSignIn(data.session.access_token);
            if (u) return succeed(u.name || u.email);
          }
          return fail(('error' in serverRes && serverRes.error) || error?.message || 'Sign-in could not be completed.');
        }

        // 2. Implicit flow: #access_token=… (verified by the server before a session is issued)
        const accessToken = hashParams.get('access_token');
        if (accessToken) {
          const refreshToken = hashParams.get('refresh_token');
          if (refreshToken) await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken }).catch(() => {});
          const u = await completeSignIn(accessToken);
          if (u) return succeed(u.name || u.email);
          return fail('Your Google sign-in could not be verified. Please try again.');
        }

        // 3. A Supabase session already exists in this browser
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session?.access_token) {
          const u = await completeSignIn(sessionData.session.access_token);
          if (u) return succeed(u.name || u.email);
        }

        fail('No sign-in details were found. Please start the sign-in again.');
      } catch (err: any) {
        fail(err?.message || 'Authentication failed. Please sign in again.');
      }
    })();
  }, [searchParams, completeSignIn, setSessionUser]);

  return (
    <div className="auth-card" style={{ textAlign: 'center' }} aria-live="polite">
      <PinMark className="logo-mark" />

      {status === 'verifying' && (
        <div>
          <div className="spinner" style={{ margin: '2rem auto 1.5rem' }} />
          <span className="eyebrow no-pin keep">Step 2 of 2</span>
          <h1 className="h3" style={{ margin: '0.75rem 0 0.5rem' }}>Confirming your sign-in</h1>
          <p className="muted">{message}</p>
        </div>
      )}

      {status === 'success' && (
        <div>
          <div className="modal-icon" style={{ margin: '2rem auto 1.5rem', background: 'var(--green-soft)', color: 'var(--green)', borderRadius: '50%' }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><path d="M5 12l5 5L20 7" /></svg>
          </div>
          <h1 className="h3" style={{ marginBottom: '0.5rem' }}>You&apos;re in.</h1>
          <p className="muted">{message}</p>
        </div>
      )}

      {status === 'error' && (
        <div>
          <div className="modal-icon warn" style={{ margin: '2rem auto 1.5rem', borderRadius: '50%' }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 700 }}>!</span>
          </div>
          <h1 className="h3" style={{ marginBottom: '0.5rem' }}>Authentication notice</h1>
          <div className="alert alert-error" style={{ margin: '1rem 0 1.5rem', textAlign: 'left' }}>{message}</div>
          <Link href="/login" className="btn btn-primary">Back to sign in</Link>
        </div>
      )}
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <AuthShell
      title={
        <>
          Almost
          <br /> <span className="serif-it accent">home.</span>
        </>
      }
    >
      <Suspense fallback={<div className="spinner" aria-label="Loading authentication handler" />}>
        <AuthCallbackContent />
      </Suspense>
    </AuthShell>
  );
}
