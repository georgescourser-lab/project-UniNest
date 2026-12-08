import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from '@/components/Icons';

export const metadata = {
  title: 'Privacy Policy & Contact Shield | UniNest',
  description: 'How UniNest protects student and landlord contact privacy and secures Google-authenticated sessions.',
};

export default function PrivacyPage() {
  return (
    <div className="container page-top" style={{ maxWidth: '880px', paddingBottom: '4rem' }}>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/" className="row" style={{ gap: '0.35rem' }}>
          <ArrowLeft size={14} /> Home
        </Link>
        <span>/</span>
        <span>Privacy Policy</span>
      </nav>

      <header className="page-head">
        <div>
          <span className="eyebrow">Contact Shield</span>
          <h1 className="h1">
            Privacy <span className="serif-it accent">Policy</span>
          </h1>
          <p className="lead">
            Built to protect students, sellers, and landlords from unsolicited calls, spam, and deposit scams.
          </p>
        </div>
      </header>

      <div className="form-grid" style={{ gap: '1.5rem' }}>
        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>1. How Contact Shield Works</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Landlord direct contacts, marketplace seller phone numbers, and student hostel/room details are stored in
            protected private columns and never exposed on public endpoints. Only the assigned verified UniNest agent
            sees full contact details to coordinate your accompanied viewing or handover.
          </p>
        </section>

        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>2. Google-Only Sign-In &amp; Session Security</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            UniNest authenticates users exclusively via Google OAuth (PKCE) through Supabase Auth and never stores
            passwords. Verified sessions use HMAC-signed, HttpOnly cookies so your identity and saved homes stay secure.
          </p>
        </section>

        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>3. Viewing &amp; Marketplace Records</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            When you submit a viewing request or marketplace inquiry, your name, phone number, email, and preferred slot
            are used solely to track your reference code and coordinate service with your assigned campus agent. Public
            tracker lookups only display deal progress—never your phone number or email.
          </p>
        </section>

        <section className="form-block" style={{ padding: '1.75rem' }}>
          <h2 className="h3" style={{ marginBottom: '0.75rem' }}>4. Data Retention</h2>
          <p className="muted" style={{ lineHeight: 1.7 }}>
            Completed transactions remain in our anonymized sold archive for transparency, while heavy listing photos and
            videos are periodically purged after closure to minimize stored media.
          </p>
        </section>
      </div>

      <div className="row" style={{ marginTop: '2rem', gap: '0.75rem', flexWrap: 'wrap' }}>
        <Link href="/terms" className="btn btn-secondary">
          Terms of Service <ArrowUpRight size={14} />
        </Link>
        <Link href="/mediation-code" className="btn btn-secondary">
          Agent Mediation Code <ArrowUpRight size={14} />
        </Link>
        <Link href="/agents" className="btn btn-primary">
          Meet verified agents <ArrowUpRight size={14} />
        </Link>
      </div>
    </div>
  );
}
