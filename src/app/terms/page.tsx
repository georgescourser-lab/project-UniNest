import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from '@/components/Icons';

export const metadata = {
  title: 'Terms of Service | UniNest',
  description: 'Terms governing student housing viewings, viewing fees, and marketplace mediation on UniNest.',
};

export default function TermsPage() {
  return (
    <div className="container page-top" style={{ maxWidth: '880px', paddingBottom: '4rem' }}>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/" className="row" style={{ gap: '0.35rem' }}>
          <ArrowLeft size={14} /> Home
        </Link>
        <span>/</span>
        <span>Terms of Service</span>
      </nav>

      <header className="page-head">
        <div>
          <span className="eyebrow">Platform rules</span>
          <h1 className="h1">
            Terms of <span className="serif-it accent">Service</span>
          </h1>
          <p className="lead">
            Clear terms for students, verified campus agents, and marketplace participants using UniNest across Kenya.
          </p>
        </div>
      </header>

      <div className="form-grid" style={{ gap: '1.5rem' }}>
        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>1. Accompanied Viewing Fee Policy</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Property viewings arranged through UniNest attract a small viewing fee payable before service. This fee covers
            listing verification, scheduling, and in-person accompaniment by a verified UniNest campus agent. Viewing
            fees are separate from rent and security deposits.
          </p>
        </section>

        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>2. Rent &amp; Security Deposits</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Students must never pay rent or a security deposit before physically inspecting the property with an authorized
            UniNest agent and verifying the lease terms. Any rent or deposit arrangement is strictly between the tenant
            and landlord/caretaker after inspection.
          </p>
        </section>

        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>3. Student Marketplace Mediation</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Student marketplace listings are reviewed by campus agents before going live. Handovers take place at
            designated campus hubs or verified hostel points under agent supervision. UniNest reserves the right to reject
            or remove inaccurate, unsafe, or prohibited listings.
          </p>
        </section>

        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>4. Account &amp; Acceptable Use</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Access requires a verified Google account. You agree to provide accurate contact details when booking a
            viewing or handover and to refrain from scraping, impersonating agents, or bypassing UniNest&apos;s Contact Shield.
          </p>
        </section>
      </div>

      <div className="row" style={{ marginTop: '2rem', gap: '0.75rem', flexWrap: 'wrap' }}>
        <Link href="/privacy" className="btn btn-secondary">
          Privacy Policy <ArrowUpRight size={14} />
        </Link>
        <Link href="/mediation-code" className="btn btn-secondary">
          Agent Mediation Code <ArrowUpRight size={14} />
        </Link>
        <Link href="/search" className="btn btn-primary">
          Browse properties <ArrowUpRight size={14} />
        </Link>
      </div>
    </div>
  );
}
