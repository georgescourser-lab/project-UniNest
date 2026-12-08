'use client';

import { useActionState, useState } from 'react';
import { updateMyAgentProfile, type AgentProfileState } from '@/app/actions/agentActions';
import type { Agent } from '@/lib/access';
import { formatWhatsAppDisplay } from '@/lib/whatsapp';

export default function AgentProfileSettings({
  agent,
  showPurge = false,
}: {
  agent: Agent;
  showPurge?: boolean;
}) {
  const [state, formAction, pending] = useActionState<AgentProfileState, FormData>(
    updateMyAgentProfile,
    null
  );
  const [purging, setPurging] = useState(false);
  const [purgeMsg, setPurgeMsg] = useState<string | null>(null);
  const [purgeErr, setPurgeErr] = useState<string | null>(null);

  const activeWhatsapp = state?.whatsapp || formatWhatsAppDisplay(agent.whatsapp);

  const handlePurgeMedia = async () => {
    setPurging(true);
    setPurgeMsg(null);
    setPurgeErr(null);
    try {
      const res = await fetch('/api/admin/purge-sold-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ olderThanDays: 40 }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPurgeErr(json?.error || 'Could not reclaim sold media storage.');
      } else {
        setPurgeMsg(
          `Purged ${json.filesDeleted ?? 0} file(s) across ${json.propertiesPurged ?? 0} sold houses and ${json.itemsPurged ?? 0} sold marketplace items. All ledger records were preserved.`
        );
      }
    } catch {
      setPurgeErr('Network error while purging old sold media.');
    } finally {
      setPurging(false);
    }
  };

  return (
    <section style={{ marginBottom: '2.5rem' }}>
      <div className="rail-head" style={{ marginBottom: '1.25rem' }}>
        <div>
          <span className="eyebrow">Verified agent settings</span>
          <h2 className="h2" style={{ marginTop: '0.75rem' }}>WhatsApp &amp; storage controls</h2>
          <p className="muted" style={{ marginTop: '0.4rem', maxWidth: '58ch' }}>
            Students see your live WhatsApp button on your agent card and on properties assigned to you.
          </p>
        </div>
        <span className={`badge ${activeWhatsapp ? 'badge-green' : 'badge-amber'}`}>
          {activeWhatsapp ? `WhatsApp live · ${activeWhatsapp}` : 'Needs real WhatsApp number'}
        </span>
      </div>

      <div className="form-block" style={{ padding: '1.5rem' }}>
        <form action={formAction} className="form-grid">
          <div className="form-row-2">
            <label className="field">
              <span>Agent display name</span>
              <input type="text" name="name" defaultValue={agent.name} required />
            </label>
            <label className="field">
              <span>Live WhatsApp number <span className="req">*</span></span>
              <input
                type="tel"
                name="whatsapp"
                required
                defaultValue={activeWhatsapp || ''}
                placeholder="e.g. 0712 345 678 or +254712345678"
              />
            </label>
          </div>
          <label className="field">
            <span>Campuses covered</span>
            <input
              type="text"
              name="campus"
              defaultValue={agent.campus || ''}
              placeholder="e.g. KU, UoN, USIU, Moi"
            />
          </label>

          {state?.error && (
            <div className="alert alert-error" role="alert">{state.error}</div>
          )}
          {state?.success && (
            <div className="alert alert-success" role="status">
              ✓ Saved live WhatsApp number ({state.whatsapp}). Your direct WhatsApp links are now active across UniNest.
            </div>
          )}

          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {pending ? 'Saving…' : 'Save agent contact'}
            </button>
            {showPurge && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handlePurgeMedia}
                disabled={purging}
              >
                {purging ? 'Reclaiming storage…' : 'Purge sold media (>40d)'}
              </button>
            )}
          </div>
        </form>

        {purgeErr && (
          <div className="alert alert-error" role="alert" style={{ marginTop: '1rem' }}>
            {purgeErr}
          </div>
        )}
        {purgeMsg && (
          <div className="alert alert-success" role="status" style={{ marginTop: '1rem' }}>
            {purgeMsg}
          </div>
        )}
      </div>
    </section>
  );
}
