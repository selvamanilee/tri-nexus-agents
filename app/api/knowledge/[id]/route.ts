import { currentUser, unauthorized } from '../../../../lib/auth';
import { deleteLibraryDoc } from '../../../../lib/knowledge';

export const runtime = 'nodejs';

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const deleted = await deleteLibraryDoc(user.id, (await params).id);
  if (!deleted) return Response.json({ error: 'Document not found.' }, { status: 404 });
  return Response.json({ ok: true });
}
