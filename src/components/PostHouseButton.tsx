"use client";

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Lock, Plus, Shield } from './Icons';

interface PostHouseButtonProps {
  serverUserEmail?: string | null;
  serverIsVerifiedAgent?: boolean;
  verifiedAgentEmails?: string[];
}

const DEFAULT_VERIFIED_EMAILS = [
  'georgescourser@gmail.com',
  'oderocarilus@gmail.com',
];

export default function PostHouseButton({
  serverUserEmail = null,
  serverIsVerifiedAgent = false,
  verifiedAgentEmails = DEFAULT_VERIFIED_EMAILS,
}: PostHouseButtonProps) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [modalState, setModalState] = useState<'closed' | 'unauthenticated' | 'unauthorized'>('closed');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (modalState === 'closed') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setModalState('closed');
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalState]);

  const clientEmail = mounted ? user?.email : null;
  const activeEmail = (clientEmail || serverUserEmail || '').trim().toLowerCase();
  const normalizedAllowed = verifiedAgentEmails.map((e) => e.trim().toLowerCase());
  const isVerifiedAgent =
    serverIsVerifiedAgent || (mounted && Boolean(activeEmail) && normalizedAllowed.includes(activeEmail));

  const handlePostHouseClick = () => {
    if (!activeEmail) {
      setModalState('unauthenticated');
      return;
    }

    if (!isVerifiedAgent) {
      setModalState('unauthorized');
      return;
    }

    router.push('/post-property');
  };

  const handleSwitchToAgentAccount = async () => {
    setModalState('closed');
    await logout();
    router.push('/login?next=/post-property');
  };

  return (
    <>
      <button type="button" onClick={handlePostHouseClick} className="btn btn-primary" data-magnetic>
        <Plus size={16} />
        <span>Post house</span>
        {isVerifiedAgent && (
          <span className="badge" style={{ background: 'oklch(1 0 0 / 0.2)', color: '#fff', borderColor: 'transparent', marginRight: '-0.4rem' }}>
            Verified agent ✓
          </span>
        )}
      </button>

      {modalState !== 'closed' && (
        <div className="modal-overlay" onClick={() => setModalState('closed')} role="dialog" aria-modal="true" aria-labelledby="post-house-modal-title">
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setModalState('closed')} aria-label="Close">
              &times;
            </button>

            {modalState === 'unauthenticated' ? (
              <>
                <div className="modal-icon"><Shield size={28} /></div>
                <span className="eyebrow">Agents only</span>
                <h3 id="post-house-modal-title" style={{ marginTop: '0.75rem' }}>Verified agent sign-in required</h3>
                <p>
                  Only <strong>verified UniNest agents</strong> are permitted to post vacant houses on the platform. Please log in with your authorized agent account to continue.
                </p>
                <div className="modal-actions">
                  <Link href="/login?next=/post-property" className="btn btn-primary">
                    Log in as verified agent
                  </Link>
                  <button type="button" onClick={() => setModalState('closed')} className="btn btn-secondary">
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="modal-icon warn"><Lock size={28} /></div>
                <span className="eyebrow">Agents only</span>
                <h3 id="post-house-modal-title" style={{ marginTop: '0.75rem' }}>Verified agents only</h3>
                <p>
                  To protect students from unverified listings and rental scams, <strong>only verified UniNest agents</strong> are allowed to post vacant houses.
                </p>
                <div className="alert alert-error" style={{ marginTop: '1.25rem', flexDirection: 'column', gap: '0.2rem' }}>
                  <span>Signed in as <strong>{activeEmail}</strong></span>
                  <span style={{ fontSize: '0.82rem' }}>This account is not registered as a verified campus agent.</span>
                </div>
                <div className="modal-actions">
                  <button type="button" onClick={handleSwitchToAgentAccount} className="btn btn-primary">
                    Switch to agent account
                  </button>
                  <Link href="/agents" onClick={() => setModalState('closed')} className="btn btn-secondary">
                    Contact an agent
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
