// Code-first database schema. Change the tables here, then run `npm run db:generate`
// to create a migration; migrations are applied automatically when the app starts.
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
  vector,
} from 'drizzle-orm/pg-core';

export type Attachment = { name: string; text: string };

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

export const userRole = pgEnum('user_role', ['admin', 'user']);
export type UserRole = (typeof userRole.enumValues)[number];

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 320 }).notNull().unique(),
  name: varchar('name', { length: 120 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  /** Admins can create agents and edit prompts. The first account becomes admin. */
  role: userRole('role').notNull().default('user'),
  createdAt: createdAt(),
});

/** An agent suite, e.g. Development & Delivery or Cyber Security. */
export const agentSuites = pgTable('agent_suites', {
  id: varchar('id', { length: 40 }).primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  description: text('description').notNull(),
  briefLabel: varchar('brief_label', { length: 120 }).notNull(),
  briefPlaceholder: text('brief_placeholder').notNull(),
  /** System prompt wrapper. Placeholders: {{agent}} {{role}} {{title}} {{today}} {{instructions}}. */
  systemTemplate: text('system_template').notNull(),
  sortOrder: integer('sort_order').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * One agent and its CURRENT prompt. Every agent the app runs is read from this table.
 * The prompt fields mirror the agent_prompt_versions row whose version = prompt_version.
 */
export const agents = pgTable(
  'agents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    suiteId: varchar('suite_id', { length: 40 })
      .notNull()
      .references(() => agentSuites.id),
    key: varchar('key', { length: 60 }).notNull(),
    sortOrder: integer('sort_order').notNull(),
    groupName: varchar('group_name', { length: 120 }),
    title: varchar('title', { length: 200 }).notNull(),
    agentName: varchar('agent_name', { length: 120 }).notNull(),
    role: varchar('role', { length: 200 }).notNull(),
    summary: text('summary').notNull(),
    shortName: varchar('short_name', { length: 40 }).notNull(),
    instructions: text('instructions').notNull(),
    /** Bump when the prompt changes; every run records the version it used. */
    promptVersion: integer('prompt_version').notNull().default(1),
    icon: varchar('icon', { length: 40 }).notNull().default('FileText'),
    tone: varchar('tone', { length: 20 }).notNull().default('blue'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique('agents_suite_key_unique').on(t.suiteId, t.key)]
);

/**
 * Every saved version of an agent's prompt. Editing a prompt adds a version; switching
 * versions copies a row back into agents, so older prompts can be restored at any time.
 */
export const agentPromptVersions = pgTable(
  'agent_prompt_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    agentId: uuid('agent_id')
      .notNull()
      .references(() => agents.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    agentName: varchar('agent_name', { length: 120 }).notNull(),
    role: varchar('role', { length: 200 }).notNull(),
    summary: text('summary').notNull(),
    instructions: text('instructions').notNull(),
    changeNote: text('change_note'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [unique('agent_prompt_versions_agent_version_unique').on(t.agentId, t.version)]
);

/** A problem statement (project) owned by one user. */
export const problemStatements = pgTable(
  'problem_statements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    suiteId: varchar('suite_id', { length: 40 })
      .notNull()
      .references(() => agentSuites.id),
    title: varchar('title', { length: 200 }).notNull(),
    brief: text('brief').notNull(),
    attachments: jsonb('attachments').$type<Attachment[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('problem_statements_user_idx').on(t.userId)]
);

/**
 * A document in a user's knowledge library (the RAG corpus). Its text is split into
 * knowledge_chunks with embeddings; agent runs retrieve the most relevant chunks.
 */
export const knowledgeDocs = pgTable(
  'knowledge_docs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 200 }).notNull(),
    text: text('text').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique('knowledge_docs_user_name_unique').on(t.userId, t.name)]
);

/** Must match the outputDimensionality requested in lib/embeddings.ts. */
export const EMBEDDING_DIMENSIONS = 768;

/** One passage of a knowledge document and its embedding (pgvector). */
export const knowledgeChunks = pgTable(
  'knowledge_chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    docId: uuid('doc_id')
      .notNull()
      .references(() => knowledgeDocs.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    content: text('content').notNull(),
    embedding: vector('embedding', { dimensions: EMBEDDING_DIMENSIONS }).notNull(),
  },
  (t) => [
    index('knowledge_chunks_doc_idx').on(t.docId),
    index('knowledge_chunks_embedding_idx').using('hnsw', t.embedding.op('vector_cosine_ops')),
  ]
);

/** The knowledge documents an agent run on a project may retrieve from. */
export const problemKnowledge = pgTable(
  'problem_knowledge',
  {
    problemId: uuid('problem_id')
      .notNull()
      .references(() => problemStatements.id, { onDelete: 'cascade' }),
    docId: uuid('doc_id')
      .notNull()
      .references(() => knowledgeDocs.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.problemId, t.docId] })]
);

export const runStatus = pgEnum('run_status', ['running', 'unapproved', 'approved', 'rejected', 'failed']);
export type RunStatus = (typeof runStatus.enumValues)[number];

/** Every agent run is a new version of that agent's output for a problem statement. */
export const agentRuns = pgTable(
  'agent_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    problemId: uuid('problem_id')
      .notNull()
      .references(() => problemStatements.id, { onDelete: 'cascade' }),
    agentId: uuid('agent_id')
      .notNull()
      .references(() => agents.id),
    version: integer('version').notNull(),
    status: runStatus('status').notNull().default('running'),
    content: text('content').notNull().default(''),
    /** Reviewer feedback that produced this version (revisions only). */
    feedback: text('feedback'),
    basedOnRunId: uuid('based_on_run_id'),
    systemPrompt: text('system_prompt').notNull(),
    userPrompt: text('user_prompt').notNull(),
    promptVersion: integer('prompt_version').notNull(),
    model: varchar('model', { length: 80 }),
    error: text('error'),
    reviewNote: text('review_note'),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [
    unique('agent_runs_problem_agent_version_unique').on(t.problemId, t.agentId, t.version),
    index('agent_runs_problem_idx').on(t.problemId),
  ]
);
