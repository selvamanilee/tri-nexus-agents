import { requireAdmin } from '../../../../../lib/admin';
import { readPromptFields, saveVersion } from '../../../../../lib/agents';

export const runtime = 'nodejs';

/** Saves an edited prompt as the next version and makes it current. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  const fields = readPromptFields(body);
  if ('error' in fields) return Response.json({ error: fields.error }, { status: 400 });
  const note = typeof body?.note === 'string' ? body.note : '';
  const result = await saveVersion(auth.user.id, (await params).id, fields, note);
  if ('error' in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result, { status: 201 });
}
