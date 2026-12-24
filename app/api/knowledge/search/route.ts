import { currentUser, unauthorized } from '../../../../lib/auth';
import { searchKnowledge } from '../../../../lib/knowledge';

export const runtime = 'nodejs';

/** Semantic search over the user's knowledge library: { query } → the most similar passages. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const body = await request.json().catch(() => ({}));
  const query = typeof body?.query === 'string' ? body.query.trim().slice(0, 2000) : '';
  if (!query) return Response.json({ error: 'Type what you are looking for.' }, { status: 400 });
  try {
    return Response.json({ passages: await searchKnowledge(user.id, query, { limit: 8 }) });
  } catch (error) {
    console.error('Knowledge search error:', error);
    return Response.json({ error: 'Could not search the knowledge library. Check the Gemini API key.' }, { status: 503 });
  }
}
