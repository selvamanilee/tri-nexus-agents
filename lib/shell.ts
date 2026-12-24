// Data every signed-in page shows in the top bar.
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '../db';
import type { SessionUser } from './jwt';

export type Shell = { name: string; role: 'admin' | 'user'; reviewCount: number };

export async function getShell(user: SessionUser): Promise<Shell> {
  const db = await getDb();
  const [row] = await db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, user.id));
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.agentRuns)
    .innerJoin(schema.problemStatements, eq(schema.problemStatements.id, schema.agentRuns.problemId))
    .where(and(eq(schema.problemStatements.userId, user.id), eq(schema.agentRuns.status, 'unapproved')));
  return { name: user.name || user.email, role: row?.role ?? 'user', reviewCount: count };
}
