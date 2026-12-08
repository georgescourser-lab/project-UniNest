import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from '@/components/Icons';

export const metadata = {
  title: 'Agent Mediation Code | UniNest',
  description: 'Standards every verified UniNest campus agent follows during property viewings and student handovers.',
};

export default function MediationCodePage() {
  return (
    <div className="container page-top" style={{ maxWidth: '880px', paddingBottom: '4rem' }}>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/" className="row" style={{ gap: '0.35rem' }}>
          <ArrowLeft size={14} /> Home
        </Link>
        <span>/</span>
        <span>Agent Mediation Code</span>
      </nav>

      <header className="page-head">
        <div>
          <span className="eyebrow">Safety &amp; conduct standard</span>
          <h1 className="h1">
            Agent Mediation <span className="serif-it accent">Code</span>
          </h1>
          <p className="lead">
            Every verified UniNest campus partner commits to transparent viewing fees, accompanied tours, and honest handovers.
          </p>
        </div>
      </header>

      <div className="form-grid" style={{ gap: '1.5rem' }}>
        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>1. Verified Identities Only</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Only vetted UniNest campus partners listed on our Verified Agents directory are authorized to post vacant
            houses, update viewing requests, or supervise marketplace handovers.
          </p>
        </section>

        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>2. Transparent Viewing Fee Before Service</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Accompanied house viewings attract a small viewing fee payable before service. Agents must communicate the
            fee clearly upfront and issue an official reference update—never hidden charges at the doorstep.
          </p>
        </section>

        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>3. Accompanied Inspections &amp; Handovers</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Agents physically accompany students during house tours and inspect second-hand items at designated campus
            handover hubs so buyers can verify condition before paying.
          </p>
        </section>

        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>4. Zero Tolerance for Misrepresentation</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Listings must reflect real photos, real locations, and accurate rent. Any agent who violates this code or
            solicits unauthorized deposits is permanently removed from the network.
          </p>
        </section>
      </div>

      <div className="row" style={{ marginTop: '2rem', gap: '0.75rem', flexWrap: 'wrap' }}>
        <Link href="/agents" className="btn btn-primary">
          Verified agents <ArrowUpRight size={14} />
        </Link>
        <Link href="/terms" className="btn btn-secondary">
          Terms of Service <ArrowUpRight size={14} />
        </Link>
        <Link href="/privacy" className="btn btn-secondary">
          Privacy Policy <ArrowUpRight size={14} />
        </Link>
      </div>
    </div>
  );
}
