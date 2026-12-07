import Link from 'next/link';

/** UniNest pin mark — blue map pin, white roof + window, orange nest band, sky river. */
export function PinMark({ className = 'logo-mark', title }: { className?: string; title?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 60" fill="none" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title ? <title>{title}</title> : null}
      <g className="pin">
        <path d="M24 59C24 59 3 36.5 3 23.5C3 11.6 12.4 2.5 24 2.5S45 11.6 45 23.5C45 36.5 24 59 24 59Z" fill="oklch(0.55 0.215 262)" />
        <path d="M11 25.5L24 13.5L37 25.5" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="21" y="20.5" width="2.6" height="2.6" fill="#fff" />
        <rect x="24.4" y="20.5" width="2.6" height="2.6" fill="#fff" />
        <rect x="21" y="23.9" width="2.6" height="2.6" fill="#fff" />
        <rect x="24.4" y="23.9" width="2.6" height="2.6" fill="#fff" />
        <path d="M4.5 28.5C10 35.5 18 37 24 37S38 35.5 43.5 28.5C40 34 33 39.5 24 39.5S8 34 4.5 28.5Z" fill="oklch(0.72 0.185 50)" />
        <path d="M5 29C12 33 18 34.2 24 34.2S36 33 43 29" stroke="oklch(0.72 0.185 50)" strokeWidth="4" strokeLinecap="round" />
      </g>
      <path className="river" d="M20 38.5C25 41 19 45 22 48.5S26.5 52 24.5 56" stroke="oklch(0.82 0.09 230)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo({ className = '' }: { className?: string }) {
  return (
    <Link href="/" className={`logo ${className}`} aria-label="UniNest home">
      <PinMark />
      <span>
        <span className="logo-uni">Uni</span>
        <span className="logo-nest">Nest</span>
      </span>
    </Link>
  );
}
