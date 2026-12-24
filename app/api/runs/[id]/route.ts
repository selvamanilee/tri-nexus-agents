import { currentUser, unauthorized } from '../../../../lib/auth';
import { reviewRun } from '../../../../lib/problems';

export const runtime = 'nodejs';

/** Approves or rejects one version: { action: 'approve' | 'reject', note?: string }. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const body = await request.json().catch(() => ({}));
  const action = body?.action;
  if (action !== 'approve' && action !== 'reject') {
    return Response.json({ error: 'Action must be approve or reject.' }, { status: 400 });
  }
  const result = await reviewRun(user.id, (await params).id, action, typeof body?.note === 'string' ? body.note : '');
  if ('error' in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ ok: true });
}
