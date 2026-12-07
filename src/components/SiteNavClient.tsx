'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth, checkIsVerifiedAgent } from '@/context/AuthContext';

interface SiteNavClientProps {
  serverUser: {
    id: string;
    email?: string;
    name?: string;
  } | null;
  serverIsVerifiedAgent: boolean;
}

export default function SiteNavClient({
  serverUser,
  serverIsVerifiedAgent,
}: SiteNavClientProps) {
  const { user, logout } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeUser = mounted ? user || serverUser : serverUser;
  const activeEmail = activeUser?.email || '';
  const isVerifiedAgent =
    serverIsVerifiedAgent || (mounted && checkIsVerifiedAgent(activeEmail));
  const displayName =
    (activeUser as any)?.name ||
    (activeUser as any)?.user_metadata?.full_name ||
    (activeEmail ? activeEmail.split('@')[0] : 'Account');

  return (
    <div className="nav-actions">
      <a href="/marketplace.html#sell" className="nav-chip">
        + List item
      </a>

      {activeUser ? (
        <>
          {isVerifiedAgent ? (
            <>
              <Link href="/post-property" className="nav-chip">
                + Post house
              </Link>
              <a href="/marketplace.html?portal=agent" className="nav-chip">
                Agent portal
              </a>
            </>
          ) : (
            <a href="/marketplace.html#track" className="nav-chip">
              Track deal
            </a>
          )}
          <Link href="/profile" className="nav-chip" title={activeEmail}>
            <span className="nav-avatar" aria-hidden>
              {(displayName.charAt(0) || 'U').toUpperCase()}
            </span>
            <span style={{ maxWidth: '9rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>{displayName}</span>
            {isVerifiedAgent ? <span className="verified-tick" aria-label="Verified agent">✓</span> : null}
          </Link>
          <button
            type="button"
            onClick={() => logout()}
            className="btn-nav-solid"
          >
            Sign out
          </button>
        </>
      ) : (
        <Link href="/login" className="btn-nav-solid">
          Sign in with Google
        </Link>
      )}
    </div>
  );
}
