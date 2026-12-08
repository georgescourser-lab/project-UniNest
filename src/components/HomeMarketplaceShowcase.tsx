'use client';

import { useCallback, useEffect, useState } from 'react';
import { MARKETPLACE_ITEMS, MarketplaceItem } from '@/data/marketplaceItems';
import type { CloudMarketplaceItem } from '@/lib/cloudStore';
import { RESET_EPOCH_ID } from '@/lib/constants';

const CATEGORIES = ['All', 'Appliances', 'Furniture', 'Academic', 'Kitchen', 'Bedding'];

type ShowcaseInput = MarketplaceItem | CloudMarketplaceItem;

function normalizeShowcaseItem(item: ShowcaseInput): MarketplaceItem {
  const anyItem = item as any;
  return {
    id: Number(anyItem.id),
    title: anyItem.title || '',
    category: anyItem.category || 'General',
    price: anyItem.price || '',
    originalPrice: anyItem.originalPrice ?? undefined,
    condition: anyItem.condition || 'Gently Used',
    campus: anyItem.campus || '',
    campusName: anyItem.campusName || anyItem.campus || '',
    location: anyItem.location || '',
    image: anyItem.image || '',
    sellerType: anyItem.sellerType || 'Student Seller',
    listingRef: anyItem.listingRef || '',
    agentName: anyItem.agentName || anyItem.assignedAgentName || undefined,
    description: anyItem.description || '',
    verifiedListing: Boolean(anyItem.verifiedListing ?? anyItem.status === 'Live'),
    postedAt: anyItem.postedAt || 'Recently',
  };
}

function getSoldRefs(): Set<string> {
  const soldRefs = new Set<string>();
  if (typeof window === 'undefined') return soldRefs;
  try {
    const rawSold = localStorage.getItem('uninest_sold_items');
    if (rawSold) {
      const soldArr = JSON.parse(rawSold);
      if (Array.isArray(soldArr)) {
        soldArr.forEach((s: any) => {
          if (s.listingRef) soldRefs.add(String(s.listingRef));
          if (s.id) soldRefs.add(String(s.id));
        });
      }
    }
    const rawDeleted = localStorage.getItem('uninest_deleted_marketplace_refs');
    if (rawDeleted) {
      const delArr = JSON.parse(rawDeleted);
      if (Array.isArray(delArr)) {
        delArr.forEach((r: any) => {
          if (r) soldRefs.add(String(r));
        });
      }
    }
  } catch {}
  return soldRefs;
}

function filterOutSold(items: ShowcaseInput[]): MarketplaceItem[] {
  const soldRefs = getSoldRefs();
  return items
    .filter((item: any) => {
      if (!item || Number(item.id) < RESET_EPOCH_ID) return false;
      if (item.status && String(item.status).toLowerCase() !== 'live') {
        return false;
      }
      if (item.listingRef && soldRefs.has(String(item.listingRef))) return false;
      if (item.id && soldRefs.has(String(item.id))) return false;
      return true;
    })
    .map(normalizeShowcaseItem);
}

export default function HomeMarketplaceShowcase({
  initialItems,
}: {
  initialItems?: ShowcaseInput[];
}) {
  const hasInitial = Array.isArray(initialItems);
  const [activeCategory, setActiveCategory] = useState('All');
  const [selectedItem, setSelectedItem] = useState<MarketplaceItem | null>(null);
  const [liveItems, setLiveItems] = useState<MarketplaceItem[]>(() =>
    hasInitial ? filterOutSold(initialItems) : []
  );
  const [isLoading, setIsLoading] = useState(!hasInitial);

  const loadLiveMarketplace = useCallback(async () => {
    let serverItems: ShowcaseInput[] = [];
    let fetchedFromServer = false;
    try {
      const res = await fetch('/api/marketplace', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.removedRefs) && json.removedRefs.length > 0) {
          try {
            const existingDel = getSoldRefs();
            json.removedRefs.forEach((r: string) => existingDel.add(String(r)));
            localStorage.setItem(
              'uninest_deleted_marketplace_refs',
              JSON.stringify(Array.from(existingDel))
            );
          } catch {}
        }
        if (Array.isArray(json?.items)) {
          serverItems = json.items;
          fetchedFromServer = true;
          try {
            localStorage.setItem(
              'uninest_posted_marketplace_items',
              JSON.stringify(json.items)
            );
          } catch {}
        }
      }
    } catch (e) {
      console.warn('Error fetching live marketplace items:', e);
    }

    if (fetchedFromServer) {
      setLiveItems(filterOutSold(serverItems));
      setIsLoading(false);
      return;
    }

    if (!hasInitial) {
      let localItems: MarketplaceItem[] = [];
      try {
        const stored =
          localStorage.getItem('uninest_posted_marketplace_items') ||
          localStorage.getItem('uninest_public_marketplace_items');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            localItems = parsed;
          }
        }
      } catch (e) {
        console.warn('Error loading marketplace items:', e);
      }

      // Fall back to local + static seeds only when server is unreachable and SSR didn't supply items
      const fallback = filterOutSold([...localItems, ...MARKETPLACE_ITEMS]);
      setLiveItems(fallback);
    }
    setIsLoading(false);
  }, [hasInitial]);

  useEffect(() => {
    if (hasInitial && initialItems) {
      setLiveItems(filterOutSold(initialItems));
      setIsLoading(false);
    } else {
      loadLiveMarketplace();
    }

    const handleItemSold = () => {
      loadLiveMarketplace();
    };

    window.addEventListener('uninest:item-sold', handleItemSold);
    window.addEventListener('storage', handleItemSold);
    window.addEventListener('uninest:live-refresh', handleItemSold);

    return () => {
      window.removeEventListener('uninest:item-sold', handleItemSold);
      window.removeEventListener('storage', handleItemSold);
      window.removeEventListener('uninest:live-refresh', handleItemSold);
    };
  }, [hasInitial, initialItems, loadLiveMarketplace]);

  const filteredItems = (activeCategory === 'All'
    ? liveItems
    : liveItems.filter((item) => item.category.toLowerCase() === activeCategory.toLowerCase())
  ).slice(0, 4);

  const getConditionClass = (cond: string) => {
    const c = cond.toLowerCase();
    if (c.includes('like new')) return 'condition-like-new';
    if (c.includes('gently used')) return 'condition-gently-used';
    return 'condition-good';
  };

  const categoryLabel = (cat: string) =>
    cat === 'All' ? 'All items' : cat === 'Kitchen' ? 'Kitchen & gas' : cat;

  return (
    <section id="marketplace-showcase" className="night section">
      <div className="night-glow" aria-hidden />
      <div className="container" style={{ position: 'relative' }}>
        <div className="rail-head">
          <div>
            <span className="eyebrow on-night">Peer-to-peer student deals</span>
            <h2 className="h1" style={{ marginTop: '1rem', maxWidth: '13ch' }}>
              Furnish it <span className="serif-it accent">second-hand.</span>
            </h2>
            <p className="lead" style={{ marginTop: '1.25rem' }}>
              Pre-loved fridges, desks and mattresses from fellow students. Every handover is inspected and supervised by a UniNest agent.
            </p>
          </div>
          <div className="row">
            <a href="/marketplace.html#sell" className="btn btn-ghost-night">
              + Post item
            </a>
            <a href="/marketplace.html" className="btn btn-accent" data-magnetic>
              Open marketplace
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="arrow" aria-hidden><path d="M7 17 17 7M8 7h9v9" /></svg>
            </a>
          </div>
        </div>

        <div className="marketplace-category-pills" role="tablist" aria-label="Marketplace categories" style={{ marginBottom: '2rem' }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat}
              className={`marketplace-pill home-market-pill ${activeCategory === cat ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat)}
            >
              {categoryLabel(cat)}
            </button>
          ))}
        </div>

        <div className="marketplace-grid" id="homepage-marketplace-items">
          {isLoading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div key={`skeleton-${i}`} className="marketplace-card is-skeleton" style={{ background: 'var(--night-2)', borderColor: 'var(--line-night)' }} aria-hidden>
                  <div className="marketplace-img-wrap sk" style={{ borderRadius: 0 }} />
                  <div className="marketplace-card-content">
                    <div className="sk" style={{ height: '0.7rem', width: '40%' }} />
                    <div className="sk" style={{ height: '1.1rem', width: '85%' }} />
                    <div className="sk" style={{ height: '1.4rem', width: '50%' }} />
                  </div>
                </div>
              ))
            : filteredItems.map((item, i) => (
                <article key={item.id} className="marketplace-card" data-reveal style={{ ['--d' as any]: i * 70 }}>
                  <div className="marketplace-img-wrap" data-cursor="view" data-cursor-label="Peek">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="lazy"
                      onClick={() => setSelectedItem(item)}
                      style={{ cursor: 'pointer' }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=600&q=80';
                      }}
                    />
                    <div className="marketplace-badges-row">
                      <span className={`condition-badge ${getConditionClass(item.condition)}`}>{item.condition}</span>
                      <span className="campus-pill">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
                        {item.campus}
                      </span>
                    </div>
                  </div>
                  <div className="marketplace-card-content">
                    <div className="marketplace-meta-row">
                      <span className="marketplace-category-tag">{item.category}</span>
                      <span>{item.listingRef}</span>
                    </div>
                    <h3 className="marketplace-card-title" title={item.title}>{item.title}</h3>
                    <div className="marketplace-price-box">
                      <span className="marketplace-price">{item.price}</span>
                      {item.originalPrice && <span className="marketplace-original-price">{item.originalPrice}</span>}
                      {item.originalPrice && <span className="marketplace-discount-tag">Save</span>}
                    </div>
                    <p className="marketplace-card-desc">{item.description}</p>
                    <div className="marketplace-card-footer">
                      <div className="marketplace-seller-info" title="Inspected by UniNest Agent • Safe accompanied handover">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
                        Agent verified
                      </div>
                      <div className="marketplace-card-actions">
                        <button type="button" className="btn-marketplace-quickview" onClick={() => setSelectedItem(item)}>
                          Details
                        </button>
                        <a href={`/marketplace.html?inspect=${item.id}`} className="btn btn-primary btn-sm">
                          Book
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
          {!isLoading && filteredItems.length === 0 && (
            <div className="empty-state" style={{ borderColor: 'var(--line-night)', background: 'none' }}>
              <h3>Nothing in {categoryLabel(activeCategory).toLowerCase()} yet</h3>
              <p style={{ color: 'var(--on-night-2)' }}>Be the first — list something and a campus agent will verify it within hours.</p>
              <a href="/marketplace.html#sell" className="btn btn-accent">List an item</a>
            </div>
          )}
        </div>
      </div>

      {selectedItem && (
        <div className="modal-overlay" onClick={() => setSelectedItem(null)} role="dialog" aria-modal="true" aria-label={selectedItem.title}>
          <div className="uni-modal-dialog" style={{ maxWidth: '640px', color: 'var(--ink)' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-media">
              <img src={selectedItem.image} alt={selectedItem.title} />
              <button type="button" className="modal-close" onClick={() => setSelectedItem(null)} aria-label="Close">
                &times;
              </button>
            </div>
            <div className="uni-modal-body" style={{ padding: '1.75rem' }}>
              <div className="row" style={{ gap: '0.5rem' }}>
                <span className="marketplace-category-tag">{selectedItem.category}</span>
                <span className={`condition-badge ${getConditionClass(selectedItem.condition)}`}>{selectedItem.condition}</span>
              </div>
              <h3 className="h3" style={{ margin: '0.75rem 0 0.5rem' }}>{selectedItem.title}</h3>
              <div className="marketplace-price-box" style={{ marginBottom: '1.25rem' }}>
                <span className="marketplace-price" style={{ fontSize: '1.9rem' }}>{selectedItem.price}</span>
                {selectedItem.originalPrice && <span className="marketplace-original-price">{selectedItem.originalPrice}</span>}
              </div>
              <dl className="kv-grid" style={{ margin: '0 0 1.25rem' }}>
                <div><dt>Campus</dt><dd>{selectedItem.campusName}</dd></div>
                <div><dt>Handover hub</dt><dd>{selectedItem.location}</dd></div>
                <div><dt>Verified agent</dt><dd style={{ color: 'var(--blue)' }}>{selectedItem.agentName || 'UniNest Partner Agent'}</dd></div>
                <div><dt>Posted</dt><dd>{selectedItem.postedAt}</dd></div>
              </dl>
              <p style={{ color: 'var(--ink-2)', lineHeight: 1.6, whiteSpace: 'pre-line', marginBottom: '1.5rem' }}>
                {selectedItem.description}
              </p>
              <div className="row">
                <a href={`/marketplace.html?inspect=${selectedItem.id}`} className="btn btn-primary" style={{ flex: 1 }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M16 2v4M8 2v4M3 10h18"></path></svg>
                  Book agent inspection
                </a>
                <button type="button" className="btn btn-secondary" onClick={() => setSelectedItem(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
