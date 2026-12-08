'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Agent } from '@/lib/access';
import type { CloudInquiry, CloudMarketplaceItem, CloudProperty } from '@/lib/cloudStore';
import { archiveProperty, deleteProperty, markPropertyAsSold, updateProperty } from '@/app/actions/propertyActions';
import { updateInquiryStatus } from '@/app/actions/adminActions';
import { buildWhatsAppUrl } from '@/lib/whatsapp';
import AgentProfileSettings from '@/components/AgentProfileSettings';
import { ArrowUpRight, Plus } from '@/components/Icons';

type Tab = 'houses' | 'marketplace' | 'inquiries' | 'settings';
type HouseFilter = 'all' | 'active' | 'archived' | 'sold';

const PROPERTY_TYPES = ['Bedsitter', 'Single Room', 'Studio', '1 Bedroom', '2 Bedroom'];
const INQUIRY_STATUSES = [
  'Pending Agent Confirmation',
  'Pending Agent Review',
  'Confirmed',
  'Viewing Scheduled',
  'Completed',
  'Cancelled',
];

export default function AgentWorkspaceClient({
  agent,
  isSuperAdmin,
  initialProperties,
  initialMarketplace,
  initialInquiries,
}: {
  agent: Agent;
  isSuperAdmin: boolean;
  initialProperties: CloudProperty[];
  initialMarketplace: CloudMarketplaceItem[];
  initialInquiries: CloudInquiry[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('houses');
  const [houseFilter, setHouseFilter] = useState<HouseFilter>('all');
  const [marketFilter, setMarketFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [properties, setProperties] = useState<CloudProperty[]>(initialProperties);
  const [marketplace, setMarketplace] = useState<CloudMarketplaceItem[]>(initialMarketplace);
  const [inquiries, setInquiries] = useState<CloudInquiry[]>(initialInquiries);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    type: 'Bedsitter',
    rent: '',
    location: '',
    distance: '',
    campus: '',
    description: '',
  });

  const [inqDrafts, setInqDrafts] = useState<Record<string, { status: string; dealUpdate: string; agentNotes: string }>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const flash = (kind: 'success' | 'error', text: string) => {
    setFeedback({ kind, text });
  };

  const stats = useMemo(() => {
    const activeHouses = properties.filter((p) => !p.is_sold && !p.is_archived).length;
    const archivedHouses = properties.filter((p) => !p.is_sold && p.is_archived).length;
    const soldHouses = properties.filter((p) => p.is_sold).length;
    const pendingMarket = marketplace.filter((m) => m.status === 'Pending Agent Verification').length;
    const openInquiries = inquiries.filter((i) => i.status !== 'Completed' && i.status !== 'Cancelled').length;
    return { activeHouses, archivedHouses, soldHouses, pendingMarket, openInquiries };
  }, [properties, marketplace, inquiries]);

  const filteredProperties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return properties.filter((p) => {
      if (houseFilter === 'active' && (p.is_sold || p.is_archived)) return false;
      if (houseFilter === 'archived' && (!p.is_archived || p.is_sold)) return false;
      if (houseFilter === 'sold' && !p.is_sold) return false;
      if (q) {
        const hay = `${p.title} ${p.location} ${p.campus || ''} ${p.type} ${p.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [properties, houseFilter, search]);

  const filteredMarketplace = useMemo(() => {
    const q = search.trim().toLowerCase();
    return marketplace.filter((m) => {
      if (marketFilter !== 'all' && m.status.toLowerCase() !== marketFilter.toLowerCase()) return false;
      if (q) {
        const hay = `${m.title} ${m.listingRef} ${m.campus} ${m.category} ${m.ownerLegalName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [marketplace, marketFilter, search]);

  const startEdit = (p: CloudProperty) => {
    setEditingId(p.id);
    setEditForm({
      title: p.title || '',
      type: p.type || 'Bedsitter',
      rent: p.rent || '',
      location: p.location || '',
      distance: p.distance || '',
      campus: p.campus || '',
      description: p.description || '',
    });
  };

  const handleSaveEdit = async (id: number) => {
    setBusyKey(`edit-${id}`);
    setFeedback(null);
    const res = await updateProperty(id, editForm);
    setBusyKey(null);
    if (res?.error) {
      flash('error', res.error);
      return;
    }
    if (res?.property) {
      setProperties((prev) => prev.map((p) => (p.id === id ? res.property! : p)));
    }
    setEditingId(null);
    flash('success', 'Listing updated.');
    router.refresh();
  };

  const handleArchive = async (id: number, archived: boolean) => {
    setBusyKey(`arch-${id}`);
    setFeedback(null);
    const res = await archiveProperty(id, archived);
    setBusyKey(null);
    if (res?.error) {
      flash('error', res.error);
      return;
    }
    setProperties((prev) =>
      prev.map((p) => (p.id === id ? { ...p, is_archived: archived, archived_at: archived ? new Date().toISOString() : null } : p))
    );
    flash('success', archived ? 'Listing archived (hidden from public search).' : 'Listing restored to live search.');
    router.refresh();
  };

  const handleMarkSold = async (id: number) => {
    if (!confirm('Mark this house as Sold / Taken? Heavy videos and extra gallery photos will be cleaned up while the sold record stays permanently on /sold.')) {
      return;
    }
    setBusyKey(`sold-${id}`);
    setFeedback(null);
    const res = await markPropertyAsSold(id);
    setBusyKey(null);
    if (res?.error) {
      flash('error', res.error);
      return;
    }
    setProperties((prev) =>
      prev.map((p) => (p.id === id ? { ...p, is_sold: true, sold_at: new Date().toISOString() } : p))
    );
    flash('success', 'House marked as Sold / Taken and moved to the /sold archive.');
    router.refresh();
  };

  const handleDeleteProperty = async (id: number) => {
    if (!isSuperAdmin) return;
    if (!confirm('Permanently delete this property? This cannot be undone.')) return;
    setBusyKey(`del-${id}`);
    setFeedback(null);
    const res = await deleteProperty(id);
    setBusyKey(null);
    if (res?.error) {
      flash('error', res.error);
      return;
    }
    setProperties((prev) => prev.filter((p) => p.id !== id));
    flash('success', 'Property permanently deleted.');
    router.refresh();
  };

  const handleMarketAction = async (
    item: CloudMarketplaceItem,
    action: 'approve' | 'reject' | 'archive' | 'unarchive' | 'sold'
  ) => {
    setBusyKey(`mkt-${item.id}-${action}`);
    setFeedback(null);
    try {
      const res = await fetch('/api/marketplace', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, listingRef: item.listingRef, action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        flash('error', json?.error || 'Could not update marketplace item.');
      } else if (json?.item) {
        setMarketplace((prev) => prev.map((m) => (m.id === item.id ? json.item : m)));
        flash('success', `Updated ${item.title} (${action}).`);
        router.refresh();
      }
    } catch {
      flash('error', 'Network error updating marketplace item.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteMarket = async (item: CloudMarketplaceItem) => {
    if (!isSuperAdmin) return;
    if (!confirm(`Permanently delete marketplace item "${item.title}"?`)) return;
    setBusyKey(`mkt-del-${item.id}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/marketplace?id=${encodeURIComponent(String(item.id))}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        flash('error', json?.error || 'Could not delete item.');
      } else {
        setMarketplace((prev) => prev.filter((m) => m.id !== item.id));
        flash('success', 'Marketplace item permanently deleted.');
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveInquiry = async (inq: CloudInquiry) => {
    const draft = inqDrafts[inq.refCode] || {
      status: inq.status,
      dealUpdate: inq.dealUpdate || '',
      agentNotes: inq.agentNotes || '',
    };
    setBusyKey(`inq-${inq.refCode}`);
    setFeedback(null);
    const res = await updateInquiryStatus(inq.refCode, draft);
    setBusyKey(null);
    if (res?.error) {
      flash('error', res.error);
      return;
    }
    if (res?.inquiry) {
      setInquiries((prev) => prev.map((x) => (x.refCode === inq.refCode ? res.inquiry! : x)));
    }
    flash('success', `Saved update for ${inq.refCode}.`);
    router.refresh();
  };

  return (
    <div className="container page-top" style={{ paddingBottom: '4rem' }}>
      <header className="page-head">
        <div>
          <span className="eyebrow keep">
            {isSuperAdmin ? 'Super Admin · Agent Workspace' : `Verified Agent · ${agent.name}`}
          </span>
          <h1 className="h1">
            Agent <span className="serif-it accent">workspace</span>
          </h1>
          <p className="lead">
            Edit, archive, or close your house listings, verify student marketplace items, and manage viewing inquiries.
          </p>
          <div className="row" style={{ marginTop: '1.25rem', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Link href="/post-property" className="btn btn-accent">
              <Plus size={16} /> Post a house
            </Link>
            <Link href="/sold" className="btn btn-secondary">
              Sold archive <ArrowUpRight size={14} />
            </Link>
            {isSuperAdmin && (
              <Link href="/admin" className="btn btn-ink">
                Super Admin Console <ArrowUpRight size={14} />
              </Link>
            )}
          </div>
        </div>
        <div className="page-head-right">
          <div className="page-head-count">{String(stats.activeHouses).padStart(2, '0')}</div>
          <div className="eyebrow no-pin keep" style={{ marginTop: '0.75rem' }}>live houses</div>
        </div>
      </header>

      <div className="tiles" style={{ marginBottom: '2rem' }}>
        <div className="tile">
          <span className="eyebrow no-pin">Active houses</span>
          <div className="num">{stats.activeHouses}</div>
          <div className="tile-foot">{stats.archivedHouses} archived</div>
        </div>
        <div className="tile">
          <span className="eyebrow no-pin">Houses sold</span>
          <div className="num">{stats.soldHouses}</div>
          <div className="tile-foot">Kept permanently on /sold</div>
        </div>
        <div className="tile">
          <span className="eyebrow no-pin">Pending items</span>
          <div className="num">{stats.pendingMarket}</div>
          <div className="tile-foot">Awaiting verification</div>
        </div>
        <div className="tile">
          <span className="eyebrow no-pin">Open inquiries</span>
          <div className="num">{stats.openInquiries}</div>
          <div className="tile-foot">{inquiries.length} total requests</div>
        </div>
      </div>

      {feedback && (
        <div
          className={`alert ${feedback.kind === 'error' ? 'alert-error' : 'alert-success'}`}
          role="status"
          style={{ marginBottom: '1.5rem' }}
        >
          {feedback.text}
        </div>
      )}

      <div className="toolbar" style={{ marginBottom: '1.75rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div className="seg" role="tablist" aria-label="Agent workspace sections">
          {([
            ['houses', 'Houses', properties.length],
            ['marketplace', 'Marketplace', marketplace.length],
            ['inquiries', 'Inquiries', inquiries.length],
            ['settings', 'WhatsApp & Profile', null],
          ] as const).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`seg-btn ${tab === key ? 'active' : ''}`}
            >
              {label}
              {count != null && <span className="n">{count}</span>}
            </button>
          ))}
        </div>

        {(tab === 'houses' || tab === 'marketplace') && (
          <label className="toolbar-search">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'houses' ? 'Search title, location, campus…' : 'Search item, ref, seller…'}
              aria-label="Search workspace"
            />
          </label>
        )}
      </div>

      {tab === 'houses' && (
        <section>
          <div className="row" style={{ gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            {(['all', 'active', 'archived', 'sold'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setHouseFilter(f)}
                className={`btn btn-sm ${houseFilter === f ? 'btn-ink' : 'btn-secondary'}`}
              >
                {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
            {!isSuperAdmin && (
              <span className="small muted" style={{ marginLeft: 'auto' }}>
                Verified agents can edit, archive, or mark sold. Permanent deletion is Super Admin only.
              </span>
            )}
          </div>

          {filteredProperties.length === 0 ? (
            <div className="empty-state">
              <h3>No house listings here</h3>
              <p>Post a new vacant student house or switch the status filter above.</p>
              <Link href="/post-property" className="btn btn-accent">+ Post a house</Link>
            </div>
          ) : (
            <div className="form-grid" style={{ gap: '1rem' }}>
              {filteredProperties.map((p) => {
                const isEditing = editingId === p.id;
                const statusBadge = p.is_sold
                  ? { cls: 'badge-green', label: 'Sold / Taken' }
                  : p.is_archived
                    ? { cls: 'badge-amber', label: 'Archived' }
                    : { cls: 'badge-blue', label: 'Live' };

                return (
                  <article key={p.id} className="form-block" style={{ padding: '1.25rem' }}>
                    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flex: '1 1 280px' }}>
                        <img
                          src={p.image || '/images/property-2.svg'}
                          alt={p.title}
                          style={{ width: 78, height: 78, objectFit: 'cover', borderRadius: 'var(--r-sm)', flex: 'none' }}
                        />
                        <div>
                          <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                            <span className={`badge ${statusBadge.cls}`}>{statusBadge.label}</span>
                            <span className="badge badge-mono">REF {String(p.id).slice(-4)}</span>
                            {p.campus && <span className="badge">{p.campus}</span>}
                          </div>
                          <h3 className="h4" style={{ marginTop: '0.4rem' }}>{p.title}</h3>
                          <p className="small muted">
                            {p.type} · <strong>{p.rent}</strong> · {p.location}
                            {p.distance ? ` · ${p.distance}` : ''}
                            {p.agents?.name ? ` · Agent: ${p.agents.name}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                        {!p.is_sold && !p.is_archived && (
                          <Link href={`/property/${p.id}`} className="btn btn-secondary btn-sm">
                            View <ArrowUpRight size={13} />
                          </Link>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => (isEditing ? setEditingId(null) : startEdit(p))}
                        >
                          {isEditing ? 'Close edit' : 'Edit'}
                        </button>
                        {!p.is_sold && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busyKey === `arch-${p.id}`}
                            onClick={() => handleArchive(p.id, !p.is_archived)}
                          >
                            {p.is_archived ? 'Restore live' : 'Archive'}
                          </button>
                        )}
                        {!p.is_sold && (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            disabled={busyKey === `sold-${p.id}`}
                            onClick={() => handleMarkSold(p.id)}
                          >
                            Mark sold
                          </button>
                        )}
                        {isSuperAdmin && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={busyKey === `del-${p.id}`}
                            onClick={() => handleDeleteProperty(p.id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="form-grid" style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid var(--line)' }}>
                        <div className="form-row-2">
                          <label className="field">
                            <span>Title</span>
                            <input
                              type="text"
                              value={editForm.title}
                              onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                            />
                          </label>
                          <label className="field">
                            <span>Type</span>
                            <select
                              value={editForm.type}
                              onChange={(e) => setEditForm((f) => ({ ...f, type: e.target.value }))}
                            >
                              {PROPERTY_TYPES.map((t) => (
                                <option key={t} value={t}>{t}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <div className="form-row-2">
                          <label className="field">
                            <span>Monthly rent</span>
                            <input
                              type="text"
                              value={editForm.rent}
                              onChange={(e) => setEditForm((f) => ({ ...f, rent: e.target.value }))}
                            />
                          </label>
                          <label className="field">
                            <span>Location</span>
                            <input
                              type="text"
                              value={editForm.location}
                              onChange={(e) => setEditForm((f) => ({ ...f, location: e.target.value }))}
                            />
                          </label>
                        </div>
                        <div className="form-row-2">
                          <label className="field">
                            <span>Distance to campus</span>
                            <input
                              type="text"
                              value={editForm.distance}
                              onChange={(e) => setEditForm((f) => ({ ...f, distance: e.target.value }))}
                            />
                          </label>
                          <label className="field">
                            <span>Campus code</span>
                            <input
                              type="text"
                              value={editForm.campus}
                              onChange={(e) => setEditForm((f) => ({ ...f, campus: e.target.value }))}
                              placeholder="KU, JKUAT, UoN…"
                            />
                          </label>
                        </div>
                        <label className="field">
                          <span>Description</span>
                          <textarea
                            rows={3}
                            value={editForm.description}
                            onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                          />
                        </label>
                        <div className="row" style={{ gap: '0.5rem' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyKey === `edit-${p.id}`}
                            onClick={() => handleSaveEdit(p.id)}
                          >
                            {busyKey === `edit-${p.id}` ? 'Saving…' : 'Save changes'}
                          </button>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'marketplace' && (
        <section>
          <div className="row" style={{ gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            {['all', 'Pending Agent Verification', 'Live', 'Archived', 'Sold', 'Rejected'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setMarketFilter(st)}
                className={`btn btn-sm ${marketFilter === st ? 'btn-ink' : 'btn-secondary'}`}
              >
                {st === 'all' ? 'All' : st === 'Pending Agent Verification' ? 'Pending' : st}
              </button>
            ))}
          </div>

          {filteredMarketplace.length === 0 ? (
            <div className="empty-state">
              <h3>No marketplace items in this view</h3>
              <p>Student submissions awaiting verification and live items appear here.</p>
            </div>
          ) : (
            <div className="form-grid" style={{ gap: '1rem' }}>
              {filteredMarketplace.map((item) => {
                const sellerWa = buildWhatsAppUrl(
                  item.ownerPhone,
                  `Hi ${item.ownerLegalName || 'there'}, this is ${agent.name} from UniNest regarding your listing "${item.title}" (${item.listingRef}).`
                );
                return (
                  <article key={item.id} className="form-block" style={{ padding: '1.25rem' }}>
                    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flex: '1 1 280px' }}>
                        <img
                          src={item.image || '/images/property-2.svg'}
                          alt={item.title}
                          style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 'var(--r-sm)', flex: 'none' }}
                        />
                        <div>
                          <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span className={`badge ${item.status === 'Live' ? 'badge-blue' : item.status === 'Sold' ? 'badge-green' : 'badge-amber'}`}>
                              {item.status}
                            </span>
                            <span className="badge badge-mono">{item.listingRef}</span>
                            <span className="badge">{item.campus}</span>
                          </div>
                          <h3 className="h4" style={{ marginTop: '0.4rem' }}>{item.title}</h3>
                          <p className="small muted">
                            <strong>{item.price}</strong> · {item.category} · {item.condition} · {item.location}
                          </p>
                          {(item.ownerLegalName || item.ownerPhone || item.ownerEmail) && (
                            <p className="small muted" style={{ marginTop: '0.25rem' }}>
                              Seller: {item.ownerLegalName || 'Student'}
                              {item.ownerPhone ? ` · ${item.ownerPhone}` : ''}
                              {item.ownerEmail ? ` · ${item.ownerEmail}` : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                        {sellerWa && (
                          <a href={sellerWa} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                            WhatsApp seller <ArrowUpRight size={13} />
                          </a>
                        )}
                        {item.status === 'Pending Agent Verification' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              disabled={busyKey === `mkt-${item.id}-approve`}
                              onClick={() => handleMarketAction(item, 'approve')}
                            >
                              Approve live
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busyKey === `mkt-${item.id}-reject`}
                              onClick={() => handleMarketAction(item, 'reject')}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {item.status === 'Live' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busyKey === `mkt-${item.id}-archive`}
                              onClick={() => handleMarketAction(item, 'archive')}
                            >
                              Archive
                            </button>
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              disabled={busyKey === `mkt-${item.id}-sold`}
                              onClick={() => handleMarketAction(item, 'sold')}
                            >
                              Mark sold
                            </button>
                          </>
                        )}
                        {item.status === 'Archived' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busyKey === `mkt-${item.id}-unarchive`}
                            onClick={() => handleMarketAction(item, 'unarchive')}
                          >
                            Restore live
                          </button>
                        )}
                        {isSuperAdmin && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={busyKey === `mkt-del-${item.id}`}
                            onClick={() => handleDeleteMarket(item)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'inquiries' && (
        <section>
          {inquiries.length === 0 ? (
            <div className="empty-state">
              <h3>No client inquiries yet</h3>
              <p>Viewing requests and marketplace handover appointments appear here automatically.</p>
            </div>
          ) : (
            <div className="form-grid" style={{ gap: '1rem' }}>
              {inquiries.map((inq) => {
                const draft = inqDrafts[inq.refCode] || {
                  status: inq.status || 'Pending Agent Confirmation',
                  dealUpdate: inq.dealUpdate || '',
                  agentNotes: inq.agentNotes || '',
                };
                const clientWa = buildWhatsAppUrl(
                  inq.clientPhone,
                  `Hi ${inq.clientName}, this is ${agent.name} from UniNest confirming your request ${inq.refCode} for "${inq.itemTitle}".`
                );

                return (
                  <article key={inq.refCode} className="form-block" style={{ padding: '1.25rem' }}>
                    <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
                      <div>
                        <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span className="badge badge-mono">{inq.refCode}</span>
                          <span className="badge badge-blue">{inq.kind === 'marketplace' ? 'Marketplace' : 'Property'}</span>
                          <span className="badge badge-amber">{inq.status}</span>
                        </div>
                        <h3 className="h4" style={{ marginTop: '0.45rem' }}>{inq.itemTitle}</h3>
                        <p className="small muted">
                          Client: <strong>{inq.clientName}</strong> · {inq.clientPhone}
                          {inq.clientEmail ? ` · ${inq.clientEmail}` : ''} · Slot: {inq.preferredDate} ({inq.preferredTime})
                        </p>
                      </div>
                      {clientWa && (
                        <a href={clientWa} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                          WhatsApp client <ArrowUpRight size={13} />
                        </a>
                      )}
                    </div>

                    <div className="form-grid" style={{ gap: '0.75rem' }}>
                      <div className="form-row-2">
                        <label className="field">
                          <span>Status</span>
                          <select
                            value={draft.status}
                            onChange={(e) =>
                              setInqDrafts((prev) => ({
                                ...prev,
                                [inq.refCode]: { ...draft, status: e.target.value },
                              }))
                            }
                          >
                            {INQUIRY_STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span>Internal notes</span>
                          <input
                            type="text"
                            value={draft.agentNotes}
                            onChange={(e) =>
                              setInqDrafts((prev) => ({
                                ...prev,
                                [inq.refCode]: { ...draft, agentNotes: e.target.value },
                              }))
                            }
                            placeholder="Private agent note…"
                          />
                        </label>
                      </div>
                      <label className="field">
                        <span>Live student update</span>
                        <input
                          type="text"
                          value={draft.dealUpdate}
                          onChange={(e) =>
                            setInqDrafts((prev) => ({
                              ...prev,
                              [inq.refCode]: { ...draft, dealUpdate: e.target.value },
                            }))
                          }
                          placeholder="Visible to the student on their tracker…"
                        />
                      </label>
                      <div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyKey === `inq-${inq.refCode}`}
                          onClick={() => handleSaveInquiry(inq)}
                        >
                          {busyKey === `inq-${inq.refCode}` ? 'Saving…' : 'Save update'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'settings' && <AgentProfileSettings agent={agent} showPurge={isSuperAdmin} />}
    </div>
  );
}
