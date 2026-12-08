import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSessionContext } from '@/lib/access';
import { purgeOldSoldMedia } from '@/lib/cloudStore';

export const dynamic = 'force-dynamic';

/** POST { olderThanDays?: number } — Verified agents only. Deletes heavy media from old sold rows while keeping ledger records permanently. */
export async function POST(req: NextRequest) {
  try {
    const { user, agent } = await getSessionContext();
    if (!user || !agent) {
      return NextResponse.json(
        { error: 'Unauthorized: only verified agents can purge archived sold media.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawDays = Number(body?.olderThanDays);
    const olderThanDays = Number.isFinite(rawDays) ? Math.max(7, Math.floor(rawDays)) : 30;

    const result = await purgeOldSoldMedia(olderThanDays);
    try {
      revalidatePath('/sold');
    } catch {}

    return NextResponse.json({ success: true, olderThanDays, ...result });
  } catch (err: any) {
    console.error('POST /api/admin/purge-sold-media error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to purge old sold media.' },
      { status: 500 }
    );
  }
}
