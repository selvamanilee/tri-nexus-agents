import { currentUser, unauthorized } from '../../../lib/auth';
import { saveLibraryDocs } from '../../../lib/knowledge';

export const runtime = 'nodejs';

export const maxDuration = 300;

/**
 * Adds extracted documents ({ documents: [{ name, text }] }) to the user's knowledge library,
 * chunking and embedding them for retrieval.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return unauthorized();
  try {
    const body = await request.json().catch(() => ({}));
    const saved = await saveLibraryDocs(user.id, body?.documents);
    if (!saved.length) return Response.json({ error: 'No documents to save.' }, { status: 400 });
    return Response.json({ documents: saved }, { status: 201 });
  } catch (error) {
    console.error('Save knowledge error:', error);
    return Response.json(
      { error: 'Could not index the documents. Check the Gemini API key and try again.' },
      { status: 500 }
    );
  }
}
