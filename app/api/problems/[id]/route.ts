import { currentUser, unauthorized } from '../../../../lib/auth';
import { deleteProblem, getProblemDetail } from '../../../../lib/problems';

export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const detail = await getProblemDetail(user.id, (await params).id);
  if (!detail) return Response.json({ error: 'Problem statement not found.' }, { status: 404 });
  return Response.json(detail);
}

export async function DELETE(_request: Request, { params }: Context) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const deleted = await deleteProblem(user.id, (await params).id);
  if (!deleted) return Response.json({ error: 'Problem statement not found.' }, { status: 404 });
  return Response.json({ ok: true });
}
