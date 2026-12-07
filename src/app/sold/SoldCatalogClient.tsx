"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import TopoCanvas from '@/components/TopoCanvas';
import { INITIAL_SOLD_LISTINGS, SoldListing } from '@/data/soldListings';

interface SoldCatalogClientProps {
  serverSoldHouses?: SoldListing[];
  serverSoldItems?: SoldListing[];
}

const CAMPUSES = ['All', 'KU', 'JKUAT', 'UoN', 'Strathmore', 'USIU', 'Daystar', 'MKU'];

export default function SoldCatalogClient({
  serverSoldHouses = [],
  serverSoldItems = [],
}: SoldCatalogClientProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'house' | 'item'>('all');
  const [selectedCampus, setSelectedCampus] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [clientSoldItems, setClientSoldItems] = useState<SoldListing[]>(serverSoldItems);
  const [selectedListing, setSelectedListing] = useState<SoldListing | null>(null);

  useEffect(() => {
    let cancelled = false;

    const mergeSoldItems = (incoming: SoldListing[]) => {
      if (cancelled || incoming.length === 0) return;
      setClientSoldItems((previous) => {
        const combined = [...incoming, ...previous];
        const seen = new Set<string>();
        return combined.filter((entry) => {
          const key = String(entry.listingRef || entry.id);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      });
    };

    function loadSoldItems() {
      const localItems: SoldListing[] = [];
      try {
      // 1. Read explicitly marked sold items/houses from localStorage
      const rawSold = localStorage.getItem('uninest_sold_items');
      if (rawSold) {
        const parsed = JSON.parse(rawSold);
        if (Array.isArray(parsed)) {
          localItems.push(...parsed);
        }
      }

      // 2. Also check completed marketplace inquiries in localStorage
      const rawInquiries = localStorage.getItem('uninest_agent_inquiries');
      if (rawInquiries) {
        const inquiries = JSON.parse(rawInquiries);
        if (Array.isArray(inquiries)) {
          inquiries
            .filter((inq: any) => inq.status === 'Completed')
            .forEach((inq: any) => {
              const ref = inq.refCode || `UN-SOLD-${inq.itemId}`;
              if (!localItems.some((m) => m.listingRef === ref)) {
                localItems.push({
                  id: `inq-sold-${ref}`,
                  title: inq.itemTitle || 'Student Marketplace Item',
                  kind: 'item',
                  subCategory: 'Marketplace Deal',
                  price: inq.itemPrice || 'Completed Deal',
                  campus: inq.campus || 'Campus',
                  campusName: inq.campus || 'Campus Hub',
                  location: inq.preferredHub || 'Campus Handover Point',
                  image: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&q=80',
                  listingRef: ref,
                  agentName: inq.agentName || 'Verified UniNest Agent',
                  soldAt: 'Handover Completed',
                  description: inq.dealUpdate || 'Handover completed under UniNest agent supervision.',
                  amenitiesOrCondition: ['Agent Handover ✓'],
                });
              }
            });
        }
      }

      } catch (e) {
        console.warn('Could not read local sold items:', e);
      }
      mergeSoldItems(localItems);

      // Also fetch sold items from central cloud store so other devices see them
      fetch('/api/marketplace?status=sold', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled) return;
          if (data && Array.isArray(data.items)) {
            const mapped: SoldListing[] = data.items.map((item: any) => ({
              id: `cloud-sold-${item.listingRef || item.id}`,
              title: item.title,
              kind: 'item' as const,
              subCategory: item.category || 'Marketplace Item',
              price: item.price,
              campus: item.campus,
              campusName: item.campusName || item.campus,
              location: item.location,
              image: item.image,
              listingRef: item.listingRef || `UN-SOLD-${item.id}`,
              agentName: item.assignedAgentName || 'Verified UniNest Agent',
              soldAt: 'Sold',
              description: item.description,
              amenitiesOrCondition: [item.condition || 'Verified Listing'],
            }));
            mergeSoldItems(mapped);
          }
        })
        .catch(() => {});
    }

    loadSoldItems();
    window.addEventListener('uninest:live-refresh', loadSoldItems);
    window.addEventListener('uninest:item-sold', loadSoldItems);
    window.addEventListener('storage', loadSoldItems);

    return () => {
      cancelled = true;
      window.removeEventListener('uninest:live-refresh', loadSoldItems);
      window.removeEventListener('uninest:item-sold', loadSoldItems);
      window.removeEventListener('storage', loadSoldItems);
    };
  }, []);

  const allSoldListings = useMemo(() => {
    const combined = [
      ...serverSoldHouses,
      ...serverSoldItems,
      ...clientSoldItems,
      ...INITIAL_SOLD_LISTINGS,
    ];
    const seenRefs = new Set<string>();
    return combined.filter((entry) => {
      const key = entry.listingRef || entry.id;
      if (seenRefs.has(key)) return false;
      seenRefs.add(key);
      return true;
    });
  }, [serverSoldHouses, serverSoldItems, clientSoldItems]);

  const totalHousesSold = useMemo(
    () => allSoldListings.filter((i) => i.kind === 'house').length,
    [allSoldListings]
  );
  const totalItemsSold = useMemo(
    () => allSoldListings.filter((i) => i.kind === 'item').length,
    [allSoldListings]
  );

  const filteredListings = useMemo(() => {
    return allSoldListings.filter((item) => {
      if (activeTab !== 'all' && item.kind !== activeTab) return false;
      if (
        selectedCampus !== 'All' &&
        item.campus.toLowerCase() !== selectedCampus.toLowerCase() &&
        !item.location.toLowerCase().includes(selectedCampus.toLowerCase())
      ) {
        return false;
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchLoc = item.location.toLowerCase().includes(q);
        const matchSub = item.subCategory.toLowerCase().includes(q);
        const matchRef = item.listingRef.toLowerCase().includes(q);
        const matchAgent = item.agentName.toLowerCase().includes(q);
        if (!matchTitle && !matchLoc && !matchSub && !matchRef && !matchAgent) {
          return false;
        }
      }
      return true;
    });
  }, [allSoldListings, activeTab, selectedCampus, searchQuery]);

  return (
    <div style={{ minHeight: '100vh' }}>
      {/* Hero */}
      <section className="night sold-hero" style={{ marginTop: '5.25rem' }}>
        <div className="night-glow" aria-hidden />
        <TopoCanvas variant="night" fade={false} density={12} />
        <div className="container" style={{ position: 'relative', zIndex: 1 }}>
          <span className="eyebrow on-night">Verified completed transactions</span>
          <h1 className="display" style={{ marginTop: '1.25rem', maxWidth: '11ch' }}>
            The <span className="serif-it accent">sold</span> archive.
          </h1>
          <p className="lead" style={{ marginTop: '1.5rem', maxWidth: '52ch' }}>
            Houses leased and second-hand items sold through UniNest&apos;s verified campus agents. Proof the path works.
          </p>

          <div className="sold-stats">
            <div>
              <div className="stat-num">{allSoldListings.length}</div>
              <div className="stat-label">Total closed</div>
            </div>
            <div>
              <div className="stat-num" style={{ color: 'var(--sky)' }}>{totalHousesSold}</div>
              <div className="stat-label">Houses taken</div>
            </div>
            <div>
              <div className="stat-num" style={{ color: 'var(--orange)' }}>{totalItemsSold}</div>
              <div className="stat-label">Items sold</div>
            </div>
          </div>
        </div>
      </section>

      <div className="container" style={{ paddingTop: 'clamp(2rem, 1.5rem + 2vw, 3.5rem)' }}>
        {/* Toolbar */}
        <div className="toolbar" role="search">
          <div className="seg" role="tablist" aria-label="Listing type">
            {([
              ['all', 'All', allSoldListings.length],
              ['house', 'Houses', totalHousesSold],
              ['item', 'Items', totalItemsSold],
            ] as const).map(([key, label, n]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={`seg-btn ${activeTab === key ? 'active' : ''}`}
              >
                {label}
                <span className="n">{n}</span>
              </button>
            ))}
          </div>
          <label className="toolbar-search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden style={{ color: 'var(--ink-3)', flex: 'none' }}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search house, item, ref, or agent…"
              aria-label="Search sold listings"
            />
          </label>
          <select value={selectedCampus} onChange={(e) => setSelectedCampus(e.target.value)} aria-label="Campus">
            {CAMPUSES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All campuses' : c}
              </option>
            ))}
          </select>
        </div>

        <div className="row" style={{ justifyContent: 'space-between', marginBottom: '1.5rem', fontSize: '0.88rem' }}>
          <span className="muted">
            Showing <strong style={{ color: 'var(--ink)' }}>{filteredListings.length}</strong> completed{' '}
            {filteredListings.length === 1 ? 'listing' : 'listings'}
          </span>
          <div className="row" style={{ gap: '1.25rem' }}>
            <Link href="/search" className="link-underline accent-blue">Available houses →</Link>
            <a href="/marketplace.html" className="link-underline accent-blue">Available items →</a>
          </div>
        </div>

        {filteredListings.length === 0 ? (
          <div className="empty-state">
            <h3>No matching sold listings</h3>
            <p>Try clearing your search or switching the category filter.</p>
            <button
              type="button"
              onClick={() => {
                setActiveTab('all');
                setSelectedCampus('All');
                setSearchQuery('');
              }}
              className="btn btn-secondary"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="marketplace-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }}>
            {filteredListings.map((item, i) => {
              const isHouse = item.kind === 'house';
              return (
                <article key={item.id} className="sold-card" data-reveal style={{ ['--d' as any]: (i % 4) * 60 }}>
                  <div className="media">
                    <img
                      src={item.image || 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&q=80'}
                      alt={item.title}
                      loading="lazy"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src =
                          'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&q=80';
                      }}
                    />
                    <div className="top">
                      <span className={`badge ${isHouse ? 'badge-blue' : 'badge-orange'}`}>
                        {isHouse ? 'House' : 'Item'} · {item.subCategory}
                      </span>
                      <span className="badge badge-glass">{item.campus}</span>
                    </div>
                    <span className="sold-stamp">{isHouse ? 'Taken' : 'Sold'} ✓</span>
                  </div>
                  <div className="body">
                    <div className="ref">
                      <span>{item.listingRef}</span>
                      <span style={{ color: 'var(--green)' }}>{item.soldAt}</span>
                    </div>
                    <h3>{item.title}</h3>
                    <div className="row" style={{ gap: '0.5rem', alignItems: 'baseline' }}>
                      <span className="price">{item.price}</span>
                      {item.originalPrice && <span className="marketplace-original-price">{item.originalPrice}</span>}
                    </div>
                    <span className="small muted">{item.location}</span>
                    <p className="small muted clamp-2">{item.description}</p>
                    {item.amenitiesOrCondition && item.amenitiesOrCondition.length > 0 && (
                      <div className="row" style={{ gap: '0.35rem', marginTop: '0.25rem' }}>
                        {item.amenitiesOrCondition.slice(0, 3).map((tag, idx) => (
                          <span key={idx} className="chip">{tag}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="foot">
                    <span>
                      Closed by <strong>{item.agentName}</strong>
                    </span>
                    <button type="button" onClick={() => setSelectedListing(item)} className="btn-marketplace-quickview">
                      View deal
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {selectedListing && (
        <div className="modal-overlay" onClick={() => setSelectedListing(null)} role="dialog" aria-modal="true" aria-label={selectedListing.title}>
          <div className="uni-modal-dialog" style={{ maxWidth: '600px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-media">
              <img src={selectedListing.image} alt={selectedListing.title} />
              <button type="button" className="modal-close" onClick={() => setSelectedListing(null)} aria-label="Close">
                &times;
              </button>
              <span className="sold-stamp">
                {selectedListing.kind === 'house' ? 'House taken ✓' : 'Item sold ✓'}
              </span>
            </div>
            <div className="uni-modal-body" style={{ padding: '1.75rem' }}>
              <span className="eyebrow">
                {selectedListing.listingRef} · {selectedListing.soldAt}
              </span>
              <h3 className="h3" style={{ margin: '0.75rem 0 0.4rem' }}>{selectedListing.title}</h3>
              <div className="marketplace-price" style={{ fontSize: '1.8rem', marginBottom: '1.25rem' }}>
                {selectedListing.price}
              </div>
              <dl className="kv-grid" style={{ margin: '0 0 1.25rem' }}>
                <div><dt>Category</dt><dd>{selectedListing.subCategory}</dd></div>
                <div><dt>Campus</dt><dd>{selectedListing.campusName}</dd></div>
                <div><dt>Location</dt><dd>{selectedListing.location}</dd></div>
                <div><dt>Verified agent</dt><dd>{selectedListing.agentName}</dd></div>
              </dl>
              <p style={{ color: 'var(--ink-2)', lineHeight: 1.6, marginBottom: '1.5rem' }}>
                {selectedListing.description}
              </p>
              <div className="row">
                <Link
                  href={selectedListing.kind === 'house' ? '/search' : '/marketplace.html'}
                  className="btn btn-primary"
                >
                  {selectedListing.kind === 'house' ? 'Find similar houses' : 'Browse marketplace'}
                </Link>
                <button type="button" onClick={() => setSelectedListing(null)} className="btn btn-secondary">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
