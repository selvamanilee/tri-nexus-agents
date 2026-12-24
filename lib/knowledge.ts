// The knowledge library: documents are chunked, embedded and stored in pgvector, and agent
// runs retrieve the passages most relevant to them (RAG). Every query is scoped to the
// signed-in user, so one user can never read or change another user's documents.
import { and, asc, cosineDistance, desc, eq, inArray, notExists, sql } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { chunkText, embedDocuments, embedQuery } from './embeddings';

const { agentSuites, knowledgeChunks, knowledgeDocs, problemKnowledge, problemStatements } = schema;

const MAX_DOC_CHARS = 500_000;

const isId = (value: string) => /^[0-9a-f-]{36}$/i.test(value);
const ids = (value: unknown) =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && isId(id)) : [];

export const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
const excerpt = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 220);

// The outer id is qualified by hand: Drizzle renders columns unqualified in single-table selects,
// which inside these subqueries would resolve to the subquery's own table.
const chunkCount = sql<number>`(select count(*)::int from ${knowledgeChunks} where ${knowledgeChunks.docId} = ${knowledgeDocs}."id")`;
const projectCount = sql<number>`(select count(*)::int from ${problemKnowledge} where ${problemKnowledge.docId} = ${knowledgeDocs}."id")`;

/** The user's library documents, most recently updated first. */
export async function listLibrary(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      id: knowledgeDocs.id,
      name: knowledgeDocs.name,
      text: knowledgeDocs.text,
      updatedAt: knowledgeDocs.updatedAt,
      chunks: chunkCount,
      projects: projectCount,
    })
    .from(knowledgeDocs)
    .where(eq(knowledgeDocs.userId, userId))
    .orderBy(desc(knowledgeDocs.updatedAt));
  return rows.map(({ text, ...d }) => ({ ...d, words: countWords(text), excerpt: excerpt(text) }));
}

/** Every document uploaded directly to the user's projects, newest project first. */
export async function listProjectDocs(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      id: problemStatements.id,
      title: problemStatements.title,
      suiteName: agentSuites.name,
      attachments: problemStatements.attachments,
      updatedAt: problemStatements.updatedAt,
    })
    .from(problemStatements)
    .innerJoin(agentSuites, eq(agentSuites.id, problemStatements.suiteId))
    .where(eq(problemStatements.userId, userId))
    .orderBy(desc(problemStatements.updatedAt));
  return rows.flatMap((p) =>
    p.attachments.map((a) => ({
      name: a.name,
      words: countWords(a.text),
      excerpt: excerpt(a.text),
      projectId: p.id,
      projectTitle: p.title,
      suiteName: p.suiteName,
      updatedAt: p.updatedAt,
    }))
  );
}

export async function getLibraryDoc(userId: string, docId: string) {
  if (!isId(docId)) return undefined;
  const db = await getDb();
  const [doc] = await db
    .select({
      id: knowledgeDocs.id,
      name: knowledgeDocs.name,
      text: knowledgeDocs.text,
      updatedAt: knowledgeDocs.updatedAt,
      chunks: chunkCount,
    })
    .from(knowledgeDocs)
    .where(and(eq(knowledgeDocs.id, docId), eq(knowledgeDocs.userId, userId)));
  if (!doc) return undefined;
  const projects = await db
    .select({ id: problemStatements.id, title: problemStatements.title })
    .from(problemKnowledge)
    .innerJoin(problemStatements, eq(problemStatements.id, problemKnowledge.problemId))
    .where(eq(problemKnowledge.docId, doc.id))
    .orderBy(desc(problemStatements.updatedAt));
  return { ...doc, projects };
}

/** Splits a document into passages and embeds them. Embeds the name with each passage for context. */
async function embedChunks(name: string, text: string) {
  const chunks = chunkText(text);
  const embeddings = await embedDocuments(chunks.map((c) => `${name}\n\n${c}`));
  return chunks.map((content, position) => ({ position, content, embedding: embeddings[position] }));
}

/**
 * Adds documents to the library and indexes them for retrieval. A document with the same
 * name as an existing one replaces it. Embedding runs first, so a failure saves nothing.
 */
export async function saveLibraryDocs(userId: string, documents: unknown) {
  const docs = (Array.isArray(documents) ? documents : [])
    .filter((d) => typeof d?.name === 'string' && typeof d?.text === 'string' && d.text.trim())
    .map((d) => ({ name: (d.name as string).slice(0, 200), text: (d.text as string).slice(0, MAX_DOC_CHARS) }));
  if (!docs.length) return [];
  const indexed = await Promise.all(docs.map(async (d) => ({ ...d, chunks: await embedChunks(d.name, d.text) })));

  const db = await getDb();
  return db.transaction(async (tx) => {
    const saved: { id: string; name: string; chunks: number }[] = [];
    for (const d of indexed) {
      const [doc] = await tx
        .insert(knowledgeDocs)
        .values({ userId, name: d.name, text: d.text })
        .onConflictDoUpdate({
          target: [knowledgeDocs.userId, knowledgeDocs.name],
          set: { text: d.text, updatedAt: new Date() },
        })
        .returning({ id: knowledgeDocs.id, name: knowledgeDocs.name });
      await tx.delete(knowledgeChunks).where(eq(knowledgeChunks.docId, doc.id));
      if (d.chunks.length) await tx.insert(knowledgeChunks).values(d.chunks.map((c) => ({ docId: doc.id, ...c })));
      saved.push({ ...doc, chunks: d.chunks.length });
    }
    return saved;
  });
}

/** Indexes documents that have no passages yet, e.g. ones saved before retrieval existed. */
async function indexMissing(userId: string) {
  const db = await getDb();
  const missing = await db
    .select({ id: knowledgeDocs.id, name: knowledgeDocs.name, text: knowledgeDocs.text })
    .from(knowledgeDocs)
    .where(
      and(
        eq(knowledgeDocs.userId, userId),
        notExists(
          db
            .select({ one: sql`1` })
            .from(knowledgeChunks)
            .where(sql`${knowledgeChunks.docId} = ${knowledgeDocs}."id"`)
        )
      )
    );
  for (const doc of missing) {
    const chunks = await embedChunks(doc.name, doc.text);
    if (chunks.length) await db.insert(knowledgeChunks).values(chunks.map((c) => ({ docId: doc.id, ...c })));
  }
}

export type Passage = { docId: string; name: string; position: number; content: string; score: number };

/**
 * The passages most similar to the query, by cosine similarity. Searches all the user's
 * documents, or only `docIds` when given.
 */
export async function searchKnowledge(
  userId: string,
  query: string,
  { docIds, limit = 8 }: { docIds?: string[]; limit?: number } = {}
): Promise<Passage[]> {
  if (!query.trim() || (docIds && !docIds.length)) return [];
  await indexMissing(userId);
  const embedding = await embedQuery(query.slice(0, 8000));
  const distance = cosineDistance(knowledgeChunks.embedding, embedding);
  const db = await getDb();
  const rows = await db
    .select({
      docId: knowledgeChunks.docId,
      name: knowledgeDocs.name,
      position: knowledgeChunks.position,
      content: knowledgeChunks.content,
      distance,
    })
    .from(knowledgeChunks)
    .innerJoin(knowledgeDocs, eq(knowledgeDocs.id, knowledgeChunks.docId))
    .where(and(eq(knowledgeDocs.userId, userId), docIds ? inArray(knowledgeDocs.id, docIds) : undefined))
    .orderBy(distance)
    .limit(limit);
  return rows.map(({ distance, ...r }) => ({ ...r, score: 1 - Number(distance) }));
}

/** Links library documents to a project; ids the user does not own are ignored. */
export async function linkKnowledge(userId: string, problemId: string, docIds: unknown) {
  const wanted = ids(docIds);
  if (!wanted.length) return;
  const db = await getDb();
  const owned = await db
    .select({ id: knowledgeDocs.id })
    .from(knowledgeDocs)
    .where(and(eq(knowledgeDocs.userId, userId), inArray(knowledgeDocs.id, wanted)));
  if (!owned.length) return;
  await db
    .insert(problemKnowledge)
    .values(owned.map((d) => ({ problemId, docId: d.id })))
    .onConflictDoNothing();
}

/** The library documents linked to a project. */
export async function projectKnowledge(problemId: string) {
  const db = await getDb();
  return db
    .select({ id: knowledgeDocs.id, name: knowledgeDocs.name })
    .from(problemKnowledge)
    .innerJoin(knowledgeDocs, eq(knowledgeDocs.id, problemKnowledge.docId))
    .where(eq(problemKnowledge.problemId, problemId))
    .orderBy(asc(knowledgeDocs.name));
}

export async function deleteLibraryDoc(userId: string, docId: string) {
  if (!isId(docId)) return false;
  const db = await getDb();
  const deleted = await db
    .delete(knowledgeDocs)
    .where(and(eq(knowledgeDocs.id, docId), eq(knowledgeDocs.userId, userId)))
    .returning({ id: knowledgeDocs.id });
  return deleted.length > 0;
}
