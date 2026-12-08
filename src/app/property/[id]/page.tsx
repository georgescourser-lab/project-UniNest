import Link from 'next/link';
import PropertyInquiryForm from './PropertyInquiryForm';
import FavoriteButton from '@/components/FavoriteButton';
import { redirect } from 'next/navigation';
import { archiveProperty, deleteProperty, getPropertyById, markPropertyAsSold } from '@/app/actions/propertyActions';
import { getSessionContext } from '@/lib/access';
import { isPropertyFavorited } from '@/app/actions/favoriteActions';
import { buildWhatsAppUrl } from '@/lib/whatsapp';
import { PinMark } from '@/components/Logo';
import { ArrowLeft, ArrowUpRight, Check, MapPin, Shield } from '@/components/Icons';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function PropertyDetailPage({ params }: PageProps) {
  const { id } = await params;
  const propertyIdNum = parseInt(id);
  const [{ user, agent, isSuperAdmin }, propertyData] = await Promise.all([
    getSessionContext(),
    getPropertyById(propertyIdNum),
  ]);

  const isFavorite = user ? await isPropertyFavorited(propertyIdNum, user.id) : false;
  const canManage = Boolean(
    isSuperAdmin || (agent && propertyData && Number(propertyData.agent_id) === Number(agent.id))
  );

  const property = propertyData;

  if (!property) {
    return (
      <div className="nf">
        <div>
          <PinMark className="empty-pin" />
          <span className="eyebrow" style={{ marginTop: '1.5rem' }}>Listing unavailable</span>
          <h1 className="h1" style={{ margin: '1rem 0' }}>This home has moved on.</h1>
          <p className="lead" style={{ margin: '0 auto 2rem' }}>It may have been taken, or the link is incorrect. Plenty more verified homes are waiting.</p>
          <Link href="/search" className="btn btn-primary btn-lg">Browse available homes</Link>
        </div>
      </div>
    );
  }

  const videos: string[] = property.videos || [];
  const images: string[] = property.images && property.images.length > 0
    ? property.images
    : [property.image || '/images/property-2.svg'];
  const media = [
    ...images.map((src) => ({ kind: 'img' as const, src })),
    ...videos.map((src) => ({ kind: 'video' as const, src })),
  ];
  const shown = media.slice(0, 5);
  const extra = media.length - shown.length;
  const agentWaUrl = buildWhatsAppUrl(
    property.agents?.whatsapp,
    `Hi ${property.agents?.name || 'Agent'}, I'm interested in "${property.title}" (Ref ${property.id.toString().padStart(4, '0')}) on UniNest.`
  );

  return (
    <div className="property-detail-layout container">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/search" className="row" style={{ gap: '0.35rem' }}><ArrowLeft size={14} /> All homes</Link>
        <span>/</span>
        <span>{property.location}</span>
      </nav>

      <header className="detail-hero">
        <div>
          <span className="eyebrow keep">{property.type} · Ref {property.id.toString().padStart(4, '0')}</span>
          <h1 className="h1">{property.title}</h1>
          <div className="detail-meta">
            <span className="badge"><MapPin size={13} /> {property.location}</span>
            {property.distance ? <span className="badge">{property.distance}</span> : null}
            <span className="badge badge-green">Available now</span>
          </div>
        </div>
        <div className="detail-price">
          {property.rent}
          <small>per month</small>
        </div>
      </header>

      <div className="gallery" data-count={Math.min(shown.length, 5)}>
        {shown.map((m, idx) =>
          m.kind === 'img' ? (
            <a key={`m-${idx}`} href={m.src} target="_blank" rel="noopener noreferrer" className="gallery-item" data-cursor="view" data-cursor-label="Zoom">
              <img src={m.src} alt={`${property.title} — photo ${idx + 1}`} loading={idx === 0 ? 'eager' : 'lazy'} />
            </a>
          ) : (
            <div key={`m-${idx}`} className="gallery-item">
              <video src={m.src} controls preload="metadata" />
            </div>
          )
        )}
        <FavoriteButton propertyId={property.id} userId={user?.id} initialIsFavorite={isFavorite} className="on-detail" />
        {extra > 0 ? <a href="#media" className="btn btn-light btn-sm gallery-more">+{extra} more</a> : null}
      </div>

      <div className="detail-content">
        <div className="detail-main">
          <section className="detail-section">
            <span className="eyebrow">About this home</span>
            <p className="prose" style={{ marginTop: '1.25rem' }}>{property.description || 'Details coming soon from the listing agent.'}</p>
          </section>

          {property.amenities && property.amenities.length > 0 && (
            <section className="detail-section">
              <h3>What&apos;s included</h3>
              <div className="amenities-grid">
                {property.amenities.map((amenity: string, i: number) => (
                  <div key={i} className="amenity" data-reveal style={{ ['--d' as any]: i * 40 }}>
                    <span className="tick"><Check size={12} /></span>
                    {amenity}
                  </div>
                ))}
              </div>
            </section>
          )}

          {(images.length > 1 || videos.length > 0) && (
            <section id="media" className="detail-section">
              <h3>Media gallery</h3>
              {videos.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  {videos.map((vid: string, idx: number) => (
                    <video key={idx} controls preload="metadata" style={{ width: '100%', borderRadius: 'var(--r-md)', background: 'var(--night)' }}>
                      <source src={vid} />
                      Your browser does not support the video tag.
                    </video>
                  ))}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '0.5rem' }}>
                {images.map((img: string, idx: number) => (
                  <a key={idx} href={img} target="_blank" rel="noopener noreferrer" className="gallery-item" style={{ aspectRatio: '1', borderRadius: 'var(--r-sm)' }}>
                    <img src={img} alt={`${property.title} — image ${idx + 1}`} loading="lazy" />
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="detail-section">
            <span className="eyebrow keep">1 available unit</span>
            <div className="unit-row" style={{ marginTop: '1.25rem' }}>
              <div className="row" style={{ gap: '1.5rem' }}>
                <span className="unit-id">UNIT {property.id.toString().padStart(4, '0')}</span>
                <span className="status-dot">Available now</span>
              </div>
              <div className="row" style={{ gap: '1.25rem' }}>
                <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', letterSpacing: '-0.03em' }}>{/\/\s*(mo|month)/i.test(String(property.rent)) ? property.rent : `${property.rent}/mo`}</strong>
                <a href="#inquiry-section" className="btn btn-primary btn-sm">Request viewing</a>
              </div>
            </div>
          </section>

          <section className="detail-section">
            <div className="guarantee">
              <span className="shield"><Shield size={24} /></span>
              <div>
                <h3 className="h4">Verified agent accompaniment guarantee</h3>
                <p>
                  To protect students from rental scams and deposit theft, all viewings and lease handovers are arranged and attended by an authorized UniNest agent. Landlord direct contacts and tenant inquiries are protected under our privacy shield.
                </p>
              </div>
            </div>
          </section>
        </div>

        <aside id="inquiry-section" aria-label="Book a viewing">
          <div className="booking-card">
            <div className="booking-head">
              {property.agents ? (
                <div className="booking-agent" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <img src={property.agents.image || '/images/agent-1.svg'} alt={property.agents.name || 'Agent'} />
                    <div>
                      <strong>{property.agents.name}</strong>
                      <span>Authorized UniNest campus partner · {property.agents.listings_count} listings</span>
                    </div>
                  </div>
                  {agentWaUrl && (
                    <a
                      href={agentWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                    >
                      WhatsApp agent <ArrowUpRight size={14} />
                    </a>
                  )}
                </div>
              ) : (
                <div className="booking-agent">
                  <PinMark className="logo-mark" />
                  <div>
                    <strong>UniNest verified agent</strong>
                    <span>Assigned on confirmation</span>
                  </div>
                </div>
              )}
            </div>

            <div className="booking-body">
              <PropertyInquiryForm propertyId={property.id} propertyTitle={property.title || 'Property'} user={user} />
            </div>

            {canManage && (
              <div className="admin-tools">
                <span className="eyebrow">{isSuperAdmin ? 'Super Admin tools' : 'Agent tools'}</span>
                <Link href="/agent" className="btn btn-secondary btn-block">
                  Edit in Agent Workspace
                </Link>
                <form action={async () => {
                  'use server';
                  const res = await archiveProperty(property.id, true);
                  if (res?.success) redirect('/agent');
                }}>
                  <button type="submit" className="btn btn-secondary btn-block">
                    Archive listing
                  </button>
                </form>
                <form action={async () => {
                  'use server';
                  const res = await markPropertyAsSold(property.id);
                  if (res?.success) redirect('/sold');
                }}>
                  <button type="submit" className="btn btn-success btn-block">
                    <Check size={16} /> Mark house as sold / taken
                  </button>
                </form>

                {isSuperAdmin && (
                  <form action={async () => {
                    'use server';
                    const res = await deleteProperty(property.id);
                    if (res?.success) redirect('/search');
                  }}>
                    <button type="submit" className="btn btn-danger btn-block">Delete property</button>
                  </form>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
