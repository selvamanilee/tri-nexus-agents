// Agent and prompt management: create agents, save prompt versions, switch between them.
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '../db';
import type { PromptFields } from './prompt-template';

const { agentPromptVersions, agentSuites, agents, users } = schema;

export const AGENT_TONES = ['blue', 'purple', 'green', 'amber', 'red', 'teal'] as const;

export async function isAdmin(userId: string) {
  const db = await getDb();
  const [user] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return user?.role === 'admin';
}

export async function listAgentsBySuite() {
  const db = await getDb();
  const suites = await db.select().from(agentSuites).orderBy(asc(agentSuites.sortOrder));
  const rows = await db.select().from(agents).orderBy(asc(agents.sortOrder));
  const counts = await db
    .select({ agentId: agentPromptVersions.agentId, count: sql<number>`count(*)::int` })
    .from(agentPromptVersions)
    .groupBy(agentPromptVersions.agentId);
  return suites.map((suite) => ({
    suite,
    agents: rows
      .filter((a) => a.suiteId === suite.id)
      .map((a) => ({ ...a, versions: counts.find((c) => c.agentId === a.id)?.count ?? 0 })),
  }));
}

export async function getAgentDetail(agentId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(agentId)) return null;
  const db = await getDb();
  const [agent] = await db.select().from(agents).where(eq(agents.id, agentId));
  if (!agent) return null;
  const [suite] = await db.select().from(agentSuites).where(eq(agentSuites.id, agent.suiteId));
  const versions = await db
    .select({ version: agentPromptVersions, author: users.name })
    .from(agentPromptVersions)
    .leftJoin(users, eq(users.id, agentPromptVersions.createdBy))
    .where(eq(agentPromptVersions.agentId, agent.id))
    .orderBy(desc(agentPromptVersions.version));
  const siblings = await db
    .select({ id: agents.id, title: agents.title, sortOrder: agents.sortOrder })
    .from(agents)
    .where(eq(agents.suiteId, agent.suiteId))
    .orderBy(asc(agents.sortOrder));
  return { agent, suite, siblings, versions: versions.map((v) => ({ ...v.version, author: v.author })) };
}

export type { PromptFields };
export type AgentSettings = {
  shortName: string;
  groupName: string | null;
  icon: string;
  tone: string;
  isActive: boolean;
  position: number;
};

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export function readPromptFields(body: unknown): PromptFields | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const fields = {
    title: text(b.title, 200),
    agentName: text(b.agentName, 120),
    role: text(b.role, 200),
    summary: text(b.summary, 1000),
    instructions: typeof b.instructions === 'string' ? b.instructions.trim().slice(0, 40_000) : '',
  };
  if (!fields.title) return { error: 'Enter the report title.' };
  if (!fields.agentName) return { error: 'Enter the agent name.' };
  if (!fields.role) return { error: 'Enter the agent role.' };
  if (!fields.summary) return { error: 'Enter a one-line summary.' };
  if (fields.instructions.length < 20) return { error: 'The prompt instructions are too short.' };
  return fields;
}

export function readSettings(body: unknown): Partial<AgentSettings> {
  const b = (body ?? {}) as Record<string, unknown>;
  const out: Partial<AgentSettings> = {};
  if (typeof b.shortName === 'string' && b.shortName.trim()) out.shortName = text(b.shortName, 40);
  if (typeof b.groupName === 'string') out.groupName = text(b.groupName, 120) || null;
  if (typeof b.icon === 'string' && /^[A-Za-z0-9]{1,40}$/.test(b.icon)) out.icon = b.icon;
  if (typeof b.tone === 'string' && (AGENT_TONES as readonly string[]).includes(b.tone)) out.tone = b.tone;
  if (typeof b.isActive === 'boolean') out.isActive = b.isActive;
  if (typeof b.position === 'number' && Number.isInteger(b.position) && b.position > 0) out.position = b.position;
  return out;
}

/** Renumbers a suite's agents 1..n with `agentId` placed at `position`. */
async function placeAgent(suiteId: string, agentId: string, position: number) {
  const db = await getDb();
  const ordered = await db
    .select({ id: agents.id })
    .from(agents)
    .where(eq(agents.suiteId, suiteId))
    .orderBy(asc(agents.sortOrder));
  const ids = ordered.map((a) => a.id).filter((id) => id !== agentId);
  ids.splice(Math.min(position, ids.length + 1) - 1, 0, agentId);
  for (let i = 0; i < ids.length; i++) {
    await db.update(agents).set({ sortOrder: i + 1 }).where(eq(agents.id, ids[i]));
  }
}

export async function createAgent(
  userId: string,
  input: PromptFields & { suiteId: string; key: string; note: string } & Partial<AgentSettings>
) {
  const db = await getDb();
  const [suite] = await db.select({ id: agentSuites.id }).from(agentSuites).where(eq(agentSuites.id, input.suiteId));
  if (!suite) return { error: 'Choose an agent suite.', status: 400 } as const;
  if (!/^[a-z][a-z0-9-]{1,59}$/.test(input.key)) {
    return { error: 'The key must be 2–60 lower-case letters, numbers or hyphens, starting with a letter.', status: 400 } as const;
  }
  const [taken] = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.suiteId, suite.id), eq(agents.key, input.key)));
  if (taken) return { error: 'Another agent in this suite already uses that key.', status: 409 } as const;

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(agents)
    .where(eq(agents.suiteId, suite.id));
  const [agent] = await db
    .insert(agents)
    .values({
      suiteId: suite.id,
      key: input.key,
      sortOrder: count + 1,
      groupName: input.groupName ?? null,
      title: input.title,
      agentName: input.agentName,
      role: input.role,
      summary: input.summary,
      shortName: input.shortName || input.title.slice(0, 40),
      instructions: input.instructions,
      promptVersion: 1,
      icon: input.icon ?? 'FileText',
      tone: input.tone ?? 'blue',
      isActive: input.isActive ?? true,
    })
    .returning({ id: agents.id });
  await db.insert(agentPromptVersions).values({
    agentId: agent.id,
    version: 1,
    ...pick(input),
    changeNote: input.note || 'Created',
    createdBy: userId,
  });
  if (input.position && input.position <= count) await placeAgent(suite.id, agent.id, input.position);
  return { id: agent.id } as const;
}

const pick = (f: PromptFields) => ({
  title: f.title,
  agentName: f.agentName,
  role: f.role,
  summary: f.summary,
  instructions: f.instructions,
});

/** Saves the edited prompt as the next version and makes it current. */
export async function saveVersion(userId: string, agentId: string, fields: PromptFields, note: string) {
  const detail = await getAgentDetail(agentId);
  if (!detail) return { error: 'Agent not found.', status: 404 } as const;
  const current = detail.versions.find((v) => v.version === detail.agent.promptVersion);
  if (current && (Object.keys(pick(fields)) as (keyof PromptFields)[]).every((k) => current[k] === fields[k])) {
    return { error: 'Nothing changed. Edit the prompt before saving a new version.', status: 400 } as const;
  }
  const version = (detail.versions[0]?.version ?? 0) + 1;
  const db = await getDb();
  await db.insert(agentPromptVersions).values({
    agentId,
    version,
    ...pick(fields),
    changeNote: note.trim().slice(0, 1000) || null,
    createdBy: userId,
  });
  await db
    .update(agents)
    .set({ ...pick(fields), promptVersion: version, updatedAt: new Date() })
    .where(eq(agents.id, agentId));
  return { version } as const;
}

/** Makes an existing version (older or newer) the current prompt again. */
export async function switchVersion(agentId: string, version: number) {
  const detail = await getAgentDetail(agentId);
  if (!detail) return { error: 'Agent not found.', status: 404 } as const;
  const target = detail.versions.find((v) => v.version === version);
  if (!target) return { error: 'Version not found.', status: 404 } as const;
  const db = await getDb();
  await db
    .update(agents)
    .set({ ...pick(target), promptVersion: target.version, updatedAt: new Date() })
    .where(eq(agents.id, agentId));
  return { version } as const;
}

export async function updateSettings(agentId: string, settings: Partial<AgentSettings>) {
  const detail = await getAgentDetail(agentId);
  if (!detail) return { error: 'Agent not found.', status: 404 } as const;
  const { position, ...rest } = settings;
  const db = await getDb();
  if (Object.keys(rest).length) {
    await db.update(agents).set({ ...rest, updatedAt: new Date() }).where(eq(agents.id, agentId));
  }
  if (position && position !== detail.siblings.findIndex((s) => s.id === agentId) + 1) {
    await placeAgent(detail.agent.suiteId, agentId, position);
  }
  return { ok: true } as const;
}
