'use server';

import { revalidatePath } from 'next/cache';
import { getSessionContext, invalidateAgentsCache } from '@/lib/access';
import { db } from '@/lib/cloudStore';
import { normalizeWhatsAppDigits } from '@/lib/whatsapp';

export type AgentProfileState = {
  success?: boolean;
  error?: string;
  whatsapp?: string;
} | null;

export async function updateMyAgentProfile(
  _prevState: AgentProfileState,
  formData: FormData
): Promise<AgentProfileState> {
  const { user, agent } = await getSessionContext();
  if (!user || !agent) {
    return { error: 'Only verified UniNest agents can update agent settings.' };
  }

  const rawWhatsapp = String(formData.get('whatsapp') || '').trim();
  const digits = normalizeWhatsAppDigits(rawWhatsapp);
  if (!digits) {
    return {
      error: 'Enter a valid WhatsApp number (e.g. 0712 345 678 or +254712345678).',
    };
  }

  const name = String(formData.get('name') || '').trim();
  const campus = String(formData.get('campus') || '').trim();
  const formattedWhatsapp = `+${digits}`;

  const patch: Record<string, string> = {
    whatsapp: formattedWhatsapp,
  };
  if (name) patch.name = name;
  if (campus) patch.campus = campus;

  const { error } = await db().from('agents').update(patch).eq('id', agent.id);
  if (error) {
    return { error: `Could not update agent profile: ${error.message}` };
  }

  invalidateAgentsCache();
  revalidatePath('/agents');
  revalidatePath('/profile');
  revalidatePath('/post-property');
  revalidatePath('/search');
  revalidatePath('/property');

  return { success: true, whatsapp: formattedWhatsapp };
}
