'use server'

import crypto from 'crypto'
import { revalidatePath } from 'next/cache'
import { getPropertyById } from '@/app/actions/propertyActions'
import { addCloudInquiry, getInquiry, listInquiries } from '@/lib/cloudStore'
import { findAgentById, getSessionContext } from '@/lib/access'

export type InquiryState = {
  success?: boolean
  error?: string
  refCode?: string
  message?: string
}

/** Unambiguous reference code, e.g. UN-PROP-7KQ2XM (no 0/O/1/I). */
function newRefCode(prefix: string) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.randomBytes(6)
  return `${prefix}-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')}`
}

/** A signed-in student books an agent-accompanied viewing for a house. */
export async function submitPropertyInquiry(prevState: InquiryState | null, formData: FormData): Promise<InquiryState> {
  const { user } = await getSessionContext()
  if (!user) {
    return { error: 'Please sign in first to schedule an accompanied property viewing.', success: false }
  }

  const propertyId = Number(formData.get('propertyId'))
  const clientName = String(formData.get('clientName') || '').trim()
  const clientPhone = String(formData.get('clientPhone') || '').trim()
  const clientEmail = String(formData.get('clientEmail') || user.email).trim().toLowerCase()
  const preferredDate = String(formData.get('preferredDate') || '').trim()
  const preferredTime = String(formData.get('preferredTime') || 'Flexible').trim()
  const notes = String(formData.get('notes') || '').trim()

  if (!propertyId || !clientName || !clientPhone || !preferredDate) {
    return { error: 'Please fill in your name, phone number and preferred date.', success: false }
  }
  if (!/^\+?[\d\s-]{9,16}$/.test(clientPhone)) {
    return { error: 'Enter a valid phone number, e.g. 0712 345 678.', success: false }
  }

  const property = await getPropertyById(propertyId)
  if (!property) {
    return { error: 'This home is no longer available.', success: false }
  }

  const agent = property.agents || (await findAgentById(property.agent_id))
  const agentName = agent?.name || 'UniNest Verified Agent'
  const refCode = newRefCode('UN-PROP')

  try {
    await addCloudInquiry({
      refCode,
      createdAt: new Date().toISOString(),
      kind: 'property',
      itemId: propertyId,
      itemTitle: property.title,
      itemPrice: property.rent,
      campus: property.campus || property.location,
      clientName,
      clientPhone,
      clientEmail,
      preferredDate,
      preferredTime,
      preferredHub: `${property.location} (accompanied viewing)`,
      notes,
      status: 'Pending Agent Confirmation',
      agentName,
      agentNotes: '',
      dealUpdate: `Your viewing request ${refCode} is with ${agentName}, who will confirm a time with you.`,
      userId: user.id,
    })
  } catch (err) {
    console.error('[inquiries] save failed:', (err as Error).message)
    return { error: 'We could not save your request. Please try again in a moment.', success: false }
  }

  revalidatePath('/profile')
  return {
    success: true,
    refCode,
    message: `Your viewing request ${refCode} is with ${agentName}. They will confirm a time with you.`,
  }
}

/** Verified agents only: every client request. */
export async function getAgentInquiries() {
  const { user, agent } = await getSessionContext()
  if (!user) throw new Error('Unauthorized: sign in to view client requests.')
  if (!agent) throw new Error('Unauthorized: only verified agents can view client requests.')
  return listInquiries()
}

/** Status lookup by reference code. Returns progress only, never contact details. */
export async function lookupInquiryStatus(referenceCode: string) {
  if (!referenceCode?.trim()) return null
  const inq = await getInquiry(referenceCode).catch(() => null)
  if (!inq) return null
  return {
    referenceCode: inq.refCode,
    status: inq.status,
    preferredDate: inq.preferredDate,
    preferredTime: inq.preferredTime,
    agentName: inq.agentName || 'UniNest Verified Agent',
    dealUpdate: inq.dealUpdate || 'Your viewing request is queued with the supervising agent.',
  }
}
