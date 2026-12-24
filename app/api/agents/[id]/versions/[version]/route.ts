import { requireAdmin } from '../../../../../../lib/admin';
import { switchVersion } from '../../../../../../lib/agents';

export const runtime = 'nodejs';

/** Switches the agent to an existing prompt version (for example, back to an older one). */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string; version: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id, version } = await params;
  const number = Number(version);
  if (!Number.isInteger(number) || number < 1) return Response.json({ error: 'Version not found.' }, { status: 404 });
  const result = await switchVersion(id, number);
  if ('error' in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result);
}
