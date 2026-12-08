import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { RESET_EPOCH_ID } from './constants';
import { deleteStorageUrls } from './storage';

/**
 * UniNest data layer — one row per record in Supabase Postgres.
 *
 *   public.properties        houses (is_sold = true → sold archive)
 *   public.marketplace_items  student marketplace items (private seller details in private_data)
 *   public.inquiries          viewing / purchase requests
 *
 * All access is server-side with the service role, so RLS can stay locked for the public
 * anon key. Uses HTTPS (PostgREST), which works the same locally and on serverless hosts.
 */

export { RESET_EPOCH_ID };

/** Legacy JSON-blob row from the old store; ignored and never written. */
const LEGACY_STATE_REF = '__UNINEST_CLOUD_STATE__';

export interface CloudProperty {
  id: number;
  title: string;
  type: string;
  rent: string;
  location: string;
  distance: string;
  image: string | null;
  images: string[];
  videos: string[];
  amenities: string[];
  agent_id?: number | null;
  description?: string;
  agents?: any;
  created_at?: string;
  sold_at?: string | null;
  is_sold?: boolean;
  is_archived?: boolean;
  archived_at?: string | null;
  media_purged_at?: string | null;
  campus?: string | null;
}

export interface CloudMarketplaceItem {
  id: number;
  listingRef: string;
  title: string;
  category: string;
  price: string;
  originalPrice?: string | null;
  condition: string;
  campus: string;
  campusName?: string;
  location: string;
  image: string;
  description: string;
  verificationMethod?: string;
  ownerLegalName?: string;
  ownerPhone?: string;
  ownerEmail?: string;
  ownerPrivateAddress?: string;
  assignedAgentId?: number;
  assignedAgentName?: string;
  submittedAt: string;
  status: 'Pending Agent Verification' | 'Live' | 'Sold' | 'Archived' | 'Rejected';
  verifiedListing?: boolean;
  postedAt?: string;
  updatedAt?: string;
  mediaPurgedAt?: string | null;
}

export interface CloudInquiry {
  refCode: string;
  createdAt: string;
  kind?: 'property' | 'marketplace';
  itemId?: number;
  itemTitle: string;
  itemPrice: string;
  campus: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  preferredDate: string;
  preferredTime: string;
  preferredHub: string;
  notes?: string;
  status: string;
  agentName: string;
  agentNotes?: string;
  dealUpdate?: string;
  userId?: string;
}

export interface CloudDatabase {
  properties: CloudProperty[];
  soldProperties: CloudProperty[];
  marketplace: CloudMarketplaceItem[];
  inquiries: CloudInquiry[];
  deletedPropertyIds: number[];
  deletedMarketplaceRefs: string[];
  resetEpoch: number;
  updatedAt: string;
}

// ---------------------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------------------

const LIST_CACHE_TTL_MS = 5000;

type ListCache = {
  activeProperties?: { at: number; data: CloudProperty[] };
  soldProperties?: { at: number; data: CloudProperty[] };
  marketplace: Record<string, { at: number; data: CloudMarketplaceItem[] }>;
};

declare global {
  // eslint-disable-next-line no-var
  var __uninestDb: SupabaseClient | undefined;
  // eslint-disable-next-line no-var
  var __uninestSnapshot: { at: number; db: CloudDatabase } | undefined;
  // eslint-disable-next-line no-var
  var __uninestListCache: ListCache | undefined;
  // eslint-disable-next-line no-var
  var __uninestLastAutoPurge: number | undefined;
}

function listCache(): ListCache {
  if (!globalThis.__uninestListCache) {
    globalThis.__uninestListCache = { marketplace: {} };
  }
  return globalThis.__uninestListCache;
}

export function db(): SupabaseClient {
  if (globalThis.__uninestDb) return globalThis.__uninestDb;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to use the UniNest database.');
  }
  globalThis.__uninestDb = createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
  return globalThis.__uninestDb;
}

function invalidate() {
  globalThis.__uninestSnapshot = undefined;
  globalThis.__uninestListCache = undefined;
}

function fail(context: string, error: { message: string } | null): never {
  throw new Error(`${context}: ${error?.message || 'unknown database error'}`);
}

// ---------------------------------------------------------------------------------------
// Row mappers
// ---------------------------------------------------------------------------------------

const PROPERTY_SELECT = '*, agents(*)';

function toProperty(row: any): CloudProperty {
  const images: string[] = Array.isArray(row.images) ? row.images.filter(Boolean) : [];
  return {
    id: Number(row.id),
    title: row.title || '',
    type: row.type || '',
    rent: row.rent || '',
    location: row.location || '',
    distance: row.distance || '',
    image: row.image || images[0] || null,
    images,
    videos: Array.isArray(row.videos) ? row.videos.filter(Boolean) : [],
    amenities: Array.isArray(row.amenities) ? row.amenities.filter(Boolean) : [],
    agent_id: row.agent_id ?? null,
    description: row.description || '',
    agents: row.agents || null,
    created_at: row.created_at,
    sold_at: row.sold_at ?? null,
    is_sold: Boolean(row.is_sold),
    is_archived: Boolean(row.is_archived),
    archived_at: row.archived_at ?? null,
    media_purged_at: row.media_purged_at ?? null,
    campus: row.campus ?? null,
  };
}

function fromProperty(p: CloudProperty) {
  return {
    id: p.id,
    title: p.title,
    type: p.type,
    rent: p.rent,
    location: p.location,
    distance: p.distance || '',
    image: p.image || p.images?.[0] || null,
    images: p.images || [],
    videos: p.videos || [],
    amenities: p.amenities || [],
    agent_id: p.agent_id ?? null,
    description: p.description || '',
    is_sold: Boolean(p.is_sold),
    is_archived: Boolean(p.is_archived),
    campus: p.campus ?? null,
    updated_at: new Date().toISOString(),
  };
}

const PRIVATE_KEYS = ['ownerLegalName', 'ownerPhone', 'ownerEmail', 'ownerPrivateAddress'] as const;

function toMarketplaceItem(row: any): CloudMarketplaceItem {
  return {
    ...(row.data || {}),
    ...(row.private_data || {}),
    id: Number(row.id),
    listingRef: row.listing_ref,
    status: row.status,
    updatedAt: row.updated_at,
    mediaPurgedAt: row.media_purged_at ?? null,
  };
}

function fromMarketplaceItem(item: CloudMarketplaceItem) {
  const data: Record<string, unknown> = {};
  const privateData: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(item)) {
    if (k === 'id' || k === 'listingRef' || k === 'status' || k === 'updatedAt') continue;
    if ((PRIVATE_KEYS as readonly string[]).includes(k)) privateData[k] = v ?? '';
    else data[k] = v;
  }
  return { id: item.id, listing_ref: item.listingRef, status: item.status, data, private_data: privateData };
}

function toInquiry(row: any): CloudInquiry {
  return {
    refCode: row.ref_code,
    createdAt: row.created_at,
    kind: row.kind,
    itemId: row.item_id != null ? Number(row.item_id) : undefined,
    itemTitle: row.item_title,
    itemPrice: row.item_price,
    campus: row.campus,
    clientName: row.client_name,
    clientPhone: row.client_phone,
    clientEmail: row.client_email,
    preferredDate: row.preferred_date,
    preferredTime: row.preferred_time,
    preferredHub: row.preferred_hub,
    notes: row.notes ?? undefined,
    status: row.status,
    agentName: row.agent_name,
    agentNotes: row.agent_notes ?? undefined,
    dealUpdate: row.deal_update ?? undefined,
    userId: row.user_id ?? undefined,
  };
}

const INQUIRY_COLUMNS: Record<string, string> = {
  kind: 'kind',
  itemId: 'item_id',
  itemTitle: 'item_title',
  itemPrice: 'item_price',
  campus: 'campus',
  clientName: 'client_name',
  clientPhone: 'client_phone',
  clientEmail: 'client_email',
  preferredDate: 'preferred_date',
  preferredTime: 'preferred_time',
  preferredHub: 'preferred_hub',
  notes: 'notes',
  status: 'status',
  agentName: 'agent_name',
  agentNotes: 'agent_notes',
  dealUpdate: 'deal_update',
  userId: 'user_id',
};

function fromInquiryPatch(patch: Partial<CloudInquiry>) {
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    const col = INQUIRY_COLUMNS[k];
    if (col && v !== undefined) row[col] = k === 'clientEmail' ? String(v).trim().toLowerCase() : v;
  }
  return row;
}

// ---------------------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------------------

export async function listActiveProperties(): Promise<CloudProperty[]> {
  const cache = listCache();
  if (cache.activeProperties && Date.now() - cache.activeProperties.at < LIST_CACHE_TTL_MS) {
    return cache.activeProperties.data;
  }
  const { data, error } = await db()
    .from('properties')
    .select(PROPERTY_SELECT)
    .eq('is_sold', false)
    .eq('is_archived', false)
    .gte('id', RESET_EPOCH_ID)
    .order('id', { ascending: false });
  if (error) fail('Loading properties', error);
  const rows = (data || []).map(toProperty);
  cache.activeProperties = { at: Date.now(), data: rows };
  return rows;
}

/** All properties (active, archived, sold) for Agent Workspace or Super Admin Console. */
export async function listManagedProperties(agentId?: number): Promise<CloudProperty[]> {
  let q = db()
    .from('properties')
    .select(PROPERTY_SELECT)
    .gte('id', RESET_EPOCH_ID)
    .order('id', { ascending: false });
  if (agentId != null && Number.isFinite(agentId)) {
    q = q.eq('agent_id', agentId);
  }
  const { data, error } = await q;
  if (error) fail('Loading managed properties', error);
  return (data || []).map(toProperty);
}

export async function updateCloudProperty(
  id: number,
  patch: Partial<CloudProperty>
): Promise<CloudProperty | null> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.type !== undefined) row.type = patch.type;
  if (patch.rent !== undefined) row.rent = patch.rent;
  if (patch.location !== undefined) row.location = patch.location;
  if (patch.distance !== undefined) row.distance = patch.distance;
  if (patch.campus !== undefined) row.campus = patch.campus;
  if (patch.description !== undefined) row.description = patch.description;
  if (patch.amenities !== undefined) row.amenities = patch.amenities;
  if (patch.agent_id !== undefined) row.agent_id = patch.agent_id;

  const { data, error } = await db()
    .from('properties')
    .update(row)
    .eq('id', id)
    .select(PROPERTY_SELECT)
    .maybeSingle();
  if (error) fail('Updating property', error);
  invalidate();
  return data ? toProperty(data) : null;
}

export async function setCloudPropertyArchived(id: number, archived: boolean): Promise<boolean> {
  const now = new Date().toISOString();
  const { error, count } = await db()
    .from('properties')
    .update(
      {
        is_archived: archived,
        archived_at: archived ? now : null,
        updated_at: now,
      },
      { count: 'exact' }
    )
    .eq('id', id);
  if (error) fail(archived ? 'Archiving property' : 'Restoring property', error);
  invalidate();
  return (count ?? 0) > 0;
}

export async function listSoldProperties(): Promise<CloudProperty[]> {
  const cache = listCache();
  if (cache.soldProperties && Date.now() - cache.soldProperties.at < LIST_CACHE_TTL_MS) {
    return cache.soldProperties.data;
  }
  const { data, error } = await db()
    .from('properties')
    .select(PROPERTY_SELECT)
    .eq('is_sold', true)
    .order('sold_at', { ascending: false, nullsFirst: false });
  if (error) fail('Loading sold properties', error);
  const rows = (data || []).map(toProperty);
  cache.soldProperties = { at: Date.now(), data: rows };
  return rows;
}

export async function getPropertyRecord(id: number): Promise<(CloudProperty & { reviews: any[] }) | null> {
  if (!Number.isFinite(id)) return null;
  const { data, error } = await db()
    .from('properties')
    .select('*, agents(*), reviews(*)')
    .eq('id', id)
    .maybeSingle();
  if (error) fail('Loading property', error);
  return data ? { ...toProperty(data), reviews: data.reviews || [] } : null;
}

export async function addCloudProperty(prop: CloudProperty): Promise<CloudProperty> {
  const { data, error } = await db().from('properties').upsert(fromProperty(prop)).select(PROPERTY_SELECT).single();
  if (error) fail('Saving property', error);
  invalidate();
  return toProperty(data);
}

export async function removeCloudProperty(id: number): Promise<boolean> {
  const { error, count } = await db().from('properties').delete({ count: 'exact' }).eq('id', id);
  if (error) fail('Deleting property', error);
  invalidate();
  return (count ?? 0) > 0;
}

export async function markCloudPropertySold(id: number): Promise<boolean> {
  const { data: existing, error: fetchErr } = await db()
    .from('properties')
    .select('id, image, images, videos')
    .eq('id', id)
    .maybeSingle();
  if (fetchErr) fail('Loading property to mark sold', fetchErr);
  if (!existing) return false;

  const imagesArr: string[] = Array.isArray(existing.images) ? existing.images.filter(Boolean) : [];
  const videosArr: string[] = Array.isArray(existing.videos) ? existing.videos.filter(Boolean) : [];
  const cover: string | null = existing.image || imagesArr[0] || null;

  const urlsToDelete = [
    ...videosArr,
    ...imagesArr.filter((u) => u !== cover),
  ];
  if (urlsToDelete.length > 0) {
    await deleteStorageUrls(urlsToDelete).catch(() => 0);
  }

  const now = new Date().toISOString();
  const { error, count } = await db()
    .from('properties')
    .update(
      {
        is_sold: true,
        sold_at: now,
        updated_at: now,
        image: cover,
        images: cover ? [cover] : [],
        videos: [],
      },
      { count: 'exact' }
    )
    .eq('id', id);
  if (error) fail('Marking property sold', error);
  invalidate();
  return (count ?? 0) > 0;
}

export async function purgeOldSoldMedia(olderThanDays = 40): Promise<{
  propertiesPurged: number;
  itemsPurged: number;
  filesDeleted: number;
}> {
  const days = Math.max(7, Math.floor(olderThanDays || 40));
  const now = new Date().toISOString();
  const cutoff = new Date(Date.now() - days * 86_400_000).toISOString();

  let propertiesPurged = 0;
  let itemsPurged = 0;
  let filesDeleted = 0;

  const { data: oldProps, error: propErr } = await db()
    .from('properties')
    .select('id, image, images, videos')
    .eq('is_sold', true)
    .is('media_purged_at', null)
    .or(`sold_at.lt.${cutoff},and(sold_at.is.null,updated_at.lt.${cutoff})`);
  if (propErr) fail('Querying sold properties for media purge', propErr);

  if (oldProps?.length) {
    const propUrls = oldProps.flatMap((p: any) => [
      ...(p.image ? [p.image] : []),
      ...(Array.isArray(p.images) ? p.images : []),
      ...(Array.isArray(p.videos) ? p.videos : []),
    ]);
    filesDeleted += await deleteStorageUrls(propUrls).catch(() => 0);

    const ids = oldProps.map((p: any) => p.id);
    const { error: updErr, count } = await db()
      .from('properties')
      .update(
        { image: null, images: [], videos: [], media_purged_at: now, updated_at: now },
        { count: 'exact' }
      )
      .in('id', ids);
    if (updErr) fail('Updating purged sold properties', updErr);
    propertiesPurged = count ?? ids.length;
  }

  const { data: oldItems, error: itemErr } = await db()
    .from('marketplace_items')
    .select('id, data')
    .eq('status', 'Sold')
    .is('media_purged_at', null)
    .lt('updated_at', cutoff);
  if (itemErr) fail('Querying sold marketplace items for media purge', itemErr);

  if (oldItems?.length) {
    const itemUrls = oldItems
      .map((row: any) => row.data?.image)
      .filter((u: unknown): u is string => typeof u === 'string' && u.length > 0);
    filesDeleted += await deleteStorageUrls(itemUrls).catch(() => 0);

    for (const row of oldItems) {
      const nextData = { ...(row.data || {}), image: '' };
      const { error: updItemErr } = await db()
        .from('marketplace_items')
        .update({ data: nextData, media_purged_at: now, updated_at: now })
        .eq('id', row.id);
      if (updItemErr) fail('Updating purged sold marketplace item', updItemErr);
      itemsPurged += 1;
    }
  }

  invalidate();
  return { propertiesPurged, itemsPurged, filesDeleted };
}

const AUTO_PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

/**
 * Throttled background sweep that automatically removes Supabase Storage images
 * for sold properties/items older than 40 days while preserving all ledger records.
 */
export function maybeAutoPurgeSoldMedia(olderThanDays = 40): void {
  const now = Date.now();
  if (globalThis.__uninestLastAutoPurge && now - globalThis.__uninestLastAutoPurge < AUTO_PURGE_INTERVAL_MS) {
    return;
  }
  globalThis.__uninestLastAutoPurge = now;
  void purgeOldSoldMedia(olderThanDays).catch((err) => {
    console.warn('[sold-auto-purge] skipped:', (err as Error)?.message);
  });
}

// ---------------------------------------------------------------------------------------
// Marketplace
// ---------------------------------------------------------------------------------------

export async function listMarketplaceItems(
  statuses?: string[],
  includePrivate = false
): Promise<CloudMarketplaceItem[]> {
  const cache = listCache();
  const cacheKey = `${(statuses || []).slice().sort().join(',')}:${includePrivate ? '1' : '0'}`;
  const cached = cache.marketplace[cacheKey];
  if (cached && Date.now() - cached.at < LIST_CACHE_TTL_MS) {
    return cached.data;
  }

  const columns = includePrivate
    ? 'id, listing_ref, status, data, private_data, media_purged_at, updated_at'
    : 'id, listing_ref, status, data, media_purged_at, updated_at';

  let q = db()
    .from('marketplace_items')
    .select(columns)
    .neq('listing_ref', LEGACY_STATE_REF)
    .gte('id', RESET_EPOCH_ID)
    .order('id', { ascending: false });
  if (statuses?.length) q = q.in('status', statuses);
  const { data, error } = await q;
  if (error) fail('Loading marketplace items', error);
  const rows = (data || []).map(toMarketplaceItem);
  cache.marketplace[cacheKey] = { at: Date.now(), data: rows };
  return rows;
}

async function findMarketplaceRow(listingRefOrId: string | number) {
  const key = String(listingRefOrId).trim();
  const numeric = /^\d+$/.test(key);
  const { data, error } = await db()
    .from('marketplace_items')
    .select('id, listing_ref, status, data, private_data, updated_at')
    .or(numeric ? `listing_ref.eq.${key},id.eq.${key}` : `listing_ref.eq.${key}`)
    .neq('listing_ref', LEGACY_STATE_REF)
    .limit(1)
    .maybeSingle();
  if (error) fail('Loading marketplace item', error);
  return data;
}

export async function getMarketplaceItem(listingRefOrId: string | number): Promise<CloudMarketplaceItem | null> {
  const row = await findMarketplaceRow(listingRefOrId);
  return row ? toMarketplaceItem(row) : null;
}

export async function addCloudMarketplaceItem(item: CloudMarketplaceItem): Promise<CloudMarketplaceItem> {
  const row = { ...fromMarketplaceItem(item), updated_at: new Date().toISOString() };
  const { data, error } = await db()
    .from('marketplace_items')
    .upsert(row, { onConflict: 'listing_ref' })
    .select('id, listing_ref, status, data, private_data, updated_at')
    .single();
  if (error) fail('Saving marketplace item', error);
  invalidate();
  return toMarketplaceItem(data);
}

export async function updateCloudMarketplaceItem(
  listingRefOrId: string | number,
  patch: Partial<CloudMarketplaceItem>
): Promise<CloudMarketplaceItem | null> {
  const existing = await findMarketplaceRow(listingRefOrId);
  if (!existing) return null;
  const merged = { ...toMarketplaceItem(existing), ...patch, id: Number(existing.id), listingRef: existing.listing_ref };
  const row = fromMarketplaceItem(merged as CloudMarketplaceItem);
  // Never blank out seller private details with an empty patch.
  for (const k of PRIVATE_KEYS) {
    if (!row.private_data[k] && existing.private_data?.[k]) row.private_data[k] = existing.private_data[k];
  }
  const { data, error } = await db()
    .from('marketplace_items')
    .update({ status: row.status, data: row.data, private_data: row.private_data, updated_at: new Date().toISOString() })
    .eq('id', existing.id)
    .select('id, listing_ref, status, data, private_data, updated_at')
    .single();
  if (error) fail('Updating marketplace item', error);
  invalidate();
  return toMarketplaceItem(data);
}

export async function removeCloudMarketplaceItem(listingRefOrId: string | number): Promise<boolean> {
  const existing = await findMarketplaceRow(listingRefOrId);
  if (!existing) return false;
  const { error } = await db().from('marketplace_items').delete().eq('id', existing.id);
  if (error) fail('Deleting marketplace item', error);
  invalidate();
  return true;
}

// ---------------------------------------------------------------------------------------
// Inquiries
// ---------------------------------------------------------------------------------------

export async function listInquiries(filter?: { clientEmail?: string; userId?: string }): Promise<CloudInquiry[]> {
  let q = db().from('inquiries').select('*').order('created_at', { ascending: false });
  if (filter?.clientEmail && filter?.userId) {
    q = q.or(`client_email.eq.${filter.clientEmail.trim().toLowerCase()},user_id.eq.${filter.userId}`);
  } else if (filter?.clientEmail) {
    q = q.eq('client_email', filter.clientEmail.trim().toLowerCase());
  } else if (filter?.userId) {
    q = q.eq('user_id', filter.userId);
  }
  const { data, error } = await q;
  if (error) fail('Loading inquiries', error);
  return (data || []).map(toInquiry);
}

export async function getInquiry(refCode: string): Promise<CloudInquiry | null> {
  const { data, error } = await db()
    .from('inquiries')
    .select('*')
    .eq('ref_code', refCode.trim().toUpperCase())
    .maybeSingle();
  if (error) fail('Loading inquiry', error);
  return data ? toInquiry(data) : null;
}

export async function addCloudInquiry(inq: CloudInquiry): Promise<CloudInquiry> {
  const row = {
    ref_code: inq.refCode.trim().toUpperCase(),
    created_at: inq.createdAt || new Date().toISOString(),
    ...fromInquiryPatch(inq),
  };
  const { data, error } = await db().from('inquiries').insert(row).select('*').single();
  if (error) fail('Saving inquiry', error);
  invalidate();
  return toInquiry(data);
}

export async function updateCloudInquiry(refCode: string, patch: Partial<CloudInquiry>): Promise<CloudInquiry | null> {
  const { data, error } = await db()
    .from('inquiries')
    .update({ ...fromInquiryPatch(patch), updated_at: new Date().toISOString() })
    .eq('ref_code', refCode.trim().toUpperCase())
    .select('*')
    .maybeSingle();
  if (error) fail('Updating inquiry', error);
  invalidate();
  return data ? toInquiry(data) : null;
}

// ---------------------------------------------------------------------------------------
// Snapshot (kept for pages that render several collections at once)
// ---------------------------------------------------------------------------------------

/**
 * Whole-app snapshot. Four parallel indexed queries; cached for 1.5s per server instance
 * and dropped immediately after any write, so readers never see stale data after a change.
 */
export async function getCloudDatabase(forceRefresh = false): Promise<CloudDatabase> {
  const cached = globalThis.__uninestSnapshot;
  if (!forceRefresh && cached && Date.now() - cached.at < 1500) return cached.db;

  const [properties, soldProperties, marketplace, inquiries] = await Promise.all([
    listActiveProperties(),
    listSoldProperties(),
    listMarketplaceItems(undefined, true),
    listInquiries(),
  ]);
  const snapshot: CloudDatabase = {
    properties,
    soldProperties,
    marketplace,
    inquiries,
    deletedPropertyIds: [],
    deletedMarketplaceRefs: [],
    resetEpoch: RESET_EPOCH_ID,
    updatedAt: new Date().toISOString(),
  };
  globalThis.__uninestSnapshot = { at: Date.now(), db: snapshot };
  return snapshot;
}
