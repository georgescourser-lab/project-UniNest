'use server'

import { revalidatePath } from 'next/cache'
import {
  addCloudProperty,
  getPropertyRecord,
  listActiveProperties,
  listSoldProperties,
  markCloudPropertySold,
  removeCloudProperty,
  RESET_EPOCH_ID,
  setCloudPropertyArchived,
  updateCloudProperty,
  type CloudProperty,
} from '@/lib/cloudStore'
import { findAgentByEmail, findAgentById, getSessionContext, listAgents } from '@/lib/access'
import { normalizeMediaList, uploadFile } from '@/lib/storage'

const CAMPUS_CODES = ['KU', 'JKUAT', 'UoN', 'Strathmore', 'USIU', 'Daystar', 'MKU', 'Moi', 'Egerton']

function detectCampus(text: string): string | null {
  const lower = text.toLowerCase()
  if (lower.includes('juja')) return 'JKUAT'
  if (lower.includes('kahawa') || lower.includes('kenyatta')) return 'KU'
  if (lower.includes('madaraka')) return 'Strathmore'
  return CAMPUS_CODES.find((c) => lower.includes(c.toLowerCase())) || null
}

function refreshListingPages(id?: number) {
  revalidatePath('/')
  revalidatePath('/search')
  revalidatePath('/sold')
  revalidatePath('/profile')
  revalidatePath('/agent')
  revalidatePath('/admin')
  revalidatePath('/agents')
  if (id) revalidatePath(`/property/${id}`)
}

// ---------------------------------------------------------------------------------------
// Agents
// ---------------------------------------------------------------------------------------

/** Informational lookup (UI); authorization always re-checks the verified session. */
export async function verifyAgentAccess(email?: string | null) {
  const agent = await findAgentByEmail(email)
  return { isVerified: Boolean(agent), agent }
}

export async function getAgents() {
  return listAgents()
}

// ---------------------------------------------------------------------------------------
// Reading listings
// ---------------------------------------------------------------------------------------

function normalizePropertyType(val: string): string {
  return val.toLowerCase().replace(/[\s-]+/g, ' ').trim()
}

function parseMonthlyRent(rent?: string | null): number | null {
  const digits = String(rent || '').replace(/[^\d]/g, '')
  if (!digits) return null
  const num = Number(digits)
  return Number.isFinite(num) ? num : null
}

function matchesBudget(rent: string | null | undefined, budget: string): boolean {
  const amount = parseMonthlyRent(rent)
  if (amount == null) return false
  if (budget === '0-5000') return amount <= 5000
  if (budget === '5000-10000') return amount >= 5000 && amount <= 10000
  if (budget === '10000-15000') return amount >= 10000 && amount <= 15000
  if (budget === '15000+') return amount >= 15000
  return true
}

export async function getAllProperties(filters?: {
  types?: string[]
  campuses?: string[]
  location?: string
  budget?: string
}) {
  let list: CloudProperty[] = []
  try {
    list = await listActiveProperties()
  } catch (err) {
    console.error('[properties] list failed:', (err as Error).message)
    return []
  }

  if (filters?.types?.length) {
    const allowed = new Set(filters.types.map((t) => normalizePropertyType(t)))
    list = list.filter((p) => allowed.has(normalizePropertyType(String(p.type || ''))))
  }

  const terms = [
    ...(filters?.campuses || []).map((c) => c.toLowerCase()),
    ...(filters?.location?.trim() && filters.location.trim().toLowerCase() !== 'other'
      ? [filters.location.trim().toLowerCase()]
      : []),
  ]
  if (terms.length) {
    list = list.filter((p) => {
      const hay = `${p.campus || ''} ${p.location} ${p.title}`.toLowerCase()
      return terms.some((t) => hay.includes(t))
    })
  }

  if (filters?.budget?.trim()) {
    list = list.filter((p) => matchesBudget(p.rent, filters.budget!.trim()))
  }

  return list
}

export async function getPropertyById(propertyId: number) {
  if (!propertyId || Number(propertyId) < RESET_EPOCH_ID) return null
  try {
    const p = await getPropertyRecord(Number(propertyId))
    if (!p || p.is_sold || p.is_archived) return null
    return { ...p, agents: p.agents || (await findAgentById(p.agent_id)) }
  } catch (err) {
    console.error('[properties] get failed:', (err as Error).message)
    return null
  }
}

export async function getSoldPropertiesArchive() {
  try {
    const sold = await listSoldProperties()
    return sold.map((p) => ({
      id: `house-${p.id}`,
      title: p.title || 'Student Property',
      kind: 'house' as const,
      subCategory: p.type || 'Apartment',
      price: `${p.rent}`,
      campus: p.campus || detectCampus(`${p.location} ${p.title}`) || 'Campus',
      campusName: p.location || 'Campus Area',
      location: p.location || 'Campus Vicinity',
      image: p.image || p.images?.[0] || '/images/property-2.svg',
      listingRef: `UN-HSE-${String(p.id).slice(-4)}`,
      agentName: p.agents?.name || 'Verified UniNest Agent',
      soldAt: p.sold_at ? new Date(p.sold_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recently',
      description: p.description || 'Verified student accommodation leased through UniNest.',
      amenitiesOrCondition: p.amenities?.length ? p.amenities : ['Verified Listing'],
      mediaPurged: Boolean(p.media_purged_at),
    }))
  } catch (err) {
    console.error('[properties] sold archive failed:', (err as Error).message)
    return []
  }
}

// ---------------------------------------------------------------------------------------
// Writing listings (verified agents only)
// ---------------------------------------------------------------------------------------

export async function addProperty(prevState: any, formData: FormData) {
  const { user, agent } = await getSessionContext()
  if (!user) return { error: 'You must be signed in as a verified agent to post a house.' }
  if (!agent) return { error: 'Only verified UniNest agents can post houses.' }

  const title = String(formData.get('title') || '').trim()
  const type = String(formData.get('type') || '').trim()
  const rent = String(formData.get('rent') || '').trim()
  const location = String(formData.get('location') || '').trim()
  const distance = String(formData.get('distance') || '').trim()
  const description = String(formData.get('description') || '').trim()
  const amenities = (formData.getAll('amenities') as string[]).map((a) => a.trim()).filter(Boolean)
  const requestedAgentId = parseInt(String(formData.get('agent_id') || ''), 10)
  const listingAgent = (Number.isFinite(requestedAgentId) && (await findAgentById(requestedAgentId))) || agent

  if (!title || !type || !rent || !location) {
    return { error: 'Please fill out title, type, rent and location.' }
  }

  const id = Date.now()
  const folder = `properties/${id}`

  // Photos: client-compressed data URLs and/or pasted links, else raw files
  let compressed: string[] = []
  try {
    const parsed = JSON.parse(String(formData.get('compressed_images_json') || '[]'))
    if (Array.isArray(parsed)) compressed = parsed.filter((u) => typeof u === 'string')
  } catch {}
  const pasted = String(formData.get('image_urls') || formData.get('image_url') || '')
    .split(/[\n,]+/)
    .map((u) => u.trim())
    .filter(Boolean)
  const files = (formData.getAll('images') as File[]).filter((f) => f && typeof f.size === 'number' && f.size > 0)

  let images: string[] = []
  let videos: string[] = []
  try {
    images = await normalizeMediaList(folder, [...compressed, ...pasted])
    if (!compressed.length) {
      for (const f of files) images.push(await uploadFile(folder, f))
    }
    for (const v of formData.getAll('videos') as File[]) {
      if (v && typeof v.size === 'number' && v.size > 0) videos.push(await uploadFile(folder, v))
    }
  } catch (err) {
    return { error: `Could not upload media: ${(err as Error).message}` }
  }

  if (!images.length) {
    return { error: 'Add at least one photo (upload a file or paste an image link).' }
  }

  try {
    const saved = await addCloudProperty({
      id,
      title,
      type,
      rent: /^ksh/i.test(rent) ? rent : `Ksh ${rent}`,
      location,
      distance,
      description,
      amenities,
      images,
      videos,
      image: images[0],
      agent_id: listingAgent.id,
      campus: detectCampus(`${location} ${title}`),
      is_sold: false,
    })
    refreshListingPages(saved.id)
    return { success: true, propertyId: saved.id }
  } catch (err) {
    return { error: `Could not save the listing: ${(err as Error).message}` }
  }
}

export async function updateProperty(
  propertyId: number,
  patch: {
    title?: string
    type?: string
    rent?: string
    location?: string
    distance?: string
    campus?: string
    description?: string
  }
) {
  const { user, agent, isAgent, isSuperAdmin } = await getSessionContext()
  if (!user || !isAgent) return { error: 'Only verified UniNest agents can edit listings.' }

  const existing = await getPropertyRecord(Number(propertyId))
  if (!existing) return { error: 'Listing not found.' }
  if (!isSuperAdmin && (!agent || Number(existing.agent_id) !== Number(agent.id))) {
    return { error: 'You can only edit listings assigned to your agent account.' }
  }

  const nextRent =
    patch.rent !== undefined
      ? (/^ksh/i.test(patch.rent.trim()) ? patch.rent.trim() : `Ksh ${patch.rent.trim()}`)
      : undefined
  const nextLocation = patch.location !== undefined ? patch.location.trim() : undefined
  const nextTitle = patch.title !== undefined ? patch.title.trim() : undefined

  try {
    const updated = await updateCloudProperty(Number(propertyId), {
      title: nextTitle,
      type: patch.type !== undefined ? patch.type.trim() : undefined,
      rent: nextRent,
      location: nextLocation,
      distance: patch.distance !== undefined ? patch.distance.trim() : undefined,
      campus:
        patch.campus !== undefined
          ? patch.campus.trim() || null
          : nextLocation || nextTitle
            ? detectCampus(`${nextLocation ?? existing.location} ${nextTitle ?? existing.title}`)
            : undefined,
      description: patch.description !== undefined ? patch.description.trim() : undefined,
    })
    refreshListingPages(Number(propertyId))
    return { success: true, property: updated }
  } catch (err) {
    return { error: `Could not update listing: ${(err as Error).message}` }
  }
}

export async function archiveProperty(propertyId: number, archived: boolean) {
  const { user, agent, isAgent, isSuperAdmin } = await getSessionContext()
  if (!user || !isAgent) return { error: 'Only verified UniNest agents can archive listings.' }

  const existing = await getPropertyRecord(Number(propertyId))
  if (!existing) return { error: 'Listing not found.' }
  if (!isSuperAdmin && (!agent || Number(existing.agent_id) !== Number(agent.id))) {
    return { error: 'You can only archive listings assigned to your agent account.' }
  }

  try {
    await setCloudPropertyArchived(Number(propertyId), archived)
    refreshListingPages(Number(propertyId))
    return { success: true }
  } catch (err) {
    return { error: `Could not update archive status: ${(err as Error).message}` }
  }
}

export async function deleteProperty(propertyId: number) {
  const { user, isSuperAdmin } = await getSessionContext()
  if (!user) return { error: 'You must be signed in to delete a property.' }
  if (!isSuperAdmin) {
    return {
      error: 'Verified agents can archive or mark listings sold, but only Super Admin can permanently delete.',
    }
  }
  try {
    await removeCloudProperty(Number(propertyId))
    refreshListingPages(Number(propertyId))
    return { success: true }
  } catch (err) {
    return { error: `Could not delete: ${(err as Error).message}` }
  }
}

export async function markPropertyAsSold(propertyId: number) {
  const { user, agent, isAgent, isSuperAdmin } = await getSessionContext()
  if (!user || !isAgent) return { error: 'Only verified agents can mark houses as taken.' }

  const existing = await getPropertyRecord(Number(propertyId))
  if (!existing) return { error: 'That listing no longer exists.' }
  if (!isSuperAdmin && (!agent || Number(existing.agent_id) !== Number(agent.id))) {
    return { error: 'You can only mark listings assigned to your agent account as sold.' }
  }

  try {
    const ok = await markCloudPropertySold(Number(propertyId))
    if (!ok) return { error: 'That listing no longer exists.' }
    refreshListingPages(Number(propertyId))
    return { success: true }
  } catch (err) {
    return { error: `Could not mark as taken: ${(err as Error).message}` }
  }
}
