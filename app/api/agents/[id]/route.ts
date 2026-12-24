import { requireAdmin } from '../../../../lib/admin';
import { readSettings, updateSettings } from '../../../../lib/agents';

export const runtime = 'nodejs';

/** Updates settings that are not part of the prompt: active, position, group, icon, tone, short name. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const settings = readSettings(await request.json().catch(() => ({})));
  if (!Object.keys(settings).length) return Response.json({ error: 'Nothing to update.' }, { status: 400 });
  const result = await updateSettings((await params).id, settings);
  if ('error' in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result);
}
