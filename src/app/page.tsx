import Link from 'next/link';
import { getFavorites } from '@/app/actions/favoriteActions';
import { getAllProperties } from '@/app/actions/propertyActions';
import { getSessionContext } from '@/lib/access';
import { listMarketplaceItems } from '@/lib/cloudStore';
import HomeMarketplaceShowcase from '@/components/HomeMarketplaceShowcase';
import PropertyCard from '@/components/PropertyCard';
import Rail from '@/components/Rail';
import TopoCanvas from '@/components/TopoCanvas';
import CampusMap3D from '@/components/CampusMap3D';
import { PinMark } from '@/components/Logo';
import { ArrowRight, ArrowUpRight, Check, MapPin, Plus, Shield } from '@/components/Icons';

export const dynamic = 'force-dynamic';

const CAMPUSES: [string, string][] = [
  ['University of Nairobi', 'UoN'],
  ['Kenyatta University', 'KU'],
  ['JKUAT', 'JKT'],
  ['Strathmore', 'STR'],
  ['USIU Africa', 'USIU'],
  ['Daystar', 'DAY'],
  ['Moi University', 'MOI'],
  ['Egerton', 'EGE'],
  ['Mount Kenya University', 'MKU'],
];

const MANIFESTO =
  'Verified homes. No ghost landlords. No sending deposits to strangers. Every |viewing| is |accompanied| by a |verified| campus agent — a small viewing fee is payable before service so your tour is guaranteed.';

const FAQS = [
  {
    q: 'Are there viewing fees?',
    a: 'Yes. Accompanied property viewings attract a small viewing fee payable before service. This covers listing verification, scheduling, and in-person agent accompaniment. Never pay rent or a security deposit before viewing the property and signing a lease.',
  },
  {
    q: 'How do viewings work?',
    a: 'Once you find a property you like, click "Request Viewing". An authorized UniNest agent will review your requested time slot and accompany your in-person viewing safely.',
  },
  {
    q: 'How are deposits handled?',
    a: "Most landlords require a deposit equal to one month's rent. Never pay a deposit before viewing the property and signing a lease agreement.",
  },
  {
    q: 'How do I avoid scams?',
    a: 'We verify our agents, but you should always insist on meeting at the property. Never send money before a viewing and always request a valid receipt.',
  },
];

export default async function Home() {
  const { user } = await getSessionContext();
  const [userFavorites, allProperties, liveMarketplace] = await Promise.all([
    user ? getFavorites() : Promise.resolve([]),
    getAllProperties(),
    listMarketplaceItems(['Live'], false).catch(() => []),
  ]);
  const favoriteIds = new Set(userFavorites.map((f: any) => f.property_id));
  const properties = allProperties.slice(0, 8);

  const words = MANIFESTO.split(' ');

  return (
    <>
      {/* Pin clip-path (objectBoundingBox) used by the hero image */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
        <defs>
          <clipPath id="pinClip" clipPathUnits="objectBoundingBox">
            <path d="M0.5 0.985C0.5 0.985 0.06 0.62 0.06 0.39C0.06 0.18 0.26 0.03 0.5 0.03S0.94 0.18 0.94 0.39C0.94 0.62 0.5 0.985 0.5 0.985Z" />
          </clipPath>
        </defs>
      </svg>

      {/* ============ HERO ============ */}
      <section className="hero">
        <TopoCanvas variant="paper" />
        <div className="container hero-grid">
          <div>
            <span className="eyebrow" data-reveal="fade">Student housing · Kenya · 2026</span>
            <h1 className="hero-title" style={{ marginTop: '1.5rem' }}>
              <span className="split-line" style={{ ['--i' as any]: 0 }}><span>Find your</span></span>
              <span className="split-line" style={{ ['--i' as any]: 1 }}>
                <span>
                  <span className="serif-it">nest</span>{' '}
                  <span className="underline-path">
                    near
                    <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden>
                      <path d="M2 14C40 4 80 18 120 9S180 6 198 10" stroke="oklch(0.72 0.185 50)" strokeWidth="5" fill="none" strokeLinecap="round" pathLength={1} />
                    </svg>
                  </span>
                </span>
              </span>
              <span className="split-line" style={{ ['--i' as any]: 2 }}><span>campus.</span></span>
            </h1>
            <p className="lead hero-sub" data-reveal style={{ ['--d' as any]: 500 }}>
              Verified bedsitters and apartments a short walk from class. Book a viewing, and a vetted UniNest agent walks you through it. Safe, verified, and transparent — accompanied viewings attract a small fee payable before service.
            </p>

            <form action="/search" method="GET" id="home-search-form" className="search-bar" role="search">
              <div className="search-field">
                <label htmlFor="search-type">Type</label>
                <select name="type" id="search-type" defaultValue="Any">
                  <option value="Any">Any type</option>
                  <option value="Bedsitter">Bedsitter</option>
                  <option value="Single Room">Single Room</option>
                  <option value="Studio">Studio</option>
                  <option value="1 Bedroom">1 Bedroom</option>
                  <option value="2 Bedroom">2 Bedroom</option>
                </select>
              </div>
              <div className="search-field">
                <label htmlFor="search-location">Campus</label>
                <select name="location" id="search-location" defaultValue="">
                  <option value="">Any campus</option>
                  <option value="UoN">University of Nairobi (UoN)</option>
                  <option value="KU">Kenyatta University (KU)</option>
                  <option value="JKUAT">JKUAT</option>
                  <option value="Strathmore">Strathmore University</option>
                  <option value="USIU">USIU</option>
                  <option value="Daystar">Daystar University</option>
                  <option value="Moi">Moi University</option>
                  <option value="Egerton">Egerton University</option>
                  <option value="MKU">Mount Kenya University (MKU)</option>
                  <option value="Other">Don&apos;t see your campus?</option>
                </select>
              </div>
              <div className="search-field">
                <label htmlFor="search-budget">Budget</label>
                <select name="budget" id="search-budget" defaultValue="">
                  <option value="">Any budget</option>
                  <option value="0-5000">Ksh 0 – 5,000</option>
                  <option value="5000-10000">Ksh 5,000 – 10,000</option>
                  <option value="10000-15000">Ksh 10,000 – 15,000</option>
                  <option value="15000+">Ksh 15,000+</option>
                </select>
              </div>
              <button type="submit" className="btn btn-accent search-btn">
                Search <ArrowRight size={16} />
              </button>
            </form>
          </div>

          <div className="hero-visual" data-parallax suppressHydrationWarning>
            <div className="hero-pin">
              <div className="pin-media">
                <img src="/images/hero-bg.jpg" alt="Students walking outside a modern student residence in Kenya" fetchPriority="high" />
              </div>
              <svg className="pin-ring" viewBox="0 0 48 60" preserveAspectRatio="none" aria-hidden>
                <path d="M24 59C24 59 3 36.5 3 23.5C3 11.6 12.4 2.5 24 2.5S45 11.6 45 23.5C45 36.5 24 59 24 59Z" fill="none" stroke="oklch(0.72 0.185 50)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" pathLength={1} />
              </svg>
              <div className="hero-sticker s1">
                <span className="dot" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}><Check size={18} /></span>
                <span><strong>Verified</strong>accompanied viewings</span>
              </div>
              <div className="hero-sticker s2">
                <span className="dot" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}><Shield size={18} /></span>
                <span><strong>{allProperties.length > 0 ? `${allProperties.length} homes` : 'Agent-led'}</strong>{allProperties.length > 0 ? 'verified & live' : 'every viewing'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="ticker" aria-label="Campuses we cover">
          <div className="ticker-track">
            {[0, 1].map((k) =>
              CAMPUSES.map(([name, code]) => (
                <span className="ticker-item" key={`${k}-${code}`} aria-hidden={k === 1}>
                  <MapPin size={20} />
                  {name}
                  <span className="code">{code}</span>
                </span>
              ))
            )}
          </div>
        </div>
      </section>

      {/* ============ MANIFESTO ============ */}
      <section className="section">
        <div className="container">
          <p className="manifesto" data-words>
            {words.map((w, i) => {
              const hl = w.startsWith('|');
              const clean = w.replace(/\|/g, '');
              return (
                <span key={i} className={`w ${hl ? 'hl' : ''}`}>
                  {clean}{' '}
                </span>
              );
            })}
          </p>
        </div>
      </section>

      {/* ============ 3D CAMPUS MAP (WebGL) ============ */}
      <section className="night map-section" aria-labelledby="map-title">
        <TopoCanvas variant="night" fade={false} density={11} />
        <div className="container">
          <div className="map-head">
            <h2 id="map-title" className="display" data-reveal>
              Nine campuses.<br />One <span className="serif-it accent">map.</span>
            </h2>
            <div data-reveal style={{ ["--d" as string]: "120ms" }}>
              <p className="lead">From Moi to Mount Kenya, every pin is a campus where students already find verified rooms on UniNest. Hover one and it lifts. Click it to see what is near.</p>
            </div>
          </div>
        </div>
        <CampusMap3D />
      </section>

      {/* ============ HOW IT WORKS — the path ============ */}
      <section className="section path-section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="rail-head" style={{ marginBottom: 0 }}>
            <div>
              <span className="eyebrow">How it works</span>
              <h2 className="h1" style={{ marginTop: '1rem', maxWidth: '14ch' }}>
                Three stops between you and your keys.
              </h2>
            </div>
            <Link href="/search" className="btn btn-secondary" data-magnetic>
              Start searching <ArrowRight size={16} />
            </Link>
          </div>

          <div className="path-steps" data-path suppressHydrationWarning>
            <svg className="path-svg" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden>
              <path className="trail" d="M35 35C200 35 260 120 430 117S650 40 830 70S1050 150 1200 110" fill="none" stroke="var(--line-2)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
              <path className="draw" d="M35 35C200 35 260 120 430 117S650 40 830 70S1050 150 1200 110" fill="none" stroke="var(--orange)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" pathLength={1} style={{ ['--len' as any]: 1 }} />
            </svg>
            {[
              ['01', 'Search & filter', 'Find properties that match your budget, campus, and the things you actually care about.'],
              ['02', 'Compare & save', 'View photos and video tours, check amenities, and heart the listings you love.'],
              ['03', 'Request a viewing', 'Pick a time. An authorized agent confirms and accompanies you in person — safely.'],
            ].map(([n, t, d], i) => (
              <div className="step" key={n} data-reveal style={{ ['--d' as any]: i * 120 }}>
                <div className="step-num">{n}</div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ FEATURED ============ */}
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container rail-head">
          <div>
            <span className="eyebrow">Featured listings</span>
            <h2 className="h1" style={{ marginTop: '1rem' }}>
              Fresh on the <span className="serif-it accent">map</span>
            </h2>
          </div>
          <Link href="/search" className="btn btn-ink" data-magnetic>
            View all homes <ArrowUpRight size={16} />
          </Link>
        </div>

        {properties.length > 0 ? (
          <Rail label="Featured listings">
            {properties.map((property, i) => (
              <PropertyCard
                key={property.id}
                property={property}
                userId={user?.id}
                isFavorite={favoriteIds.has(property.id)}
                index={i}
                fallbackImage="https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&q=80"
              />
            ))}
          </Rail>
        ) : (
          <div className="container">
            <div className="empty-state">
              <PinMark className="empty-pin" />
              <h3>New homes landing soon</h3>
              <p>Our agents are verifying vacant houses near your campus right now. Check back shortly — or browse the marketplace meanwhile.</p>
              <a href="/marketplace.html" className="btn btn-secondary">Browse marketplace</a>
            </div>
          </div>
        )}
      </section>

      {/* ============ MARKETPLACE ============ */}
      <HomeMarketplaceShowcase initialItems={liveMarketplace} />

      {/* ============ FAQ ============ */}
      <section id="faq" className="section">
        <div className="container faq-grid">
          <div className="faq-aside">
            <span className="eyebrow">Safety & FAQ</span>
            <h2 className="h1" style={{ marginTop: '1rem' }}>
              Questions, <span className="serif-it accent">answered.</span>
            </h2>
            <p className="lead" style={{ marginTop: '1.25rem' }}>
              Renting for the first time? Here&apos;s how UniNest keeps you safe from the first click to the keys.
            </p>
          </div>
          <div>
            {FAQS.map((f, i) => (
              <details className="faq-item" key={f.q} open={i === 0} data-reveal style={{ ['--d' as any]: i * 80 }}>
                <summary>
                  {f.q}
                  <span className="plus" aria-hidden><Plus size={16} /></span>
                </summary>
                <p className="faq-body">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ============ CTA ============ */}
      <section className="container" style={{ paddingBottom: 0 }}>
        <div className="cta-band" data-reveal="scale">
          <PinMark className="cta-pin" />
          <div style={{ position: 'relative' }}>
            <span className="eyebrow no-pin" style={{ color: 'var(--night)' }}>Moving out?</span>
            <h2 className="h1" style={{ marginTop: '1rem' }}>Pass your dorm stuff on.</h2>
            <p style={{ marginTop: '1rem', maxWidth: '44ch', fontSize: 'var(--step-1)', lineHeight: 1.4 }}>
              List your fridge, desk or mattress. A campus agent vets buyers and supervises the handover.
            </p>
          </div>
          <div className="actions">
            <a href="/marketplace.html#sell" className="btn btn-ink btn-lg" data-magnetic>
              List an item <ArrowUpRight size={16} />
            </a>
            <a href="/marketplace.html#track" className="btn btn-lg" style={{ ['--btn-bg' as any]: 'transparent', ['--btn-fg' as any]: 'var(--night)', ['--btn-bd' as any]: 'oklch(0.19 0.035 262 / 0.3)', ['--btn-fill' as any]: 'var(--paper)' }}>
              Track a deal
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
