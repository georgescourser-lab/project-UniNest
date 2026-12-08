import { cache } from 'react';
import { getCurrentUser } from '@/app/actions/authActions';
import { db, listActiveProperties } from '@/lib/cloudStore';

/**
 * Server-side identity + role checks. Identity always comes from the verified session
 * (getCurrentUser); never from request headers, bodies, query strings or client cookies.
 */

export const VERIFIED_AGENT_EMAILS = ['georgescourser@gmail.com', 'oderocarilus@gmail.com'];

export type Agent = {
  id: number;
  name: string;
  email: string | null;
  whatsapp: string | null;
  image: string | null;
  rating: number | null;
  reviews: number | null;
  listings_count: number | null;
  campus?: string | null;
};

const FALLBACK_AGENTS: Agent[] = [
  { id: 1, name: 'George Scourser', email: 'georgescourser@gmail.com', whatsapp: '+254700000001', image: '/images/agent-george.jpg', rating: 5.0, reviews: 24, listings_count: 0 },
  { id: 2, name: 'Odero Carilus', email: 'oderocarilus@gmail.com', whatsapp: '+254700000002', image: '/images/odero.jpg', rating: 5.0, reviews: 19, listings_count: 0 },
];

/** Which agent handles each campus (marketplace verification + viewings). */
export const CAMPUS_AGENT_ID: Record<string, number> = {
  KU: 1, UoN: 1, USIU: 1, Moi: 1,
  JKUAT: 2, Strathmore: 2, Daystar: 2, MKU: 2, Egerton: 2,
};

declare global {
  // eslint-disable-next-line no-var
  var __uninestAgents: { at: number; list: Agent[] } | undefined;
}

export function invalidateAgentsCache() {
  globalThis.__uninestAgents = undefined;
}

export async function listAgents(): Promise<Agent[]> {
  const cached = globalThis.__uninestAgents;
  if (cached && Date.now() - cached.at < 60_000) return cached.list;
  try {
    const { data, error } = await db().from('agents').select('*').order('id', { ascending: true });
    if (!error && data?.length) {
      const list = data.map((a: any) => ({ ...a, rating: a.rating != null ? Number(a.rating) : null })) as Agent[];
      globalThis.__uninestAgents = { at: Date.now(), list };
      return list;
    }
  } catch {}
  return FALLBACK_AGENTS;
}

export async function listAgentsWithCounts(): Promise<Agent[]> {
  const [agents, properties] = await Promise.all([
    listAgents(),
    listActiveProperties().catch(() => []),
  ]);
  const counts = new Map<number, number>();
  for (const prop of properties) {
    if (prop.agent_id != null) {
      const id = Number(prop.agent_id);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return agents.map((agent) => ({
    ...agent,
    listings_count: counts.get(Number(agent.id)) ?? agent.listings_count ?? 0,
  }));
}

export async function findAgentByEmail(email?: string | null): Promise<Agent | null> {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return null;

  try {
    const agents = await listAgents();
    const match = agents.find((a) => (a.email || '').trim().toLowerCase() === clean);
    if (match) return match;

    // Also allow users explicitly promoted to 'agent' in public.users
    const { data: userRow, error } = await db()
      .from('users')
      .select('id, email, full_name, role')
      .eq('email', clean)
      .eq('role', 'agent')
      .maybeSingle();

    if (!error && userRow) {
      return {
        id: agents[0]?.id ?? 1,
        name: userRow.full_name || clean.split('@')[0],
        email: clean,
        whatsapp: agents[0]?.whatsapp ?? null,
        image: agents[0]?.image ?? null,
        rating: 5.0,
        reviews: 0,
        listings_count: 0,
      };
    }

    return null;
  } catch {
    if (VERIFIED_AGENT_EMAILS.includes(clean)) {
      return FALLBACK_AGENTS.find((a) => a.email === clean) || null;
    }
    return null;
  }
}

export async function findAgentById(id?: number | null): Promise<Agent | null> {
  if (id == null) return null;
  const agents = await listAgents();
  return agents.find((a) => Number(a.id) === Number(id)) || null;
}

export async function agentForCampus(campus?: string | null): Promise<Agent> {
  const agents = await listAgents();
  const id = CAMPUS_AGENT_ID[String(campus || '').trim()] ?? 1;
  return agents.find((a) => Number(a.id) === id) || agents[0] || FALLBACK_AGENTS[0];
}

export type SessionContext = {
  user: { id: string; email: string; name: string } | null;
  agent: Agent | null;
  role: 'agent' | 'student';
};

/**
 * The verified caller and, if they are one, their agent record.
 * Wrapped in React cache() so RootLayout, SiteNav, and pages share one lookup per request.
 */
export const getSessionContext = cache(async (): Promise<SessionContext> => {
  const raw = await getCurrentUser().catch(() => null);
  if (!raw?.email) return { user: null, agent: null, role: 'student' };
  const user = {
    id: String(raw.id),
    email: String(raw.email).toLowerCase(),
    name: String(raw.name || raw.email.split('@')[0]),
  };
  const agent = await findAgentByEmail(user.email);
  return { user, agent, role: agent ? 'agent' : 'student' };
});
