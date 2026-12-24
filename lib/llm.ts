import { google } from '@ai-sdk/google';
import { APICallError, generateText, RetryError, streamText } from 'ai';

// Tried in order when a model is overloaded (503) or rate-limited (429).
const FALLBACK_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite'];

export class ModelsBusyError extends Error {
  constructor(readonly lastError: unknown) {
    super('The AI service is busy right now. Please try again in a minute.');
  }
}

/** The models tried for each call, in order: the primary model, then the fallbacks. */
export function modelList() {
  const primary = process.env.AI_MODEL || 'gemini-3.8-flash';
  return [primary, ...FALLBACK_MODELS.filter((m) => m !== primary)];
}

function isTemporaryError(error: unknown) {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  return APICallError.isInstance(cause) && cause.isRetryable;
}

type Prompt = { system: string; prompt: string };

export async function generateWithFallback({ system, prompt }: Prompt) {
  let lastError: unknown;
  for (const model of modelList()) {
    try {
      const { text } = await generateText({
        model: google(model),
        system,
        prompt,
        maxRetries: 0,
      });
      return text;
    } catch (error) {
      if (!isTemporaryError(error)) throw error;
      console.warn(`Model ${model} is busy, trying the next one.`);
      lastError = error;
    }
  }
  throw new ModelsBusyError(lastError);
}

const STOPPED = 'Stopped before the agent finished.';

async function* textParts(system: string, prompt: string, model: string, abortSignal?: AbortSignal) {
  const result = streamText({
    model: google(model),
    system,
    prompt,
    maxRetries: 0,
    abortSignal,
  });
  for await (const part of result.fullStream) {
    if (part.type === 'text-delta') yield part.text;
    else if (part.type === 'error') throw part.error;
    else if (part.type === 'abort') throw new Error(STOPPED);
  }
}

export type StreamHooks = {
  /** Called once with the full text after the model finishes. */
  onFinish?: (text: string) => Promise<void> | void;
  /** Called once if the stream fails or the client stops it, with the text so far. */
  onError?: (error: unknown, text: string) => Promise<void> | void;
  /** Aborts the model call, e.g. when the client disconnects. */
  abortSignal?: AbortSignal;
};

/**
 * Streams plain text. Falls back to the next model if a model is busy before
 * it has produced any output; errors after the first chunk end the stream.
 * The text is read to the end on the server even if the client stops reading,
 * so the hooks always run; only `hooks.abortSignal` stops the model early.
 */
export async function streamWithFallback({ system, prompt }: Prompt, hooks: StreamHooks = {}) {
  let lastError: unknown;
  for (const model of modelList()) {
    const iterator = textParts(system, prompt, model, hooks.abortSignal);
    let first: IteratorResult<string>;
    try {
      first = await iterator.next();
    } catch (error) {
      if (!isTemporaryError(error)) throw error;
      console.warn(`Model ${model} is busy, trying the next one.`);
      lastError = error;
      continue;
    }

    const encoder = new TextEncoder();
    let text = '';
    let settled = false;
    const finish = async (error?: unknown) => {
      if (settled) return;
      settled = true;
      if (error === undefined) await hooks.onFinish?.(text);
      else await hooks.onError?.(error, text);
    };

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        if (first.done) {
          await finish();
          controller.close();
        } else {
          text += first.value;
          controller.enqueue(encoder.encode(first.value));
        }
      },
      async pull(controller) {
        try {
          const { done, value } = await iterator.next();
          if (done) {
            await finish();
            controller.close();
          } else {
            text += value;
            controller.enqueue(encoder.encode(value));
          }
        } catch (error) {
          console.error('Stream error:', error);
          await finish(error);
          controller.error(error);
        }
      },
      async cancel() {
        await iterator.return(undefined);
        await finish(new Error(STOPPED));
      },
    });
    // One branch goes to the client; the other is drained here so generation completes
    // (and the hooks run) even after the client disconnects.
    const [client, drain] = stream.tee();
    void drain.pipeTo(new WritableStream()).catch(() => undefined);
    return { stream: client, model };
  }
  throw new ModelsBusyError(lastError);
}
