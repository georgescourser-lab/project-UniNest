import { getSoldPropertiesArchive } from '@/app/actions/propertyActions';
import { listMarketplaceItems, maybeAutoPurgeSoldMedia } from '@/lib/cloudStore';
import { SoldListing } from '@/data/soldListings';
import SoldCatalogClient from './SoldCatalogClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Sold Houses & Items | UniNest',
  description: 'View all student houses leased and marketplace items sold through verified UniNest campus agents.',
};

export default async function SoldPage() {
  // Automatically purge Storage images for sold listings older than 40 days while preserving records permanently
  maybeAutoPurgeSoldMedia(40);

  const [serverSoldHouses, soldItems] = await Promise.all([
    getSoldPropertiesArchive(),
    listMarketplaceItems(['Sold'], false).catch(() => []),
  ]);

  const serverSoldItems: SoldListing[] = soldItems.map((item) => ({
    id: `cloud-sold-${item.listingRef || item.id}`,
    title: item.title,
    kind: 'item' as const,
    subCategory: item.category || 'Marketplace Item',
    price: item.price,
    campus: item.campus,
    campusName: item.campusName || item.campus,
    location: item.location,
    image: item.image || '/images/property-2.svg',
    listingRef: item.listingRef || `UN-SOLD-${item.id}`,
    agentName: item.assignedAgentName || 'Verified UniNest Agent',
    soldAt: 'Sold',
    description: item.description,
    amenitiesOrCondition: [item.condition || 'Verified Listing', 'Agent Handover ✓'],
    mediaPurged: Boolean(item.mediaPurgedAt),
  }));

  return (
    <SoldCatalogClient
      serverSoldHouses={serverSoldHouses}
      serverSoldItems={serverSoldItems}
    />
  );
}
