import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  addCloudInquiry,
  getInquiry,
  getMarketplaceItem,
  listInquiries,
  updateCloudInquiry,
  type CloudInquiry,
} from '@/lib/cloudStore';
import { agentForCampus, getSessionContext } from '@/lib/access';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };
const REF_PATTERN = /^UN-[A-Z]{2,6}-[A-Z0-9]{4,10}$/;

/** What anyone holding a reference code may see: progress, never contact details. */
function publicView(inq: CloudInquiry) {
  return {
    refCode: inq.refCode,
    createdAt: inq.createdAt,
    itemId: inq.itemId,
    itemTitle: inq.itemTitle,
    itemPrice: inq.itemPrice,
    campus: inq.campus,
    clientName: (inq.clientName || '').split(' ')[0],
    preferredDate: inq.preferredDate,
    preferredTime: inq.preferredTime,
    preferredHub: inq.preferredHub,
    status: inq.status,
    agentName: inq.agentName,
    dealUpdate: inq.dealUpdate,
  };
}

function newRefCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return `UN-INQ-${Array.from(crypto.randomBytes(6), (b) => alphabet[b % alphabet.length]).join('')}`;
}

/**
 * GET ?ref=CODE   → progress for that request (full details for its owner or an agent)
 * GET             → agents: every request · signed-in users: their own · others: 401
 */
export async function GET(req: NextRequest) {
  try {
    const { user, agent } = await getSessionContext();
    const ref = new URL(req.url).searchParams.get('ref');

    if (ref) {
      const inq = await getInquiry(ref);
      if (!inq) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404, headers: NO_STORE });
      const isOwner = user && (inq.userId === user.id || inq.clientEmail === user.email);
      return NextResponse.json({ success: true, inquiry: agent || isOwner ? inq : publicView(inq) }, { headers: NO_STORE });
    }

    if (!user) {
      return NextResponse.json({ error: 'Sign in to see your requests.', inquiries: [] }, { status: 401, headers: NO_STORE });
    }
    const inquiries = agent ? await listInquiries() : await listInquiries({ clientEmail: user.email, userId: user.id });
    return NextResponse.json({ success: true, inquiries, total: inquiries.length }, { headers: NO_STORE });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to fetch inquiries' }, { status: 500 });
  }
}

/** A buyer requests an accompanied handover for a marketplace item. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const clientName = String(body?.clientName || '').trim();
    const clientPhone = String(body?.clientPhone || '').trim();
    if (!clientName || !clientPhone) {
      return NextResponse.json({ error: 'Missing client name or phone number' }, { status: 400 });
    }

    const { user } = await getSessionContext();
    const item = body?.itemId ? await getMarketplaceItem(body.itemId).catch(() => null) : null;
    const agent = await agentForCampus(item?.campus || body?.campus);
    const agentName = item?.assignedAgentName || agent.name;

    let refCode = String(body?.refCode || '').trim().toUpperCase();
    if (!REF_PATTERN.test(refCode) || (await getInquiry(refCode))) refCode = newRefCode();

    const saved = await addCloudInquiry({
      refCode,
      createdAt: new Date().toISOString(),
      kind: 'marketplace',
      itemId: item?.id ?? (Number(body?.itemId) || undefined),
      itemTitle: item?.title || String(body?.itemTitle || 'Marketplace item'),
      itemPrice: item?.price || String(body?.itemPrice || ''),
      campus: item?.campus || String(body?.campus || ''),
      clientName,
      clientPhone,
      clientEmail: String(body?.clientEmail || user?.email || '').trim().toLowerCase(),
      preferredDate: String(body?.preferredDate || 'Tomorrow'),
      preferredTime: String(body?.preferredTime || 'Afternoon'),
      preferredHub: String(body?.preferredHub || 'Campus Gate'),
      notes: String(body?.notes || ''),
      status: 'Pending Agent Review',
      agentName,
      agentNotes: '',
      dealUpdate: `Request received. ${agentName} will confirm the handover and verify the item with the seller.`,
      userId: user?.id,
    });

    return NextResponse.json({ success: true, refCode: saved.refCode, inquiry: saved });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save inquiry' }, { status: 500 });
  }
}

/** Verified agents update a request's progress. */
export async function PATCH(req: NextRequest) {
  try {
    const { agent } = await getSessionContext();
    if (!agent) {
      return NextResponse.json({ error: 'Unauthorized: only verified agents can update requests' }, { status: 403 });
    }
    const body = await req.json().catch(() => null);
    const refCode = String(body?.refCode || '').trim();
    if (!refCode) return NextResponse.json({ error: 'Missing refCode' }, { status: 400 });

    const patch: Partial<CloudInquiry> = {};
    if (body.status) patch.status = String(body.status);
    if (body.dealUpdate) patch.dealUpdate = String(body.dealUpdate);
    if (body.agentNotes) patch.agentNotes = String(body.agentNotes);

    const updated = await updateCloudInquiry(refCode, patch);
    if (!updated) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
    return NextResponse.json({ success: true, inquiry: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update inquiry' }, { status: 500 });
  }
}
