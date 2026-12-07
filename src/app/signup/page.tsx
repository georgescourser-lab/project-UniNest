import { Suspense } from 'react';
import AuthCard from '@/components/AuthCard';
import AuthShell from '@/components/AuthShell';

export const metadata = {
  title: 'Sign up - UniNest',
  description: 'Create your UniNest account to search, save, and tour student accommodations.',
};

export default function SignupPage() {
  return (
    <AuthShell
      title={
        <>
          Start your
          <br /> <span className="serif-it accent">search</span>
          <br /> today.
        </>
      }
    >
      <Suspense fallback={<div className="spinner" aria-label="Loading" />}>
        <AuthCard initialTab="signup" />
      </Suspense>
    </AuthShell>
  );
}
