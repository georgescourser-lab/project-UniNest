import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSessionContext } from '@/lib/access';
import { purgeOldSoldMedia } from '@/lib/cloudStore';

export const dynamic = 'force-dynamic';

/** POST { olderThanDays?: number } — Super Admin only. Deletes heavy media from old sold rows (default 40d) while preserving ledger records forever. */
export async function POST(req: NextRequest) {
  try {
    const { user, isSuperAdmin } = await getSessionContext();
    if (!user || !isSuperAdmin) {
      return NextResponse.json(
        { error: 'Unauthorized: only Super Admin can run manual sold-media storage purge.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawDays = Number(body?.olderThanDays);
    const olderThanDays = Number.isFinite(rawDays) ? Math.max(7, Math.floor(rawDays)) : 40;

    const result = await purgeOldSoldMedia(olderThanDays);
    try {
      revalidatePath('/sold');
      revalidatePath('/admin');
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
