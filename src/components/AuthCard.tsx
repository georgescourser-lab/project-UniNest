'use client';

import React, { useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import { sendEmailOtpAction, verifyEmailOtpAction } from '@/app/actions/authActions';
import { useAuth, getValidOAuthRedirectUrl, saveNextDestination } from '@/context/AuthContext';

interface AuthCardProps {
  initialTab?: 'signin' | 'signup';
}

function friendlyAuthError(raw: string | null): string | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (raw === 'access_denied') return 'Google sign-in was cancelled. Try again, or use an email code below.';
  if (lower.includes('unable to exchange external code') || lower.includes('4/0a')) {
    return 'Google sign-in is temporarily unavailable. Use the email code option below. It takes 30 seconds.';
  }
  return raw;
}

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/search';
}

export default function AuthCard({ initialTab = 'signin' }: AuthCardProps) {
  const searchParams = useSearchParams();
  const nextParam = safeNext(searchParams.get('next'));
  const { user, isVerifiedAgent, logout, setSessionUser } = useAuth();
  const codeRef = useRef<HTMLInputElement | null>(null);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(() =>
    friendlyAuthError(searchParams.get('error_description') || searchParams.get('error'))
  );

  const handleGoogle = async () => {
    setError(null);
    setGoogleLoading(true);
    saveNextDestination(nextParam);
    try {
      const { data, error: oauthErr } = await createClient().auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: getValidOAuthRedirectUrl(window.location.origin, nextParam),
          queryParams: { prompt: 'select_account' },
        },
      });
      if (oauthErr || !data?.url) throw oauthErr || new Error('Could not reach Google.');
      window.location.href = data.url;
    } catch (err: any) {
      setError(friendlyAuthError(err?.message) || 'Could not start Google sign-in.');
      setGoogleLoading(false);
    }
  };

  const handleSendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await sendEmailOtpAction(clean).catch((err) => ({ error: err?.message as string }));
    setBusy(false);
    if ('error' in res && res.error) {
      setError(res.error);
      return;
    }
    setStep('code');
    setNotice(`We sent a 6-digit code to ${clean}. It expires in a few minutes.`);
    setTimeout(() => codeRef.current?.focus(), 50);
  };

  const handleVerifyCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const token = code.replace(/\D/g, '');
    if (token.length < 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setBusy(true);
    setError(null);
    const res: any = await verifyEmailOtpAction(email, token).catch((err) => ({ error: err?.message }));
    if (res?.error || !res?.user) {
      setBusy(false);
      setError(res?.error ? `${res.error}. Check the code or request a new one.` : 'That code did not work. Request a new one.');
      return;
    }
    const name = res.user.user_metadata?.full_name || res.user.email.split('@')[0];
    setSessionUser({ id: res.user.id, email: res.user.email, name, user_metadata: { full_name: name, display_name: name } });
    window.location.replace(nextParam);
  };

  return (
    <div className="auth-card">
      <span className="eyebrow">{initialTab === 'signup' ? 'Create account' : 'Welcome back'}</span>
      <h1 className="h2">
        {initialTab === 'signup' ? (
          <>Join Uni<span className="accent">Nest</span></>
        ) : (
          <>Sign in to Uni<span className="accent">Nest</span></>
        )}
      </h1>
      <p className="lead" style={{ marginBottom: '2rem' }}>
        Browse student housing, book verified agent viewings, and trade on the campus marketplace.
      </p>

      {user && (
        <div className="alert alert-success" style={{ flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <div>
            <strong>
              ✓ Signed in as {user.name || user.email}
              {isVerifiedAgent ? ' (Verified Agent)' : ''}
            </strong>
            <div style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>{user.email}</div>
          </div>
          <div className="row" style={{ gap: '0.5rem' }}>
            <Link href={nextParam} className="btn btn-success btn-sm">
              Continue to {nextParam === '/post-property' ? 'Post House' : 'UniNest'} →
            </Link>
            <button type="button" onClick={() => logout()} className="btn btn-secondary btn-sm">
              Sign out
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: '1.25rem' }}>
          {error}
        </div>
      )}

      <button type="button" onClick={handleGoogle} disabled={googleLoading || busy} className="google-btn">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
          <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z" />
          <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z" />
          <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.9z" />
          <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.9C3.5 21.4 7.4 24 12 24z" />
        </svg>
        {googleLoading ? 'Redirecting to Google…' : 'Continue with Google'}
      </button>

      <div className="auth-or" role="separator">
        <span>or use an email code</span>
      </div>

      {notice && step === 'code' && (
        <div className="alert alert-success" role="status" style={{ marginBottom: '1rem' }}>
          {notice}
        </div>
      )}

      {step === 'email' ? (
        <form onSubmit={handleSendCode} noValidate>
          <label className="field" htmlFor="otp-email" style={{ marginBottom: '0.9rem' }}>
            <span>Email address</span>
            <input
              id="otp-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@students.ku.ac.ke"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" className="btn btn-secondary btn-block" disabled={busy}>
            {busy ? 'Sending code…' : 'Email me a sign-in code'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyCode} noValidate>
          <label className="field" htmlFor="otp-code" style={{ marginBottom: '0.9rem' }}>
            <span>6-digit code</span>
            <input
              ref={codeRef}
              id="otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={8}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ''))}
              style={{ letterSpacing: '0.4em', fontFamily: 'var(--font-geist-mono), monospace', fontSize: '1.25rem' }}
            />
          </label>
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Checking…' : 'Verify and sign in'}
          </button>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.8rem' }}>
            <button type="button" className="text-btn" onClick={() => { setStep('email'); setCode(''); setNotice(null); }}>
              Use a different email
            </button>
            <button type="button" className="text-btn" onClick={() => handleSendCode()} disabled={busy}>
              Resend code
            </button>
          </div>
        </form>
      )}

      <div className="auth-foot">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden style={{ flex: 'none' }}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
        Verified by Google or a one-time email code. UniNest never stores passwords.
      </div>
    </div>
  );
}
