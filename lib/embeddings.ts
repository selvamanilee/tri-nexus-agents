// Text embeddings for the knowledge library (RAG). Documents and queries are embedded with
// different task types, which Gemini embedding models use to improve retrieval quality.
import { google } from '@ai-sdk/google';
import { embed, embedMany } from 'ai';
import { EMBEDDING_DIMENSIONS } from '../db/schema';

const model = () => google.embedding(process.env.EMBEDDING_MODEL || 'gemini-embedding-001');

const options = (taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY') => ({
  google: { outputDimensionality: EMBEDDING_DIMENSIONS, taskType },
});

export async function embedDocuments(texts: string[]) {
  if (!texts.length) return [];
  const { embeddings } = await embedMany({
    model: model(),
    values: texts,
    maxParallelCalls: 4,
    providerOptions: options('RETRIEVAL_DOCUMENT'),
  });
  return embeddings;
}

export async function embedQuery(text: string) {
  const { embedding } = await embed({ model: model(), value: text, providerOptions: options('RETRIEVAL_QUERY') });
  return embedding;
}

const CHUNK_CHARS = 1200;
const OVERLAP_CHARS = 200;

/**
 * Splits text into passages of about CHUNK_CHARS, breaking at paragraph, line or sentence
 * ends where possible. Neighbouring passages overlap so a fact cut at a boundary is still whole in one.
 */
export function chunkText(text: string) {
  const clean = text.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + CHUNK_CHARS, clean.length);
    if (end < clean.length) {
      const window = clean.slice(start + CHUNK_CHARS / 2, end);
      // Prefer a paragraph break, then a line break, then a sentence end, so sections stay together.
      const breakAt = [window.lastIndexOf('\n\n'), window.lastIndexOf('\n'), window.lastIndexOf('. ')].find((i) => i >= 0);
      if (breakAt !== undefined) end = start + CHUNK_CHARS / 2 + breakAt + 1;
    }
    const chunk = clean.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= clean.length) break;
    // Start the overlap at a word boundary so no passage begins mid-word.
    let next = end - OVERLAP_CHARS;
    const space = clean.slice(next, end).search(/\s/);
    next = space >= 0 ? next + space + 1 : end;
    start = Math.max(next, start + 1);
  }
  return chunks;
}
