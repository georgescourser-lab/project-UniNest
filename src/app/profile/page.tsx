import Link from 'next/link';
import { logout } from '@/app/actions/authActions';
import { getFavorites } from '@/app/actions/favoriteActions';
import { getSessionContext } from '@/lib/access';
import { listInquiries } from '@/lib/cloudStore';
import AgentProfileSettings from '@/components/AgentProfileSettings';
import { redirect } from 'next/navigation';
import { ArrowUpRight } from '@/components/Icons';

export const dynamic = 'force-dynamic';

function greeting() {
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Nairobi' }).format(new Date())
  );
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default async function ProfilePage() {
  const { user, agent, isAgent, isSuperAdmin } = await getSessionContext();

  if (!user) {
    redirect('/login?next=/profile');
  }

  const email = user.email || '';
  const displayName = user.name || email.split('@')[0] || 'Student';
  const [favorites, myInquiries] = await Promise.all([
    getFavorites(),
    listInquiries({ clientEmail: email, userId: String(user.id) }).catch(() => []),
  ]);

  return (
    <div className="container page-top" style={{ maxWidth: '1100px' }}>
      <header className="dash-hello">
        <div className="avatar-xl" aria-hidden>{(displayName.charAt(0) || 'U').toUpperCase()}</div>
        <div>
          <span className="eyebrow keep">
            {greeting()}
            {isSuperAdmin ? ' · Super Admin ★' : isAgent ? ' · Verified agent ✓' : ' · Student account'}
          </span>
          <h1 className="h1" style={{ marginTop: '0.75rem' }}>{displayName}</h1>
          <p className="muted" style={{ marginTop: '0.4rem' }}>{email}</p>
        </div>
        <form action={logout}>
          <button className="btn btn-secondary" type="submit">Log out</button>
        </form>
      </header>

      <div className="tiles">
        <Link href="/favorites" className="tile">
          <span className="eyebrow no-pin">Saved listings</span>
          <div className="num">{favorites.length}</div>
          <div className="tile-foot">View favourites <ArrowUpRight size={16} /></div>
        </Link>
        <a href="/marketplace.html#track" className="tile">
          <span className="eyebrow no-pin">Deals & inquiries</span>
          <div className="num">{myInquiries.length}</div>
          <div className="tile-foot">Track live status <ArrowUpRight size={16} /></div>
        </a>
        <a href="/marketplace.html#sell" className="tile">
          <span className="eyebrow no-pin">Marketplace</span>
          <div className="tile-title">Sell an item</div>
          <div className="tile-foot">List via agent <ArrowUpRight size={16} /></div>
        </a>
        {isAgent && (
          <Link href="/agent" className="tile accent-tile">
            <span className="eyebrow no-pin on-night">Verified agent</span>
            <div className="tile-title">Agent workspace</div>
            <div className="tile-foot">Manage listings &amp; deals <ArrowUpRight size={16} /></div>
          </Link>
        )}
        {isAgent && (
          <Link href="/post-property" className="tile">
            <span className="eyebrow no-pin">Verified agent</span>
            <div className="tile-title">Post a vacant house</div>
            <div className="tile-foot">Open listing form <ArrowUpRight size={16} /></div>
          </Link>
        )}
        {isSuperAdmin && (
          <Link href="/admin" className="tile accent-tile">
            <span className="eyebrow no-pin on-night">Super Admin ★</span>
            <div className="tile-title">Platform console</div>
            <div className="tile-foot">Manage all users &amp; data <ArrowUpRight size={16} /></div>
          </Link>
        )}
      </div>

      {agent && <AgentProfileSettings agent={agent} showPurge={isSuperAdmin} />}

      <section>
        <div className="rail-head" style={{ marginBottom: '1.5rem' }}>
          <div>
            <span className="eyebrow">Live tracker</span>
            <h2 className="h2" style={{ marginTop: '0.75rem' }}>My deals & appointments</h2>
            <p className="muted" style={{ marginTop: '0.5rem', maxWidth: '56ch' }}>
              Real-time status for your accompanied house viewings and marketplace handovers.
            </p>
          </div>
          <a href="/marketplace.html#track" className="btn btn-secondary">Open live tracker</a>
        </div>

        {myInquiries.length > 0 ? (
          <div>
            {myInquiries.map((inq) => {
              const s = (inq.status || '').toLowerCase();
              const isCompleted = s === 'completed';
              const isConfirmed = isCompleted || s.includes('confirmed');
              const stage = isCompleted ? 3 : isConfirmed ? 2 : 1;
              return (
                <article key={inq.refCode} className="deal" data-reveal>
                  <div>
                    <div className="row" style={{ gap: '0.6rem' }}>
                      <span className="badge badge-mono">{inq.refCode}</span>
                      {inq.itemPrice && <span className="small muted">{inq.itemPrice}</span>}
                    </div>
                    <h3 style={{ marginTop: '0.6rem' }}>{inq.itemTitle}</h3>
                    <div className="meta">
                      <span>Agent · {inq.agentName || 'Authorized UniNest Agent'}</span>
                      <span>Slot · {inq.preferredDate || 'Flexible'} ({inq.preferredTime || 'Daytime'})</span>
                      <span>Hub · {inq.preferredHub || 'Campus Area'}</span>
                    </div>
                    <div className="deal-steps" aria-label={`Stage ${stage} of 3`}>
                      {[1, 2, 3].map((n) => (
                        <span key={n} className={n <= stage ? (isCompleted ? 'done' : 'on') : ''} />
                      ))}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className={`badge ${isCompleted ? 'badge-green' : isConfirmed ? 'badge-blue' : 'badge-amber'}`}>
                      {inq.status || 'Pending Agent Review'}
                    </span>
                  </div>
                  <div className="update">
                    <strong>Agent update · </strong>
                    {inq.dealUpdate || 'Appointment received. Assigned campus agent will reach out to accompany inspection.'}
                    <div style={{ marginTop: '0.6rem' }}>
                      <a href={`/marketplace.html#track?ref=${encodeURIComponent(inq.refCode)}`} className="link-underline accent-blue small">
                        View detailed progress →
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <h3>No active deals yet</h3>
            <p>
              When you request a marketplace handover or book an accompanied house viewing, your deals and agent updates appear here automatically.
            </p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <Link href="/search" className="btn btn-primary">Browse student houses</Link>
              <a href="/marketplace.html" className="btn btn-secondary">Browse marketplace</a>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
