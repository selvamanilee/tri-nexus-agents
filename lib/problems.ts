// Data access for problem statements, agents and agent runs. Every query is scoped to
// the signed-in user, so one user can never read or change another user's data.
import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { getDb, schema } from '../db';
import type { RunStatus } from '../db/schema';
import { fillTemplate } from './prompt-template';
import { attachmentsBlock, knowledgeBlock, parsePrior, priorBlock } from './context';
import { projectKnowledge, searchKnowledge, type Passage } from './knowledge';

const { agentRuns, agentSuites, agents, problemStatements } = schema;

// A run still "running" after this long was cut off (for example by a server restart).
const STALE_RUN_MS = 15 * 60 * 1000;

// How many knowledge passages (about 1,200 characters each) an agent run receives.
const KNOWLEDGE_PASSAGES = 10;

export type StatusCounts = Record<RunStatus, number>;

const emptyCounts = (): StatusCounts => ({ running: 0, unapproved: 0, approved: 0, rejected: 0, failed: 0 });

export async function listSuites() {
  const db = await getDb();
  return db.select().from(agentSuites).orderBy(asc(agentSuites.sortOrder));
}

export async function listProblems(userId: string) {
  const db = await getDb();
  const problems = await db
    .select({
      id: problemStatements.id,
      title: problemStatements.title,
      brief: problemStatements.brief,
      suiteId: problemStatements.suiteId,
      suiteName: agentSuites.name,
      createdAt: problemStatements.createdAt,
      updatedAt: problemStatements.updatedAt,
    })
    .from(problemStatements)
    .innerJoin(agentSuites, eq(agentSuites.id, problemStatements.suiteId))
    .where(eq(problemStatements.userId, userId))
    .orderBy(desc(problemStatements.updatedAt));
  if (!problems.length) return [];

  const ids = problems.map((p) => p.id);
  const counts = await db
    .select({ problemId: agentRuns.problemId, status: agentRuns.status, count: sql<number>`count(*)::int` })
    .from(agentRuns)
    .where(inArray(agentRuns.problemId, ids))
    .groupBy(agentRuns.problemId, agentRuns.status);
  const approved = await db
    .selectDistinct({ problemId: agentRuns.problemId, agentId: agentRuns.agentId })
    .from(agentRuns)
    .where(and(inArray(agentRuns.problemId, ids), eq(agentRuns.status, 'approved')));
  const activeAgents = await db
    .select({ id: agents.id, suiteId: agents.suiteId, title: agents.title })
    .from(agents)
    .where(eq(agents.isActive, true))
    .orderBy(asc(agents.sortOrder));

  return problems.map((p) => {
    const status = emptyCounts();
    for (const c of counts) if (c.problemId === p.id) status[c.status] = c.count;
    const suiteAgents = activeAgents.filter((a) => a.suiteId === p.suiteId);
    const isApproved = (agentId: string) => approved.some((r) => r.problemId === p.id && r.agentId === agentId);
    return {
      ...p,
      status,
      versions: Object.values(status).reduce((a, b) => a + b, 0),
      approvedAgents: suiteAgents.filter((a) => isApproved(a.id)).length,
      totalAgents: suiteAgents.length,
      /** The first agent in run order without an approved version. */
      nextAgent: suiteAgents.find((a) => !isApproved(a.id))?.title ?? null,
    };
  });
}

async function ownedProblem(userId: string, problemId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(problemId)) return undefined;
  const db = await getDb();
  const [problem] = await db
    .select()
    .from(problemStatements)
    .where(and(eq(problemStatements.id, problemId), eq(problemStatements.userId, userId)));
  return problem;
}

/** Everything the details page shows: the problem, its suite, the agents and every run version. */
export async function getProblemDetail(userId: string, problemId: string) {
  const problem = await ownedProblem(userId, problemId);
  if (!problem) return null;
  const db = await getDb();

  await db
    .update(agentRuns)
    .set({ status: 'failed', error: 'Interrupted before the agent finished.', completedAt: new Date() })
    .where(
      and(
        eq(agentRuns.problemId, problem.id),
        eq(agentRuns.status, 'running'),
        lt(agentRuns.createdAt, new Date(Date.now() - STALE_RUN_MS))
      )
    );

  const [suite] = await db.select().from(agentSuites).where(eq(agentSuites.id, problem.suiteId));
  const runs = await db
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.problemId, problem.id))
    .orderBy(desc(agentRuns.version));
  // Inactive agents stay visible where they already have versions, so no history is hidden.
  const suiteAgents = (
    await db.select().from(agents).where(eq(agents.suiteId, problem.suiteId)).orderBy(asc(agents.sortOrder))
  ).filter((a) => a.isActive || runs.some((r) => r.agentId === a.id));

  return { problem, suite, agents: suiteAgents, runs, knowledge: await projectKnowledge(problem.id) };
}

export type ProblemDetail = NonNullable<Awaited<ReturnType<typeof getProblemDetail>>>;

export async function createProblem(
  userId: string,
  input: { suiteId: string; title: string; brief: string; attachments: { name: string; text: string }[] }
) {
  const db = await getDb();
  const [suite] = await db.select({ id: agentSuites.id }).from(agentSuites).where(eq(agentSuites.id, input.suiteId));
  if (!suite) return null;
  const [problem] = await db
    .insert(problemStatements)
    .values({ userId, ...input })
    .returning({ id: problemStatements.id });
  return problem;
}

export async function deleteProblem(userId: string, problemId: string) {
  const problem = await ownedProblem(userId, problemId);
  if (!problem) return false;
  const db = await getDb();
  await db.delete(problemStatements).where(eq(problemStatements.id, problem.id));
  return true;
}

export type RunRequest = { agentId: string; basedOnRunId?: string; feedback?: string };

/**
 * Validates a run request and prepares the new version: its number, both prompts,
 * and the agent and problem it belongs to. Returns an error message instead when invalid.
 */
export async function prepareRun(userId: string, problemId: string, request: RunRequest) {
  const problem = await ownedProblem(userId, problemId);
  if (!problem) return { error: 'Problem statement not found.', status: 404 } as const;
  if (!/^[0-9a-f-]{36}$/i.test(request.agentId)) return { error: 'Unknown agent.', status: 400 } as const;
  const db = await getDb();

  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, request.agentId), eq(agents.suiteId, problem.suiteId)));
  if (!agent) return { error: 'Unknown agent.', status: 400 } as const;
  if (!agent.isActive) return { error: 'This agent is inactive. An admin can reactivate it under Agents & prompts.', status: 409 } as const;

  const existing = await db
    .select()
    .from(agentRuns)
    .where(and(eq(agentRuns.problemId, problem.id), eq(agentRuns.agentId, agent.id)))
    .orderBy(desc(agentRuns.version));
  const fresh = Date.now() - STALE_RUN_MS;
  if (existing.some((r) => r.status === 'running' && r.createdAt.getTime() > fresh)) {
    return { error: 'This agent is already running.', status: 409 } as const;
  }

  let draft: (typeof existing)[number] | undefined;
  const feedback = request.feedback?.trim() ?? '';
  if (request.basedOnRunId) {
    draft = existing.find((r) => r.id === request.basedOnRunId);
    if (!draft || !draft.content.trim()) return { error: 'The version to revise was not found.', status: 400 } as const;
    if (!feedback) return { error: 'Describe the changes you want.', status: 400 } as const;
  }

  // Earlier agents' latest approved versions become context for this agent.
  const [suite] = await db.select().from(agentSuites).where(eq(agentSuites.id, problem.suiteId));
  const approved = await db
    .select({ agentId: agentRuns.agentId, version: agentRuns.version, content: agentRuns.content })
    .from(agentRuns)
    .where(and(eq(agentRuns.problemId, problem.id), eq(agentRuns.status, 'approved')))
    .orderBy(desc(agentRuns.version));
  const earlier = await db
    .select()
    .from(agents)
    .where(and(eq(agents.suiteId, problem.suiteId), eq(agents.isActive, true), lt(agents.sortOrder, agent.sortOrder)))
    .orderBy(asc(agents.sortOrder));
  const prior = parsePrior(
    earlier
      .map((a) => ({ title: a.title, content: approved.find((r) => r.agentId === a.id)?.content ?? '' }))
      .filter((p) => p.content)
  );

  // RAG: the passages of the project's linked knowledge documents most relevant to this agent's task.
  const linked = await projectKnowledge(problem.id);
  let passages: Passage[] = [];
  if (linked.length) {
    const query = [`${agent.title}: ${agent.summary}`, problem.brief, feedback].filter(Boolean).join('\n\n');
    try {
      passages = await searchKnowledge(userId, query, { docIds: linked.map((d) => d.id), limit: KNOWLEDGE_PASSAGES });
    } catch (error) {
      console.error('Knowledge retrieval error:', error);
      return { error: 'Could not search the knowledge library. Check the Gemini API key and try again.', status: 503 } as const;
    }
  }

  const system = fillTemplate(suite.systemTemplate, agent);
  let user =
    `${suite.briefLabel}:\n${problem.brief.slice(0, 20_000)}` +
    attachmentsBlock(problem.attachments) +
    knowledgeBlock(passages) +
    priorBlock(prior);
  if (draft) {
    user += `\n\nYour current draft:\n<draft>\n${draft.content.slice(0, 40_000)}\n</draft>\n\nReviewer feedback:\n<feedback>\n${feedback.slice(0, 4000)}\n</feedback>\n\nRevise the draft to address the feedback. Return the complete updated deliverable, not just the changes.`;
  } else {
    user += `\n\nProduce the ${agent.title} now.`;
  }

  return {
    problem,
    agent,
    version: (existing[0]?.version ?? 0) + 1,
    system,
    user,
    feedback: draft ? feedback : null,
    basedOnRunId: draft?.id ?? null,
  } as const;
}

export async function insertRun(values: typeof agentRuns.$inferInsert) {
  const db = await getDb();
  const [run] = await db.insert(agentRuns).values(values).returning();
  await db.update(problemStatements).set({ updatedAt: new Date() }).where(eq(problemStatements.id, values.problemId));
  return run;
}

export async function updateRun(runId: string, values: Partial<typeof agentRuns.$inferInsert>) {
  const db = await getDb();
  await db.update(agentRuns).set(values).where(eq(agentRuns.id, runId));
}

/** Approves or rejects one version. Only the owner of the problem statement can review it. */
export async function reviewRun(userId: string, runId: string, action: 'approve' | 'reject', note: string) {
  if (!/^[0-9a-f-]{36}$/i.test(runId)) return { error: 'Version not found.', status: 404 } as const;
  const db = await getDb();
  const [row] = await db
    .select({ run: agentRuns, ownerId: problemStatements.userId })
    .from(agentRuns)
    .innerJoin(problemStatements, eq(problemStatements.id, agentRuns.problemId))
    .where(eq(agentRuns.id, runId));
  if (!row || row.ownerId !== userId) return { error: 'Version not found.', status: 404 } as const;

  const { run } = row;
  const allowed: RunStatus[] = action === 'approve' ? ['unapproved', 'rejected'] : ['unapproved', 'approved'];
  if (!allowed.includes(run.status)) {
    const reason: Record<RunStatus, string> = {
      running: 'This version is still running.',
      failed: 'A failed version cannot be reviewed. Run the agent again.',
      approved: 'This version is already approved.',
      rejected: 'This version is already rejected.',
      unapproved: '',
    };
    return { error: reason[run.status], status: 409 } as const;
  }

  await db
    .update(agentRuns)
    .set({
      status: action === 'approve' ? 'approved' : 'rejected',
      reviewNote: note.trim().slice(0, 4000) || null,
      reviewedBy: userId,
      reviewedAt: new Date(),
    })
    .where(eq(agentRuns.id, run.id));
  await db.update(problemStatements).set({ updatedAt: new Date() }).where(eq(problemStatements.id, run.problemId));
  return { ok: true } as const;
}
