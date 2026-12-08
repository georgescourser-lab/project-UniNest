import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionContext } from '@/lib/access';
import { listAllUsersAndAgents } from '@/app/actions/adminActions';
import {
  listInquiries,
  listManagedProperties,
  listMarketplaceItems,
  maybeAutoPurgeSoldMedia,
} from '@/lib/cloudStore';
import AdminConsoleClient from './AdminConsoleClient';
import { Lock } from '@/components/Icons';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Super Admin Console | UniNest',
  description: 'Global platform administration for properties, marketplace, inquiries, agents, users, and storage.',
};

export default async function SuperAdminPage() {
  const { user, isSuperAdmin } = await getSessionContext();

  if (!user) {
    redirect('/login?next=/admin');
  }

  if (!isSuperAdmin) {
    return (
      <div className="container page-top" style={{ paddingBottom: '4rem' }}>
        <div className="modal" style={{ margin: '0 auto', animation: 'none', boxShadow: 'var(--shadow-2)', maxWidth: '540px' }}>
          <div className="modal-icon warn">
            <Lock size={28} />
          </div>
          <span className="eyebrow">Super Admin only</span>
          <h1 className="h2" style={{ margin: '0.75rem 0' }}>Restricted area</h1>
          <p className="muted">
            Global administration is restricted to the UniNest Super Admin account. Signed in as <strong>{user.email}</strong>.
          </p>
          <div className="modal-actions">
            <Link href="/agent" className="btn btn-primary">Agent workspace</Link>
            <Link href="/profile" className="btn btn-secondary">My profile</Link>
          </div>
        </div>
      </div>
    );
  }

  maybeAutoPurgeSoldMedia(40);

  const [{ users, agents }, properties, marketplace, inquiries] = await Promise.all([
    listAllUsersAndAgents(),
    listManagedProperties().catch(() => []),
    listMarketplaceItems(undefined, true).catch(() => []),
    listInquiries().catch(() => []),
  ]);

  return (
    <AdminConsoleClient
      adminEmail={user.email}
      initialUsers={users}
      initialAgents={agents}
      initialProperties={properties}
      initialMarketplace={marketplace}
      initialInquiries={inquiries}
    />
  );
}
