import Link from 'next/link';
import { PinMark } from '@/components/Logo';
import { ArrowRight } from '@/components/Icons';

export default function NotFound() {
  return (
    <div className="nf">
      <div>
        <div className="code" aria-hidden>
          4<PinMark className="logo-mark" />4
        </div>
        <span className="eyebrow" style={{ marginTop: '2rem' }}>Off the map</span>
        <h1 className="h1" style={{ margin: '1rem auto', maxWidth: '16ch' }}>
          This path doesn&apos;t lead <span className="serif-it accent">home.</span>
        </h1>
        <p className="lead" style={{ margin: '0 auto 2rem' }}>
          The page you&apos;re looking for has moved, or never existed. Let&apos;s get you back to the good stuff.
        </p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link href="/search" className="btn btn-primary btn-lg" data-magnetic>
            Browse homes <ArrowRight size={16} />
          </Link>
          <Link href="/" className="btn btn-secondary btn-lg">Back to start</Link>
        </div>
      </div>
    </div>
  );
}
