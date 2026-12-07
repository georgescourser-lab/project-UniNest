import Link from 'next/link';
import { getCurrentUser } from '@/app/actions/authActions';
import { getFavorites } from '@/app/actions/favoriteActions';
import { getAgents, getAllProperties, verifyAgentAccess } from '@/app/actions/propertyActions';
import FilterSidebar from '@/components/FilterSidebar';
import PropertyCard from '@/components/PropertyCard';
import PostHouseButton from '@/components/PostHouseButton';
import { PinMark } from '@/components/Logo';

export const dynamic = 'force-dynamic';

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const resolvedParams = (await searchParams) || {};
  const user = await getCurrentUser();
  const userFavorites = user ? await getFavorites() : [];
  const favoriteIds = new Set(userFavorites.map((f: any) => f.property_id));

  const [{ isVerified: isVerifiedAgent }, agentsList] = await Promise.all([
    verifyAgentAccess(user?.email),
    getAgents(),
  ]);
  const verifiedAgentEmails = Array.from(
    new Set([
      'georgescourser@gmail.com',
      'oderocarilus@gmail.com',
      ...agentsList.map((a: any) => a.email).filter(Boolean),
    ])
  );

  let types = resolvedParams.type;
  if (types && typeof types === 'string') {
    if (types === 'Any') types = undefined;
    else types = [types];
  }

  let campuses = resolvedParams.campus;
  if (campuses && typeof campuses === 'string') {
    if (campuses === 'Any') campuses = undefined;
    else campuses = [campuses];
  }

  const location = resolvedParams.location as string;
  const typesArray = types as string[] | undefined;
  const campusesArray = campuses as string[] | undefined;

  const properties = await getAllProperties({
    types: typesArray,
    campuses: campusesArray,
    location,
  });

  const activeFilters = [...(typesArray || []), ...(campusesArray || []), ...(location ? [location] : [])];

  return (
    <div className="container page-top">
      <header className="page-head">
        <div>
          <span className="eyebrow">Verified vacancies</span>
          <h1 className="h1">
            Homes near <span className="serif-it accent">campus</span>
          </h1>
          <p className="lead">
            Every listing is posted by a verified UniNest agent who will accompany your viewing.
          </p>
          <div className="row" style={{ marginTop: '1.5rem' }}>
            <PostHouseButton
              serverUserEmail={user?.email || null}
              serverIsVerifiedAgent={isVerifiedAgent}
              verifiedAgentEmails={verifiedAgentEmails}
            />
            {activeFilters.map((f) => (
              <span key={f} className="badge badge-blue">{f}</span>
            ))}
          </div>
        </div>
        <div className="page-head-right">
          <div className="page-head-count">{String(properties.length).padStart(2, '0')}</div>
          <div className="eyebrow no-pin keep" style={{ marginTop: '0.75rem' }}>
            {properties.length === 1 ? 'home available' : 'homes available'}
          </div>
        </div>
      </header>

      <div className="search-page-layout">
        <FilterSidebar />

        <div className="properties-grid">
          {properties.map((property, i) => (
            <PropertyCard
              key={property.id}
              property={property}
              userId={user?.id}
              isFavorite={favoriteIds.has(property.id)}
              index={i}
            />
          ))}
          {properties.length === 0 && (
            <div className="empty-state">
              <PinMark className="empty-pin" />
              <h3>{activeFilters.length ? 'No matches for those filters' : 'No vacant houses posted yet'}</h3>
              <p>
                {activeFilters.length
                  ? 'Try widening your search, or clear the filters to see every verified home.'
                  : 'Verified agents can use the + Post house button above to list available student properties.'}
              </p>
              {activeFilters.length ? (
                <Link href="/search" className="btn btn-secondary">Clear filters</Link>
              ) : (
                <a href="/marketplace.html" className="btn btn-secondary">Browse the marketplace instead</a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
