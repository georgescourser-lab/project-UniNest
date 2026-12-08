'use client'

import { useActionState, useState, useEffect } from 'react'
import { submitPropertyInquiry, InquiryState } from '@/app/actions/inquiryActions'
import { getCurrentUser } from '@/app/actions/authActions'
import { useAuth, getStoredUser } from '@/context/AuthContext'

export default function PropertyInquiryForm({ 
  propertyId, 
  propertyTitle,
  user
}: { 
  propertyId: number; 
  propertyTitle: string;
  user?: any;
}) {
  const [state, formAction, isPending] = useActionState<InquiryState, FormData>(
    submitPropertyInquiry,
    {} as InquiryState
  )

  const { user: authUser, requireAuth } = useAuth()
  const [currentUser, setCurrentUser] = useState<any>(user || authUser)
  const [clientName, setClientName] = useState<string>(
    user?.user_metadata?.full_name || user?.name || authUser?.name || ''
  )
  const [clientEmail, setClientEmail] = useState<string>(
    user?.email || authUser?.email || ''
  )
  const [clientPhone, setClientPhone] = useState<string>('')
  const [preferredDate, setPreferredDate] = useState<string>(
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  )
  const [preferredTime, setPreferredTime] = useState<string>('Morning (9:00 AM - 12:00 PM)')
  const [notes, setNotes] = useState<string>('')

  useEffect(() => {
    const resolved = authUser || getStoredUser() || user
    if (resolved) {
      setCurrentUser(resolved)
      const nameVal =
        resolved.name ||
        resolved.user_metadata?.full_name ||
        resolved.user_metadata?.display_name ||
        (resolved.email ? resolved.email.split('@')[0] : '')
      if (nameVal) setClientName((prev) => prev || nameVal)
      if (resolved.email) setClientEmail((prev) => prev || resolved.email)
    } else {
      getCurrentUser().then((u) => {
        if (u) {
          setCurrentUser(u)
          const nameVal = u.user_metadata?.full_name || u.name || (u.email ? u.email.split('@')[0] : '')
          if (nameVal) setClientName((prev) => prev || nameVal)
          if (u.email) setClientEmail((prev) => prev || u.email)
        }
      }).catch(() => {})
    }
  }, [authUser, user])

  // Sync successful property inquiry into localStorage so client can track it & verified agents see it in Agent Portal
  useEffect(() => {
    if (state?.success && state?.refCode) {
      try {
        const STORAGE_KEY_INQUIRIES = 'uninest_agent_inquiries'
        const stored = localStorage.getItem(STORAGE_KEY_INQUIRIES)
        const list = stored ? JSON.parse(stored) : []
        if (!list.some((i: any) => i.refCode === state.refCode)) {
          list.unshift({
            refCode: state.refCode,
            createdAt: new Date().toISOString(),
            itemId: propertyId,
            itemTitle: propertyTitle || 'Student Property Viewing',
            itemPrice: 'Property Viewing',
            campus: 'Campus Area',
            clientName,
            clientPhone,
            clientEmail,
            preferredDate,
            preferredTime,
            preferredHub: 'On-Site Accompanied Viewing',
            notes,
            status: 'Pending Agent Review',
            agentName: 'Authorized UniNest Agent',
            agentNotes: 'Property viewing inquiry received.',
            dealUpdate: state.message || `Your appointment request (${state.refCode}) is registered with the supervising agent.`,
          })
          localStorage.setItem(STORAGE_KEY_INQUIRIES, JSON.stringify(list))
        }
      } catch (e) {}
    }
  }, [state, propertyId, propertyTitle, clientName, clientPhone, clientEmail, preferredDate, preferredTime, notes])

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    const active = currentUser || authUser || getStoredUser()
    if (!active) {
      e.preventDefault()
      await requireAuth(() => {}, `/property/${propertyId}`)
    }
  }

  const activeUser = currentUser || authUser


  return (
    <div className="inquiry-form-card">
      <span className="eyebrow">Agent-controlled viewing</span>
      <h3 className="h3" style={{ margin: '0.75rem 0 0.5rem' }}>Request a viewing</h3>
      <p className="small muted" style={{ marginBottom: '1.25rem' }}>
        An authorized UniNest agent coordinates and accompanies every viewing. Landlord contact details stay private.
      </p>

      {state?.error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>
          {state.error}
        </div>
      )}

      {state?.success && (
        <div className="alert alert-success" role="status" style={{ flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <strong style={{ fontSize: '1.02rem' }}>✓ Viewing request registered</strong>
            <p style={{ marginTop: '0.35rem' }}>{state.message}</p>
          </div>
          <span className="ref-code">REF · {state.refCode}</span>
          <a
            href={`/marketplace.html?track=deal&ref=${encodeURIComponent(state.refCode || '')}`}
            className="btn btn-success btn-sm"
            style={{ alignSelf: 'flex-start' }}
          >
            Track viewing status →
          </a>
        </div>
      )}

      {!state?.success && (
        <form action={formAction} onSubmit={handleFormSubmit} className="form-grid">
          <input type="hidden" name="propertyId" value={propertyId} />
          <input type="hidden" name="authenticatedUserId" value={activeUser?.id || ''} />
          <input type="hidden" name="authenticatedUserEmail" value={activeUser?.email || ''} />
          <input type="hidden" name="authenticatedUserName" value={activeUser?.name || activeUser?.user_metadata?.full_name || ''} />

          <label className="field">
            <span>Your name <span className="req">*</span></span>
            <input type="text" name="clientName" required autoComplete="name" value={clientName} onChange={(e) => setClientName(e.target.value)} />
          </label>

          <div className="form-row-2">
            <label className="field">
              <span>Phone <span className="req">*</span></span>
              <input type="tel" name="clientPhone" required autoComplete="tel" placeholder="07XX XXX XXX" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} />
            </label>
            <label className="field">
              <span>Email (updates)</span>
              <input type="email" name="clientEmail" autoComplete="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
            </label>
          </div>

          <div className="form-row-2">
            <label className="field">
              <span>Preferred date <span className="req">*</span></span>
              <input type="date" name="preferredDate" required value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} />
            </label>
            <label className="field">
              <span>Time window <span className="req">*</span></span>
              <select name="preferredTime" value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)}>
                <option value="Morning (9:00 AM - 12:00 PM)">Morning (9–12)</option>
                <option value="Afternoon (1:00 PM - 4:00 PM)">Afternoon (1–4)</option>
                <option value="Evening (4:00 PM - 6:00 PM)">Evening (4–6)</option>
              </select>
            </label>
          </div>

          <label className="field">
            <span>Notes / move-in date</span>
            <textarea name="notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Moving in January, need parking" />
          </label>

          <button type="submit" disabled={isPending} className="btn btn-accent btn-lg btn-block" style={{ marginTop: '0.25rem' }}>
            {isPending ? 'Routing to agent…' : 'Submit viewing request'}
          </button>
          <p className="hint" style={{ textAlign: 'center' }}>Small viewing fee payable before service · No rent deposit before viewing · Agent confirms within hours</p>
        </form>
      )}
    </div>
  )
}
