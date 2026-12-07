import Link from 'next/link';
import FavoriteButton from './FavoriteButton';
import { ArrowUpRight, MapPin } from './Icons';

type CardProperty = {
  id: number;
  title?: string;
  type?: string;
  rent?: string;
  location?: string;
  distance?: string;
  image?: string | null;
  images?: string[];
  amenities?: string[];
};

export default function PropertyCard({
  property,
  userId,
  isFavorite,
  index = 0,
  fallbackImage = '/images/property-2.svg',
}: {
  property: CardProperty;
  userId?: string;
  isFavorite: boolean;
  index?: number;
  fallbackImage?: string;
}) {
  const img = property.image || (property.images && property.images[0]) || fallbackImage;
  const href = `/property/${property.id}`;
  return (
    <article className="property-card" data-reveal style={{ ['--d' as any]: (index % 4) * 70 }}>
      <div className="property-image" data-cursor="view" data-cursor-label="Open">
        <Link href={href} aria-label={property.title || 'View property'}>
          <img src={img} alt={property.title || 'Property'} loading="lazy" />
        </Link>
        <div className="property-badges">
          {property.type ? <span className="badge badge-glass">{property.type}</span> : null}
          {property.distance ? <span className="badge badge-glass">{property.distance}</span> : null}
        </div>
        <FavoriteButton propertyId={property.id} userId={userId} initialIsFavorite={isFavorite} />
        {property.rent ? (
          <div className="card-price-tag">
            {property.rent}
            <small> /mo</small>
          </div>
        ) : null}
        <span className="card-cta" aria-hidden>
          <ArrowUpRight size={18} />
        </span>
      </div>
      <Link href={href} className="property-content">
        <h3 className="property-title">{property.title}</h3>
        <div className="property-location">
          <MapPin size={14} />
          {property.location}
        </div>
        {property.amenities && property.amenities.length > 0 ? (
          <div className="property-amenities">
            {property.amenities.slice(0, 3).map((a) => (
              <span key={a} className="chip">{a}</span>
            ))}
          </div>
        ) : null}
      </Link>
    </article>
  );
}
