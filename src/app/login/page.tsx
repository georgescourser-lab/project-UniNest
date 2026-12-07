import { Suspense } from 'react';
import AuthCard from '@/components/AuthCard';
import AuthShell from '@/components/AuthShell';

export const metadata = {
  title: 'Log in or sign up - UniNest',
  description: 'Log in or create your UniNest account to search, save, and tour student accommodations.',
};

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense fallback={<div className="spinner" aria-label="Loading" />}>
        <AuthCard initialTab="signin" />
      </Suspense>
    </AuthShell>
  );
}
