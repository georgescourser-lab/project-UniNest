import { cache } from 'react';
import { getCurrentUser } from '@/app/actions/authActions';
import { db, listActiveProperties } from '@/lib/cloudStore';

/**
 * Server-side identity + 3-tier RBAC checks (`student` | `agent` | `super_admin`).
 * Identity always comes from the verified session (getCurrentUser); never from
 * request headers, bodies, query strings, or non-httpOnly client cookies.
 */

export const SUPER_ADMIN_EMAILS = ['georgescourser@gmail.com'];
export const VERIFIED_AGENT_EMAILS = ['georgescourser@gmail.com', 'oderocarilus@gmail.com'];

export type UserRole = 'student' | 'agent' | 'super_admin';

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
  is_active?: boolean;
  role?: string | null;
};

const FALLBACK_AGENTS: Agent[] = [
  { id: 1, name: 'George Scourser', email: 'georgescourser@gmail.com', whatsapp: '+254700000001', image: '/images/agent-george.jpg', rating: 5.0, reviews: 24, listings_count: 0, is_active: true, role: 'super_admin' },
  { id: 2, name: 'Odero Carilus', email: 'oderocarilus@gmail.com', whatsapp: '+254700000002', image: '/images/odero.jpg', rating: 5.0, reviews: 19, listings_count: 0, is_active: true, role: 'agent' },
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

export async function listAgents(includeInactive = false): Promise<Agent[]> {
  const cached = globalThis.__uninestAgents;
  let all: Agent[] | null = cached && Date.now() - cached.at < 60_000 ? cached.list : null;

  if (!all) {
    try {
      const { data, error } = await db().from('agents').select('*').order('id', { ascending: true });
      if (!error && data?.length) {
        all = data.map((a: any) => ({
          ...a,
          rating: a.rating != null ? Number(a.rating) : null,
          is_active: a.is_active !== false,
          role: a.role || (SUPER_ADMIN_EMAILS.includes(String(a.email || '').toLowerCase()) ? 'super_admin' : 'agent'),
        })) as Agent[];
        globalThis.__uninestAgents = { at: Date.now(), list: all };
      }
    } catch {}
  }

  const resolved = all || FALLBACK_AGENTS;
  return includeInactive ? resolved : resolved.filter((a) => a.is_active !== false);
}

export async function listAgentsWithCounts(includeInactive = false): Promise<Agent[]> {
  const [agents, properties] = await Promise.all([
    listAgents(includeInactive),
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
    const agents = await listAgents(false);
    const match = agents.find((a) => (a.email || '').trim().toLowerCase() === clean);
    if (match) return match;

    // Also allow users explicitly promoted to 'agent' or 'super_admin' in public.users
    const { data: userRow, error } = await db()
      .from('users')
      .select('id, email, full_name, role')
      .eq('email', clean)
      .in('role', ['agent', 'super_admin'])
      .maybeSingle();

    if (!error && userRow) {
      return {
        id: agents[0]?.id ?? 1,
        name: userRow.full_name || clean.split('@')[0],
        email: clean,
        whatsapp: null,
        image: null,
        rating: 5.0,
        reviews: 0,
        listings_count: 0,
        is_active: true,
        role: userRow.role,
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
  const agents = await listAgents(true);
  return agents.find((a) => Number(a.id) === Number(id)) || null;
}

export async function agentForCampus(campus?: string | null): Promise<Agent> {
  const agents = await listAgents(false);
  const id = CAMPUS_AGENT_ID[String(campus || '').trim()] ?? 1;
  return agents.find((a) => Number(a.id) === id) || agents[0] || FALLBACK_AGENTS[0];
}

export type SessionContext = {
  user: { id: string; email: string; name: string } | null;
  agent: Agent | null;
  role: UserRole;
  isAgent: boolean;
  isSuperAdmin: boolean;
};

/**
 * The verified caller, their agent record (if any), and 3-tier RBAC flags.
 * Wrapped in React cache() so RootLayout, SiteNav, and pages share one lookup per request.
 */
export const getSessionContext = cache(async (): Promise<SessionContext> => {
  const raw = await getCurrentUser().catch(() => null);
  if (!raw?.email) {
    return { user: null, agent: null, role: 'student', isAgent: false, isSuperAdmin: false };
  }
  const user = {
    id: String(raw.id),
    email: String(raw.email).toLowerCase(),
    name: String(raw.name || raw.email.split('@')[0]),
  };

  const [agent, userRow] = await Promise.all([
    findAgentByEmail(user.email),
    db()
      .from('users')
      .select('role')
      .eq('email', user.email)
      .maybeSingle()
      .then(
        (r) => r.data,
        () => null
      ),
  ]);

  const isSuperAdmin = Boolean(
    SUPER_ADMIN_EMAILS.includes(user.email) ||
      userRow?.role === 'super_admin' ||
      agent?.role === 'super_admin'
  );
  const isAgent = isSuperAdmin || Boolean(agent && agent.is_active !== false);
  const role: UserRole = isSuperAdmin ? 'super_admin' : isAgent ? 'agent' : 'student';

  return { user, agent, role, isAgent, isSuperAdmin };
});
