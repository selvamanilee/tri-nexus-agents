import { currentUser, unauthorized } from '../../../../../lib/auth';
import { ModelsBusyError, streamWithFallback } from '../../../../../lib/llm';
import { insertRun, prepareRun, updateRun } from '../../../../../lib/problems';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Runs one agent and streams its report. Each run is stored as a new, unapproved version. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return unauthorized();

  const body = await request.json().catch(() => ({}));
  const prepared = await prepareRun(user.id, (await params).id, {
    agentId: typeof body?.agentId === 'string' ? body.agentId : '',
    basedOnRunId: typeof body?.basedOnRunId === 'string' ? body.basedOnRunId : undefined,
    feedback: typeof body?.feedback === 'string' ? body.feedback : undefined,
  });
  if ('error' in prepared) return Response.json({ error: prepared.error }, { status: prepared.status });

  let run;
  try {
    run = await insertRun({
      problemId: prepared.problem.id,
      agentId: prepared.agent.id,
      version: prepared.version,
      status: 'running',
      feedback: prepared.feedback,
      basedOnRunId: prepared.basedOnRunId,
      systemPrompt: prepared.system,
      userPrompt: prepared.user,
      promptVersion: prepared.agent.promptVersion,
      createdBy: user.id,
    });
  } catch (error) {
    console.error('Insert run error:', error);
    return Response.json({ error: 'Another run of this agent just started. Refresh and try again.' }, { status: 409 });
  }

  try {
    const { stream, model } = await streamWithFallback(
      { system: prepared.system, prompt: prepared.user },
      {
        onFinish: (text) =>
          updateRun(run.id, text.trim()
            ? { status: 'unapproved', content: text, completedAt: new Date() }
            : { status: 'failed', error: 'The agent returned an empty report.', completedAt: new Date() }),
        onError: (error, text) =>
          updateRun(run.id, {
            status: 'failed',
            content: text,
            error: error instanceof Error ? error.message.slice(0, 1000) : 'The agent stopped unexpectedly.',
            completedAt: new Date(),
          }),
        // Closing the tab or pressing Stop aborts the model call; the run is saved as failed.
        abortSignal: request.signal,
      }
    );
    await updateRun(run.id, { model });
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Run-Id': run.id,
        'X-Run-Version': String(run.version),
      },
    });
  } catch (error) {
    console.error('Agent run error:', error);
    const message = request.signal.aborted
      ? 'Stopped before the agent finished.'
      : error instanceof ModelsBusyError
        ? error.message
        : 'The agent could not run. Check the Gemini API key/model configuration and try again.';
    await updateRun(run.id, { status: 'failed', error: message, completedAt: new Date() });
    return Response.json({ error: message }, { status: error instanceof ModelsBusyError ? 503 : 500 });
  }
}
