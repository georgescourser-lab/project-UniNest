import Link from 'next/link';
import { getSessionContext, listAgentsWithCounts } from '@/lib/access';
import { buildWhatsAppUrl } from '@/lib/whatsapp';
import PostHouseButton from '@/components/PostHouseButton';
import { ArrowUpRight, Star } from '@/components/Icons';

export const dynamic = 'force-dynamic';

function VerifiedSeal() {
  return (
    <svg className="verified-seal" viewBox="0 0 100 100" aria-hidden>
      <defs>
        <path id="sealCircle" d="M50 50m-36 0a36 36 0 1 1 72 0a36 36 0 1 1-72 0" />
      </defs>
      <circle cx="50" cy="50" r="49" fill="oklch(0.72 0.185 50)" />
      <text fontFamily="var(--font-geist-mono), monospace" fontSize="9.5" letterSpacing="2.6" fill="oklch(0.19 0.035 262)">
        <textPath href="#sealCircle">VERIFIED · UNINEST · AGENT · </textPath>
      </text>
      <path d="M38 51l8 8 16-17" stroke="oklch(0.19 0.035 262)" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default async function AgentsPage() {
  const [{ user, agent: currentAgent }, agents] = await Promise.all([
    getSessionContext(),
    listAgentsWithCounts(),
  ]);

  const isVerifiedAgent = Boolean(currentAgent);
  const verifiedAgentEmails = Array.from(
    new Set(agents.map((a) => a.email).filter((e): e is string => Boolean(e)))
  );

  return (
    <div className="container page-top">
      <header className="page-head">
        <div>
          <span className="eyebrow">The people behind every viewing</span>
          <h1 className="h1">
            Verified <span className="serif-it accent">agents</span>
          </h1>
          <p className="lead">
            Vetted campus partners who list homes, accompany viewings, and supervise every handover — so you never meet a stranger alone.
          </p>
          <div className="row" style={{ marginTop: '1.5rem' }}>
            <PostHouseButton
              serverUserEmail={user?.email || null}
              serverIsVerifiedAgent={isVerifiedAgent}
              verifiedAgentEmails={verifiedAgentEmails}
            />
          </div>
        </div>
        <div className="page-head-right">
          <div className="page-head-count">{String(agents.length).padStart(2, '0')}</div>
          <div className="eyebrow no-pin keep" style={{ marginTop: '0.75rem' }}>active agents</div>
        </div>
      </header>

      <div className="agents-grid">
        {agents.map((agent, i) => {
          const waUrl = buildWhatsAppUrl(
            agent.whatsapp,
            `Hi ${agent.name}, I found you on UniNest and would like to inquire about student housing.`
          );
          return (
            <article key={agent.id} className="agent-card" data-reveal style={{ ['--d' as any]: i * 90 }}>
              <img
                src={
                  agent.image ||
                  (agent.name?.toLowerCase().includes('odero') ? '/images/odero.jpg' : '/images/agent-george.jpg')
                }
                alt={agent.name || 'Agent'}
                loading="lazy"
              />
              <VerifiedSeal />
              <div className="agent-card-body">
                <span className="eyebrow on-night">Campus partner · No. {String(i + 1).padStart(2, '0')}</span>
                <h3>{agent.name}</h3>
                <div className="agent-stats">
                  <span>
                    <strong className="row" style={{ gap: '0.3rem' }}>
                      <Star size={14} /> {Number(agent.rating ?? 5).toFixed(1)}
                    </strong>
                    {agent.reviews ?? 0} reviews
                  </span>
                  <span>
                    <strong>{agent.listings_count ?? 0}</strong>
                    listings
                  </span>
                </div>
                <div className="agent-actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Link href="/search" className="btn btn-accent btn-sm">
                    View listings <ArrowUpRight size={14} />
                  </Link>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                    >
                      WhatsApp <ArrowUpRight size={14} />
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}

        <div className="join-card" data-reveal style={{ ['--d' as any]: agents.length * 90 }}>
          <span className="eyebrow">Join the network</span>
          <div>
            <h3 className="h3">Know your campus inside out?</h3>
            <p className="muted" style={{ marginTop: '0.75rem' }}>
              We partner with trusted locals to verify homes and supervise student handovers. Reach out on Instagram to apply.
            </p>
          </div>
          <a href="https://www.instagram.com/uninest.ke" target="_blank" rel="noopener noreferrer" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }}>
            Apply via Instagram <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
    </div>
  );
}
