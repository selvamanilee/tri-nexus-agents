import { currentUser, unauthorized } from '../../../lib/auth';
import { parseAttachments } from '../../../lib/context';
import { linkKnowledge } from '../../../lib/knowledge';
import { createProblem } from '../../../lib/problems';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return unauthorized();
  try {
    const body = await request.json().catch(() => ({}));
    const suiteId = typeof body?.suiteId === 'string' ? body.suiteId : '';
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 200) : '';
    const brief = typeof body?.brief === 'string' ? body.brief.trim() : '';
    if (!title) return Response.json({ error: 'Give the problem statement a title.' }, { status: 400 });
    if (!brief) return Response.json({ error: 'Describe the problem statement.' }, { status: 400 });
    if (brief.length > 20_000) return Response.json({ error: 'The description is too long.' }, { status: 400 });

    const problem = await createProblem(user.id, {
      suiteId,
      title,
      brief,
      attachments: parseAttachments(body?.attachments),
    });
    if (!problem) return Response.json({ error: 'Choose an agent suite.' }, { status: 400 });
    // Linked library documents are searched (RAG) on every agent run, not copied in.
    await linkKnowledge(user.id, problem.id, body?.knowledgeIds);
    return Response.json(problem, { status: 201 });
  } catch (error) {
    console.error('Create problem error:', error);
    return Response.json({ error: 'Could not save the problem statement.' }, { status: 500 });
  }
}
