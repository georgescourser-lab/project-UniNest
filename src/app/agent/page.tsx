import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionContext } from '@/lib/access';
import { listInquiries, listManagedProperties, listMarketplaceItems } from '@/lib/cloudStore';
import AgentWorkspaceClient from './AgentWorkspaceClient';
import { Lock } from '@/components/Icons';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Agent Workspace | UniNest',
  description: 'Manage your student property listings, marketplace verification queue, and client viewing inquiries.',
};

export default async function AgentWorkspacePage() {
  const { user, agent, isAgent, isSuperAdmin } = await getSessionContext();

  if (!user) {
    redirect('/login?next=/agent');
  }

  if (!isAgent || !agent) {
    return (
      <div className="container page-top" style={{ paddingBottom: '4rem' }}>
        <div className="modal" style={{ margin: '0 auto', animation: 'none', boxShadow: 'var(--shadow-2)', maxWidth: '540px' }}>
          <div className="modal-icon warn">
            <Lock size={28} />
          </div>
          <span className="eyebrow">Verified agents only</span>
          <h1 className="h2" style={{ margin: '0.75rem 0' }}>Agent workspace restricted</h1>
          <p className="muted">
            This workspace is reserved for verified UniNest campus agents. Signed in as <strong>{user.email}</strong>.
          </p>
          <div className="modal-actions">
            <Link href="/profile" className="btn btn-primary">Go to my profile</Link>
            <Link href="/search" className="btn btn-secondary">Browse properties</Link>
          </div>
        </div>
      </div>
    );
  }

  const [properties, allMarketplace, allInquiries] = await Promise.all([
    listManagedProperties(isSuperAdmin ? undefined : agent.id).catch(() => []),
    listMarketplaceItems(undefined, true).catch(() => []),
    listInquiries().catch(() => []),
  ]);

  const marketplace = isSuperAdmin
    ? allMarketplace
    : allMarketplace.filter(
        (item) =>
          item.assignedAgentId == null ||
          Number(item.assignedAgentId) === Number(agent.id) ||
          item.status === 'Pending Agent Verification'
      );

  const inquiries = isSuperAdmin
    ? allInquiries
    : allInquiries.filter((inq) => {
        const assigned = (inq.agentName || '').toLowerCase();
        const myName = (agent.name || '').toLowerCase();
        return !assigned || assigned.includes(myName) || assigned.includes('uninest');
      });

  return (
    <AgentWorkspaceClient
      agent={agent}
      isSuperAdmin={isSuperAdmin}
      initialProperties={properties}
      initialMarketplace={marketplace}
      initialInquiries={inquiries}
    />
  );
}
