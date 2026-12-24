import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requirePageUser } from '../../../lib/auth';
import { getProblemDetail } from '../../../lib/problems';
import { getShell } from '../../../lib/shell';
import ProblemWorkspace, { type Detail } from './ProblemWorkspace';

export const metadata: Metadata = { title: 'Project · TriNexus AI' };

export default async function ProblemPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const [detail, shell] = await Promise.all([getProblemDetail(user.id, (await params).id), getShell(user)]);
  if (!detail) notFound();
  // Same shape the client gets from GET /api/problems/[id] (dates as ISO strings).
  const initial = JSON.parse(JSON.stringify(detail)) as Detail;
  return <ProblemWorkspace initial={initial} shell={shell} />;
}
