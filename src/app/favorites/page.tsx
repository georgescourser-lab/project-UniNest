import Link from 'next/link';
import { getFavorites } from '@/app/actions/favoriteActions';
import { getCurrentUser } from '@/app/actions/authActions';
import { FALLBACK_PROPERTIES } from '@/data/fallbackProperties';
import { redirect } from 'next/navigation';
import PropertyCard from '@/components/PropertyCard';
import { ArrowRight } from '@/components/Icons';

export const dynamic = 'force-dynamic';

export default async function FavoritesPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login?next=/favorites');
  }

  const userId = user.id;
  const favorites = await getFavorites();
  const properties = favorites
    .map((f: any) => f.properties || FALLBACK_PROPERTIES.find(p => p.id === f.property_id))
    .filter(Boolean);

  return (
    <div className="container page-top" style={{ minHeight: '60vh' }}>
      <header className="page-head">
        <div>
          <span className="eyebrow">Your shortlist</span>
          <h1 className="h1">
            Saved <span className="serif-it accent">homes</span>
          </h1>
          <p className="lead">Your favourite listings in one place. Compare, then book a viewing when you&apos;re ready.</p>
        </div>
        <div className="page-head-right">
          <div className="page-head-count">{String(properties.length).padStart(2, '0')}</div>
          <div className="eyebrow no-pin keep" style={{ marginTop: '0.75rem' }}>saved</div>
        </div>
      </header>

      {properties.length === 0 ? (
        <div className="empty-state">
          <svg className="empty-pin" viewBox="0 0 24 24" fill="none" stroke="var(--orange)" strokeWidth="1.5" aria-hidden>
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
          <h3>Nothing saved yet</h3>
          <p>Tap the heart on any listing to keep it here while you decide.</p>
          <Link href="/search" className="btn btn-primary">Browse properties <ArrowRight size={16} /></Link>
        </div>
      ) : (
        <div className="properties-grid">
          {properties.map((property: any, i: number) => (
            <PropertyCard key={property.id} property={property} userId={userId} isFavorite index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
