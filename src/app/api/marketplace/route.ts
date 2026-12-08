import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import {
  addCloudMarketplaceItem,
  getMarketplaceItem,
  listMarketplaceItems,
  removeCloudMarketplaceItem,
  updateCloudMarketplaceItem,
  type CloudMarketplaceItem,
} from '@/lib/cloudStore';
import { agentForCampus, getSessionContext } from '@/lib/access';
import { normalizeMediaList } from '@/lib/storage';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };
const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&q=80';

/** Fields an agent may edit through `updateData`. */
const EDITABLE_FIELDS = [
  'title', 'category', 'price', 'originalPrice', 'condition', 'campus', 'campusName',
  'location', 'image', 'description', 'verificationMethod', 'postedAt',
] as const;

function toPublic(item: CloudMarketplaceItem): CloudMarketplaceItem {
  const { ownerLegalName, ownerPhone, ownerEmail, ownerPrivateAddress, ...rest } = item;
  void ownerLegalName; void ownerPhone; void ownerEmail; void ownerPrivateAddress;
  return rest as CloudMarketplaceItem;
}

function refresh() {
  try {
    revalidatePath('/');
    revalidatePath('/sold');
    revalidatePath('/profile');
    revalidatePath('/agent');
    revalidatePath('/admin');
  } catch {}
}

function kes(v: unknown) {
  const s = String(v ?? '').trim();
  return /^ksh/i.test(s) ? s : `Ksh ${s}`;
}

/**
 * GET ?scope=public|agent&status=&campus=&category=
 * Public: Live items (or Sold with status=sold). Agents (scope=agent): the review queue,
 * including private seller details. Non-agents asking for scope=agent get the public view.
 */
export async function GET(req: NextRequest) {
  try {
    const params = new URL(req.url).searchParams;
    const status = params.get('status');
    const campus = params.get('campus');
    const category = params.get('category');
    const { isAgent } = await getSessionContext();
    const agentView = params.get('scope') === 'agent' && isAgent;
    const includeAll = params.get('includeAll') === '1';

    const all = await listMarketplaceItems(undefined, agentView);
    const removedRefs = all
      .filter((i) => i.status === 'Sold' || i.status === 'Rejected' || i.status === 'Archived')
      .flatMap((i) => [String(i.id), i.listingRef].filter(Boolean));

    let items = all;
    if (agentView) {
      items = status
        ? items.filter((i) => i.status?.toLowerCase() === status.toLowerCase())
        : includeAll
          ? items
          : items.filter((i) => i.status !== 'Sold' && i.status !== 'Rejected' && i.status !== 'Archived');
    } else {
      items = items.filter((i) => (status === 'sold' ? i.status === 'Sold' : i.status === 'Live'));
    }
    if (campus && campus !== 'All') items = items.filter((i) => i.campus?.toLowerCase() === campus.toLowerCase());
    if (category && category !== 'All') items = items.filter((i) => i.category?.toLowerCase() === category.toLowerCase());

    const out = agentView ? items : items.map(toPublic);
    return NextResponse.json(
      { success: true, items: out, removedRefs, total: out.length, updatedAt: new Date().toISOString() },
      { headers: NO_STORE }
    );
  } catch (err: any) {
    console.error('GET /api/marketplace error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to fetch marketplace items' }, { status: 500 });
  }
}

/** A signed-in student (or agent) lists an item. Agents' items go live immediately. */
export async function POST(req: NextRequest) {
  try {
    const { user, agent } = await getSessionContext();
    if (!user) return NextResponse.json({ error: 'Sign in to list an item.' }, { status: 401 });

    const body = await req.json().catch(() => null);
    if (!body?.title || !body?.price || !body?.campus) {
      return NextResponse.json({ error: 'Missing required item fields: title, price, campus' }, { status: 400 });
    }

    const id = Date.now();
    const listingRef = /^UN-[A-Z]{2,6}-[A-Z0-9]{3,10}$/.test(String(body.listingRef || ''))
      ? String(body.listingRef)
      : `UN-VET-${String(id).slice(-6)}`;
    const assigned = await agentForCampus(body.campus);

    let image = FALLBACK_IMAGE;
    if (body.image) {
      const [stored] = await normalizeMediaList(`marketplace/${id}`, [String(body.image)]).catch(() => []);
      if (stored) image = stored;
    }

    const status: CloudMarketplaceItem['status'] = agent ? 'Live' : 'Pending Agent Verification';
    const saved = await addCloudMarketplaceItem({
      id,
      listingRef,
      title: String(body.title).trim(),
      category: String(body.category || 'General').trim(),
      price: kes(body.price),
      originalPrice: body.originalPrice ? kes(body.originalPrice) : null,
      condition: String(body.condition || 'Gently Used').trim(),
      campus: String(body.campus).trim(),
      campusName: String(body.campusName || body.campus).trim(),
      location: String(body.location || 'Campus Hub').trim(),
      image,
      description: String(body.description || '').trim(),
      verificationMethod: String(body.verificationMethod || 'Hostel Visit'),
      ownerLegalName: String(body.ownerLegalName || user.name),
      ownerPhone: String(body.ownerPhone || ''),
      // Students always list as themselves; agents may list on a seller's behalf.
      ownerEmail: agent ? String(body.ownerEmail || user.email) : user.email,
      ownerPrivateAddress: String(body.ownerPrivateAddress || ''),
      assignedAgentId: assigned.id,
      assignedAgentName: assigned.name,
      submittedAt: new Date().toISOString(),
      status,
      verifiedListing: status === 'Live',
      postedAt: 'Just now',
    });

    refresh();
    return NextResponse.json({ success: true, item: saved, listingRef: saved.listingRef });
  } catch (err: any) {
    console.error('POST /api/marketplace error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to submit marketplace item' }, { status: 500 });
  }
}

/** { listingRef | id, action: approve|reject|sold|schedule, updateData? } */
export async function PATCH(req: NextRequest) {
  try {
    const { user, agent, isAgent } = await getSessionContext();
    if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

    const body = await req.json().catch(() => null);
    const refOrId = body?.listingRef || body?.id;
    if (!refOrId) return NextResponse.json({ error: 'Missing listingRef or id' }, { status: 400 });

    const existing = await getMarketplaceItem(refOrId);
    if (!existing) return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    const isSeller = (existing.ownerEmail || '').toLowerCase() === user.email;

    const action = String(body.action || '');
    let patch: Partial<CloudMarketplaceItem> = {};

    if (action === 'approve' || action === 'reject' || action === 'sold' || action === 'archive' || action === 'unarchive') {
      if (!isAgent) return NextResponse.json({ error: 'Only verified agents can do that.' }, { status: 403 });
      if (action === 'approve' || action === 'unarchive') {
        patch = { status: 'Live', verifiedListing: true, postedAt: action === 'approve' ? 'Just now' : existing.postedAt };
      } else if (action === 'archive') {
        patch = { status: 'Archived' };
      } else {
        patch = { status: action === 'reject' ? 'Rejected' : 'Sold' };
      }
    } else if (action === 'schedule') {
      if (!isAgent && !isSeller) return NextResponse.json({ error: 'Only the seller or an agent can schedule this.' }, { status: 403 });
      const slot = String(body.updateData?.slot || '').slice(0, 120);
      patch = { verificationMethod: slot ? `Hostel Visit: ${slot}` : 'Hostel Visit Scheduled' };
    } else if (body.updateData && typeof body.updateData === 'object') {
      if (!isAgent) return NextResponse.json({ error: 'Only verified agents can edit listings.' }, { status: 403 });
      for (const key of EDITABLE_FIELDS) {
        if (key in body.updateData) (patch as any)[key] = body.updateData[key];
      }
    } else {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    const updated = await updateCloudMarketplaceItem(existing.id, patch);
    refresh();
    return NextResponse.json({ success: true, item: isAgent || agent ? updated : updated && toPublic(updated) });
  } catch (err: any) {
    console.error('PATCH /api/marketplace error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to update marketplace item' }, { status: 500 });
  }
}

/** DELETE ?ref=… | ?id=… (Super Admin only — verified agents archive instead) */
export async function DELETE(req: NextRequest) {
  try {
    const { isSuperAdmin } = await getSessionContext();
    if (!isSuperAdmin) {
      return NextResponse.json(
        { error: 'Only Super Admin can permanently delete marketplace listings. Verified agents may archive or mark items sold.' },
        { status: 403 }
      );
    }
    const params = new URL(req.url).searchParams;
    const refOrId = params.get('ref') || params.get('id');
    if (!refOrId) return NextResponse.json({ error: 'Missing ref or id' }, { status: 400 });
    const removed = await removeCloudMarketplaceItem(refOrId);
    refresh();
    return NextResponse.json({ success: removed });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message }, { status: 500 });
  }
}
