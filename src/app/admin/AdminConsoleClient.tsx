'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Agent } from '@/lib/access';
import type { CloudInquiry, CloudMarketplaceItem, CloudProperty } from '@/lib/cloudStore';
import {
  adminUpdateAgent,
  demoteAgentToStudent,
  promoteUserToAgent,
  updateInquiryStatus,
  type AdminUserRecord,
} from '@/app/actions/adminActions';
import { archiveProperty, deleteProperty, markPropertyAsSold } from '@/app/actions/propertyActions';
import { buildWhatsAppUrl, formatWhatsAppDisplay } from '@/lib/whatsapp';
import { ArrowUpRight, Plus } from '@/components/Icons';

type AdminTab = 'overview' | 'properties' | 'marketplace' | 'inquiries' | 'users';

const INQUIRY_STATUSES = [
  'Pending Agent Confirmation',
  'Pending Agent Review',
  'Confirmed',
  'Viewing Scheduled',
  'Completed',
  'Cancelled',
];

export default function AdminConsoleClient({
  adminEmail,
  initialUsers,
  initialAgents,
  initialProperties,
  initialMarketplace,
  initialInquiries,
}: {
  adminEmail: string;
  initialUsers: AdminUserRecord[];
  initialAgents: Agent[];
  initialProperties: CloudProperty[];
  initialMarketplace: CloudMarketplaceItem[];
  initialInquiries: CloudInquiry[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [search, setSearch] = useState('');

  const [users, setUsers] = useState<AdminUserRecord[]>(initialUsers);
  const [agents, setAgents] = useState<Agent[]>(initialAgents);
  const [properties, setProperties] = useState<CloudProperty[]>(initialProperties);
  const [marketplace, setMarketplace] = useState<CloudMarketplaceItem[]>(initialMarketplace);
  const [inquiries, setInquiries] = useState<CloudInquiry[]>(initialInquiries);

  const [agentDrafts, setAgentDrafts] = useState<Record<number, { name: string; whatsapp: string; campus: string }>>({});
  const [inqDrafts, setInqDrafts] = useState<
    Record<string, { status: string; dealUpdate: string; agentNotes: string; agentName: string }>
  >({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const activeAgents = useMemo(() => agents.filter((a) => a.is_active !== false), [agents]);

  const stats = useMemo(() => {
    const activeHouses = properties.filter((p) => !p.is_sold && !p.is_archived).length;
    const archivedHouses = properties.filter((p) => !p.is_sold && p.is_archived).length;
    const soldHouses = properties.filter((p) => p.is_sold).length;
    const liveMarket = marketplace.filter((m) => m.status === 'Live').length;
    const pendingMarket = marketplace.filter((m) => m.status === 'Pending Agent Verification').length;
    const soldMarket = marketplace.filter((m) => m.status === 'Sold').length;
    return {
      totalUsers: users.length,
      activeAgents: activeAgents.length,
      activeHouses,
      archivedHouses,
      soldHouses,
      liveMarket,
      pendingMarket,
      soldMarket,
      totalInquiries: inquiries.length,
    };
  }, [users, activeAgents, properties, marketplace, inquiries]);

  const handlePurge40d = async () => {
    setBusyKey('purge-40d');
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/purge-sold-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ olderThanDays: 40 }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ kind: 'error', text: json?.error || 'Could not purge sold media.' });
      } else {
        setFeedback({
          kind: 'success',
          text: `Purged ${json.filesDeleted ?? 0} Storage file(s) from ${json.propertiesPurged ?? 0} sold house(s) and ${json.itemsPurged ?? 0} sold item(s) older than 40 days. All ledger records remain intact.`,
        });
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handlePromote = async (u: AdminUserRecord) => {
    setBusyKey(`promote-${u.id}`);
    setFeedback(null);
    const res = await promoteUserToAgent(u.id);
    setBusyKey(null);
    if (res?.error) {
      setFeedback({ kind: 'error', text: res.error });
      return;
    }
    setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, role: 'agent' } : x)));
    setFeedback({ kind: 'success', text: `${u.email} promoted to Verified Agent.` });
    router.refresh();
  };

  const handleDemote = async (a: Agent) => {
    if (!confirm(`Demote ${a.name} (${a.email}) back to Student?`)) return;
    setBusyKey(`demote-${a.id}`);
    setFeedback(null);
    const res = await demoteAgentToStudent(a.id);
    setBusyKey(null);
    if (res?.error) {
      setFeedback({ kind: 'error', text: res.error });
      return;
    }
    setAgents((prev) => prev.map((x) => (x.id === a.id ? { ...x, is_active: false } : x)));
    if (a.email) {
      setUsers((prev) =>
        prev.map((u) => (u.email.toLowerCase() === a.email!.toLowerCase() ? { ...u, role: 'student' } : u))
      );
    }
    setFeedback({ kind: 'success', text: `${a.name} demoted to Student.` });
    router.refresh();
  };

  const handleSaveAgent = async (a: Agent) => {
    const draft = agentDrafts[a.id] || {
      name: a.name || '',
      whatsapp: formatWhatsAppDisplay(a.whatsapp) || '',
      campus: a.campus || '',
    };
    setBusyKey(`save-agent-${a.id}`);
    setFeedback(null);
    const res = await adminUpdateAgent(a.id, draft);
    setBusyKey(null);
    if (res?.error) {
      setFeedback({ kind: 'error', text: res.error });
      return;
    }
    setAgents((prev) =>
      prev.map((x) =>
        x.id === a.id ? { ...x, name: draft.name || x.name, whatsapp: draft.whatsapp || x.whatsapp, campus: draft.campus } : x
      )
    );
    setFeedback({ kind: 'success', text: `Saved contact settings for ${draft.name || a.name}.` });
    router.refresh();
  };

  const handlePropertyArchive = async (id: number, archived: boolean) => {
    setBusyKey(`prop-arch-${id}`);
    const res = await archiveProperty(id, archived);
    setBusyKey(null);
    if (res?.error) return setFeedback({ kind: 'error', text: res.error });
    setProperties((prev) => prev.map((p) => (p.id === id ? { ...p, is_archived: archived } : p)));
    setFeedback({ kind: 'success', text: archived ? 'Property archived.' : 'Property restored.' });
    router.refresh();
  };

  const handlePropertySold = async (id: number) => {
    setBusyKey(`prop-sold-${id}`);
    const res = await markPropertyAsSold(id);
    setBusyKey(null);
    if (res?.error) return setFeedback({ kind: 'error', text: res.error });
    setProperties((prev) => prev.map((p) => (p.id === id ? { ...p, is_sold: true } : p)));
    setFeedback({ kind: 'success', text: 'Property marked Sold / Taken.' });
    router.refresh();
  };

  const handlePropertyDelete = async (id: number) => {
    if (!confirm('Permanently delete this property from the database?')) return;
    setBusyKey(`prop-del-${id}`);
    const res = await deleteProperty(id);
    setBusyKey(null);
    if (res?.error) return setFeedback({ kind: 'error', text: res.error });
    setProperties((prev) => prev.filter((p) => p.id !== id));
    setFeedback({ kind: 'success', text: 'Property permanently deleted.' });
    router.refresh();
  };

  const handleMarketAction = async (
    item: CloudMarketplaceItem,
    action: 'approve' | 'reject' | 'archive' | 'unarchive' | 'sold'
  ) => {
    setBusyKey(`m-${item.id}-${action}`);
    try {
      const res = await fetch('/api/marketplace', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, listingRef: item.listingRef, action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setFeedback({ kind: 'error', text: json?.error || 'Update failed.' });
      else if (json?.item) {
        setMarketplace((prev) => prev.map((m) => (m.id === item.id ? json.item : m)));
        setFeedback({ kind: 'success', text: `Updated ${item.title}.` });
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleMarketDelete = async (item: CloudMarketplaceItem) => {
    if (!confirm(`Permanently delete "${item.title}"?`)) return;
    setBusyKey(`m-del-${item.id}`);
    try {
      const res = await fetch(`/api/marketplace?id=${encodeURIComponent(String(item.id))}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setFeedback({ kind: 'error', text: json?.error || 'Delete failed.' });
      else {
        setMarketplace((prev) => prev.filter((m) => m.id !== item.id));
        setFeedback({ kind: 'success', text: 'Marketplace item permanently deleted.' });
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleInquirySave = async (inq: CloudInquiry) => {
    const draft = inqDrafts[inq.refCode] || {
      status: inq.status,
      dealUpdate: inq.dealUpdate || '',
      agentNotes: inq.agentNotes || '',
      agentName: inq.agentName || '',
    };
    setBusyKey(`inq-${inq.refCode}`);
    const res = await updateInquiryStatus(inq.refCode, draft);
    setBusyKey(null);
    if (res?.error) return setFeedback({ kind: 'error', text: res.error });
    if (res?.inquiry) {
      setInquiries((prev) => prev.map((x) => (x.refCode === inq.refCode ? res.inquiry! : x)));
    }
    setFeedback({ kind: 'success', text: `Updated inquiry ${inq.refCode}.` });
    router.refresh();
  };

  const q = search.trim().toLowerCase();

  return (
    <div className="container page-top" style={{ paddingBottom: '4rem' }}>
      <header className="page-head">
        <div>
          <span className="eyebrow keep">Super Admin · {adminEmail}</span>
          <h1 className="h1">
            Platform <span className="serif-it accent">control</span>
          </h1>
          <p className="lead">
            Full visibility and authority over all properties, marketplace listings, inquiries, verified agents, users, and storage archival.
          </p>
          <div className="row" style={{ marginTop: '1.25rem', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Link href="/post-property" className="btn btn-accent">
              <Plus size={16} /> Post house
            </Link>
            <Link href="/agent" className="btn btn-secondary">
              Agent workspace <ArrowUpRight size={14} />
            </Link>
            <Link href="/sold" className="btn btn-secondary">
              Sold archive <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>
        <div className="page-head-right">
          <div className="page-head-count">{String(stats.totalUsers).padStart(2, '0')}</div>
          <div className="eyebrow no-pin keep" style={{ marginTop: '0.75rem' }}>total users</div>
        </div>
      </header>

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
        <div className="seg" role="tablist" aria-label="Super Admin sections">
          {([
            ['overview', 'Overview', null],
            ['properties', 'All Houses', properties.length],
            ['marketplace', 'All Marketplace', marketplace.length],
            ['inquiries', 'All Inquiries', inquiries.length],
            ['users', 'Users & Agents', users.length],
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

        {tab !== 'overview' && (
          <label className="toolbar-search">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter current view…"
              aria-label="Filter Super Admin view"
            />
          </label>
        )}
      </div>

      {tab === 'overview' && (
        <div className="form-grid" style={{ gap: '1.5rem' }}>
          <div className="tiles">
            <div className="tile">
              <span className="eyebrow no-pin">Users &amp; Agents</span>
              <div className="num">{stats.totalUsers}</div>
              <div className="tile-foot">{stats.activeAgents} active agents</div>
            </div>
            <div className="tile">
              <span className="eyebrow no-pin">Houses</span>
              <div className="num">{stats.activeHouses}</div>
              <div className="tile-foot">{stats.archivedHouses} archived · {stats.soldHouses} sold</div>
            </div>
            <div className="tile">
              <span className="eyebrow no-pin">Marketplace</span>
              <div className="num">{stats.liveMarket}</div>
              <div className="tile-foot">{stats.pendingMarket} pending · {stats.soldMarket} sold</div>
            </div>
            <div className="tile">
              <span className="eyebrow no-pin">Inquiries</span>
              <div className="num">{stats.totalInquiries}</div>
              <div className="tile-foot">Across all campuses</div>
            </div>
          </div>

          <section className="form-block" style={{ padding: '1.75rem' }}>
            <span className="eyebrow">Storage cost protection</span>
            <h2 className="h3" style={{ margin: '0.6rem 0' }}>40-Day Sold Media Auto-Purge</h2>
            <p className="muted" style={{ maxWidth: '64ch', lineHeight: 1.6, marginBottom: '1.25rem' }}>
              When a house is marked sold, videos and extra gallery photos are deleted immediately while 1 cover photo stays
              on <strong>/sold</strong>. After <strong>40 days</strong>, remaining Storage media is automatically purged while
              every sold database record stays preserved permanently.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busyKey === 'purge-40d'}
              onClick={handlePurge40d}
            >
              {busyKey === 'purge-40d' ? 'Running 40-day purge…' : 'Run 40-day sold media purge now'}
            </button>
          </section>
        </div>
      )}

      {tab === 'properties' && (
        <div className="form-grid" style={{ gap: '1rem' }}>
          {properties
            .filter((p) => !q || `${p.title} ${p.location} ${p.campus || ''} ${p.agents?.name || ''}`.toLowerCase().includes(q))
            .map((p) => (
              <article key={p.id} className="form-block" style={{ padding: '1.25rem' }}>
                <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span className={`badge ${p.is_sold ? 'badge-green' : p.is_archived ? 'badge-amber' : 'badge-blue'}`}>
                        {p.is_sold ? 'Sold' : p.is_archived ? 'Archived' : 'Live'}
                      </span>
                      <span className="badge badge-mono">REF {String(p.id).slice(-4)}</span>
                      {p.agents?.name && <span className="badge">Agent: {p.agents.name}</span>}
                    </div>
                    <h3 className="h4" style={{ marginTop: '0.4rem' }}>{p.title}</h3>
                    <p className="small muted">{p.type} · <strong>{p.rent}</strong> · {p.location}</p>
                  </div>
                  <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                    {!p.is_sold && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busyKey === `prop-arch-${p.id}`}
                        onClick={() => handlePropertyArchive(p.id, !p.is_archived)}
                      >
                        {p.is_archived ? 'Restore' : 'Archive'}
                      </button>
                    )}
                    {!p.is_sold && (
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={busyKey === `prop-sold-${p.id}`}
                        onClick={() => handlePropertySold(p.id)}
                      >
                        Mark sold
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyKey === `prop-del-${p.id}`}
                      onClick={() => handlePropertyDelete(p.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          {properties.length === 0 && (
            <div className="empty-state">
              <h3>No properties yet</h3>
              <Link href="/post-property" className="btn btn-accent">+ Post house</Link>
            </div>
          )}
        </div>
      )}

      {tab === 'marketplace' && (
        <div className="form-grid" style={{ gap: '1rem' }}>
          {marketplace
            .filter((m) => !q || `${m.title} ${m.listingRef} ${m.status} ${m.campus}`.toLowerCase().includes(q))
            .map((item) => (
              <article key={item.id} className="form-block" style={{ padding: '1.25rem' }}>
                <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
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
                      <strong>{item.price}</strong> · {item.category} · Assigned: {item.assignedAgentName || 'Unassigned'}
                    </p>
                  </div>
                  <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                    {item.status !== 'Live' && item.status !== 'Sold' && (
                      <button type="button" className="btn btn-success btn-sm" onClick={() => handleMarketAction(item, 'approve')}>
                        Approve live
                      </button>
                    )}
                    {item.status === 'Live' && (
                      <>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleMarketAction(item, 'archive')}>
                          Archive
                        </button>
                        <button type="button" className="btn btn-success btn-sm" onClick={() => handleMarketAction(item, 'sold')}>
                          Mark sold
                        </button>
                      </>
                    )}
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleMarketDelete(item)}>
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          {marketplace.length === 0 && (
            <div className="empty-state">
              <h3>No marketplace items yet</h3>
            </div>
          )}
        </div>
      )}

      {tab === 'inquiries' && (
        <div className="form-grid" style={{ gap: '1rem' }}>
          {inquiries
            .filter((i) => !q || `${i.refCode} ${i.itemTitle} ${i.clientName} ${i.agentName}`.toLowerCase().includes(q))
            .map((inq) => {
              const draft = inqDrafts[inq.refCode] || {
                status: inq.status || 'Pending Agent Confirmation',
                dealUpdate: inq.dealUpdate || '',
                agentNotes: inq.agentNotes || '',
                agentName: inq.agentName || '',
              };
              const wa = buildWhatsAppUrl(
                inq.clientPhone,
                `Hi ${inq.clientName}, this is UniNest Admin regarding ${inq.refCode} (${inq.itemTitle}).`
              );
              return (
                <article key={inq.refCode} className="form-block" style={{ padding: '1.25rem' }}>
                  <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
                    <div>
                      <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span className="badge badge-mono">{inq.refCode}</span>
                        <span className="badge badge-amber">{inq.status}</span>
                      </div>
                      <h3 className="h4" style={{ marginTop: '0.4rem' }}>{inq.itemTitle}</h3>
                      <p className="small muted">
                        {inq.clientName} · {inq.clientPhone} · {inq.preferredDate} ({inq.preferredTime})
                      </p>
                    </div>
                    {wa && (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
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
                          onChange={(e) => setInqDrafts((p) => ({ ...p, [inq.refCode]: { ...draft, status: e.target.value } }))}
                        >
                          {INQUIRY_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>Assigned agent</span>
                        <select
                          value={draft.agentName}
                          onChange={(e) => setInqDrafts((p) => ({ ...p, [inq.refCode]: { ...draft, agentName: e.target.value } }))}
                        >
                          <option value={draft.agentName || ''}>{draft.agentName || 'Select agent…'}</option>
                          {activeAgents.map((a) => (
                            <option key={a.id} value={a.name}>{a.name}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="field">
                      <span>Deal update</span>
                      <input
                        type="text"
                        value={draft.dealUpdate}
                        onChange={(e) => setInqDrafts((p) => ({ ...p, [inq.refCode]: { ...draft, dealUpdate: e.target.value } }))}
                      />
                    </label>
                    <div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busyKey === `inq-${inq.refCode}`}
                        onClick={() => handleInquirySave(inq)}
                      >
                        Save inquiry
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          {inquiries.length === 0 && (
            <div className="empty-state">
              <h3>No inquiries yet</h3>
            </div>
          )}
        </div>
      )}

      {tab === 'users' && (
        <div className="form-grid" style={{ gap: '2rem' }}>
          <section>
            <h2 className="h3" style={{ marginBottom: '1rem' }}>Verified Agents ({agents.length})</h2>
            <div className="form-grid" style={{ gap: '1rem' }}>
              {agents.map((a) => {
                const draft = agentDrafts[a.id] || {
                  name: a.name || '',
                  whatsapp: formatWhatsAppDisplay(a.whatsapp) || '',
                  campus: a.campus || '',
                };
                const isSA = a.role === 'super_admin' || a.email?.toLowerCase() === 'georgescourser@gmail.com';
                return (
                  <article key={a.id} className="form-block" style={{ padding: '1.25rem' }}>
                    <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                      <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong>{a.name}</strong>
                        <span className="small muted">{a.email}</span>
                        <span className={`badge ${isSA ? 'badge-orange' : a.is_active !== false ? 'badge-green' : 'badge-amber'}`}>
                          {isSA ? 'Super Admin ★' : a.is_active !== false ? 'Active Agent' : 'Inactive'}
                        </span>
                      </div>
                      {!isSA && a.is_active !== false && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyKey === `demote-${a.id}`}
                          onClick={() => handleDemote(a)}
                        >
                          Demote to student
                        </button>
                      )}
                    </div>
                    <div className="form-row-2">
                      <label className="field">
                        <span>WhatsApp number</span>
                        <input
                          type="tel"
                          value={draft.whatsapp}
                          placeholder="0712 345 678"
                          onChange={(e) => setAgentDrafts((p) => ({ ...p, [a.id]: { ...draft, whatsapp: e.target.value } }))}
                        />
                      </label>
                      <label className="field">
                        <span>Campuses</span>
                        <input
                          type="text"
                          value={draft.campus}
                          placeholder="KU, UoN, JKUAT…"
                          onChange={(e) => setAgentDrafts((p) => ({ ...p, [a.id]: { ...draft, campus: e.target.value } }))}
                        />
                      </label>
                    </div>
                    <div style={{ marginTop: '0.75rem' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busyKey === `save-agent-${a.id}`}
                        onClick={() => handleSaveAgent(a)}
                      >
                        Save agent
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className="h3" style={{ marginBottom: '1rem' }}>All Users ({users.length})</h2>
            <div className="form-grid" style={{ gap: '0.75rem' }}>
              {users
                .filter((u) => !q || `${u.email} ${u.full_name || ''} ${u.role}`.toLowerCase().includes(q))
                .map((u) => (
                  <article key={u.id} className="form-block" style={{ padding: '1rem 1.25rem' }}>
                    <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <div>
                        <strong>{u.full_name || u.email.split('@')[0]}</strong>
                        <span className="small muted" style={{ marginLeft: '0.6rem' }}>{u.email}</span>
                      </div>
                      <div className="row" style={{ gap: '0.6rem' }}>
                        <span className={`badge ${u.role === 'super_admin' ? 'badge-orange' : u.role === 'agent' ? 'badge-green' : ''}`}>
                          {u.role}
                        </span>
                        {u.role === 'student' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyKey === `promote-${u.id}`}
                            onClick={() => handlePromote(u)}
                          >
                            Promote to Agent
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
