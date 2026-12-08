'use server';

import { revalidatePath } from 'next/cache';
import {
  getSessionContext,
  invalidateAgentsCache,
  listAgents,
  SUPER_ADMIN_EMAILS,
} from '@/lib/access';
import { db, updateCloudInquiry } from '@/lib/cloudStore';
import { normalizeWhatsAppDigits } from '@/lib/whatsapp';

export type AdminUserRecord = {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  created_at: string;
  last_sign_in_at: string | null;
};

function revalidateAllPortals() {
  revalidatePath('/admin');
  revalidatePath('/agent');
  revalidatePath('/agents');
  revalidatePath('/profile');
  revalidatePath('/search');
}

export async function listAllUsersAndAgents() {
  const { isSuperAdmin } = await getSessionContext();
  if (!isSuperAdmin) {
    throw new Error('Unauthorized: Super Admin access required.');
  }

  const [{ data: usersData, error: uErr }, agents] = await Promise.all([
    db()
      .from('users')
      .select('id, email, full_name, role, created_at, last_sign_in_at')
      .order('last_sign_in_at', { ascending: false, nullsFirst: false }),
    listAgents(true),
  ]);

  if (uErr) throw new Error(`Loading users: ${uErr.message}`);
  return {
    users: (usersData || []) as AdminUserRecord[],
    agents,
  };
}

export async function promoteUserToAgent(
  userId: string,
  details?: { name?: string; whatsapp?: string; campus?: string }
) {
  const { isSuperAdmin } = await getSessionContext();
  if (!isSuperAdmin) return { error: 'Unauthorized: Super Admin access required.' };

  const { data: userRow, error: uErr } = await db()
    .from('users')
    .select('id, email, full_name, role')
    .eq('id', userId)
    .maybeSingle();

  if (uErr || !userRow) return { error: 'User not found.' };

  const cleanEmail = String(userRow.email || '').trim().toLowerCase();
  const displayName = (details?.name || userRow.full_name || cleanEmail.split('@')[0]).trim();
  const digits = details?.whatsapp ? normalizeWhatsAppDigits(details.whatsapp) : null;
  const formattedWa = digits ? `+${digits}` : null;
  const nextRole =
    SUPER_ADMIN_EMAILS.includes(cleanEmail) || userRow.role === 'super_admin'
      ? 'super_admin'
      : 'agent';

  // Update public.users role
  const { error: updErr } = await db()
    .from('users')
    .update({ role: nextRole })
    .eq('id', userRow.id);
  if (updErr) return { error: `Could not update user role: ${updErr.message}` };

  // Upsert or activate public.agents record
  const { data: existingAgent } = await db()
    .from('agents')
    .select('id, whatsapp')
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (existingAgent) {
    const { error: agErr } = await db()
      .from('agents')
      .update({
        name: displayName,
        whatsapp: formattedWa ?? existingAgent.whatsapp,
        campus: details?.campus?.trim() || undefined,
        is_active: true,
        role: nextRole,
      })
      .eq('id', existingAgent.id);
    if (agErr) return { error: `Could not activate agent: ${agErr.message}` };
  } else {
    const { error: insErr } = await db().from('agents').insert({
      name: displayName,
      email: cleanEmail,
      whatsapp: formattedWa,
      image: '/images/agent-1.svg',
      rating: 5.0,
      reviews: 0,
      listings_count: 0,
      campus: details?.campus?.trim() || 'Campus Area',
      is_active: true,
      role: nextRole,
    });
    if (insErr) return { error: `Could not create agent record: ${insErr.message}` };
  }

  invalidateAgentsCache();
  revalidateAllPortals();
  return { success: true };
}

export async function demoteAgentToStudent(agentId: number) {
  const { isSuperAdmin } = await getSessionContext();
  if (!isSuperAdmin) return { error: 'Unauthorized: Super Admin access required.' };

  const { data: agentRow, error: aErr } = await db()
    .from('agents')
    .select('id, email, role')
    .eq('id', agentId)
    .maybeSingle();

  if (aErr || !agentRow) return { error: 'Agent not found.' };

  const cleanEmail = String(agentRow.email || '').trim().toLowerCase();
  if (SUPER_ADMIN_EMAILS.includes(cleanEmail) || agentRow.role === 'super_admin') {
    return { error: 'Super Admin cannot be demoted.' };
  }

  const { error: updAgentErr } = await db()
    .from('agents')
    .update({ is_active: false })
    .eq('id', agentRow.id);
  if (updAgentErr) return { error: `Could not deactivate agent: ${updAgentErr.message}` };

  if (cleanEmail) {
    await db().from('users').update({ role: 'student' }).ilike('email', cleanEmail);
  }

  invalidateAgentsCache();
  revalidateAllPortals();
  return { success: true };
}

export async function adminUpdateAgent(
  agentId: number,
  patch: { name?: string; whatsapp?: string; campus?: string; is_active?: boolean }
) {
  const { isSuperAdmin } = await getSessionContext();
  if (!isSuperAdmin) return { error: 'Unauthorized: Super Admin access required.' };

  const update: Record<string, unknown> = {};
  if (patch.name !== undefined && patch.name.trim()) update.name = patch.name.trim();
  if (patch.campus !== undefined) update.campus = patch.campus.trim();
  if (patch.is_active !== undefined) update.is_active = Boolean(patch.is_active);
  if (patch.whatsapp !== undefined) {
    const clean = patch.whatsapp.trim();
    if (clean) {
      const digits = normalizeWhatsAppDigits(clean);
      if (!digits) {
        return { error: 'Enter a valid WhatsApp number (e.g. 0712 345 678 or +254712345678).' };
      }
      update.whatsapp = `+${digits}`;
    }
  }

  const { error } = await db().from('agents').update(update).eq('id', agentId);
  if (error) return { error: `Could not update agent: ${error.message}` };

  invalidateAgentsCache();
  revalidateAllPortals();
  return { success: true };
}

export async function updateInquiryStatus(
  refCode: string,
  patch: { status?: string; dealUpdate?: string; agentNotes?: string; agentName?: string }
) {
  const { isAgent, isSuperAdmin } = await getSessionContext();
  if (!isAgent) return { error: 'Only verified agents can update inquiries.' };

  const safePatch: Record<string, string> = {};
  if (patch.status !== undefined) safePatch.status = patch.status.trim();
  if (patch.dealUpdate !== undefined) safePatch.dealUpdate = patch.dealUpdate.trim();
  if (patch.agentNotes !== undefined) safePatch.agentNotes = patch.agentNotes.trim();
  if (isSuperAdmin && patch.agentName !== undefined && patch.agentName.trim()) {
    safePatch.agentName = patch.agentName.trim();
  }

  try {
    const updated = await updateCloudInquiry(refCode, safePatch);
    if (!updated) return { error: 'Inquiry not found.' };
    revalidateAllPortals();
    return { success: true, inquiry: updated };
  } catch (err) {
    return { error: `Could not update inquiry: ${(err as Error).message}` };
  }
}
