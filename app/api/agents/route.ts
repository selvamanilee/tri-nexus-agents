import { requireAdmin } from '../../../lib/admin';
import { createAgent, readPromptFields, readSettings } from '../../../lib/agents';

export const runtime = 'nodejs';

/** Creates a new agent with prompt version 1. */
export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  const fields = readPromptFields(body);
  if ('error' in fields) return Response.json({ error: fields.error }, { status: 400 });

  const result = await createAgent(auth.user.id, {
    ...fields,
    ...readSettings(body),
    suiteId: typeof body?.suiteId === 'string' ? body.suiteId : '',
    key: typeof body?.key === 'string' ? body.key.trim() : '',
    note: typeof body?.note === 'string' ? body.note.trim().slice(0, 1000) : '',
  });
  if ('error' in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result, { status: 201 });
}
