# TriNexus AI

An agentic web app built with **Next.js (App Router)**, the **Vercel AI SDK**, **Google Gemini** and **PostgreSQL** (Drizzle ORM, code-first). Users sign in, create problem statements, and run two agent suites on them:

- **Development & Delivery Agent**: 14 agents that turn a business idea into architecture and delivery documents.
- **Cyber Security Agent**: 7 agents that validate your own application, API or codebase for defects and vulnerabilities.

Every agent run is stored as a new **version** with a status of **unapproved**, **approved** or **rejected**. The prompts the agents use are stored in database tables.

For the architecture and design rationale, see [ANALYSIS.md](ANALYSIS.md). Workflow and application-flow diagrams are in [docs/](docs/).

---

## How it works

1. **Sign up / sign in** (`/signup`, `/login`). Passwords are hashed with bcrypt. Sessions are **RS256-signed JWTs** in an HttpOnly cookie, valid for 8 hours.
2. **Projects** (`/dashboard`) shows one card per problem statement, with how many agents are approved, counts of versions to review, approved and rejected, and the next agent to run. Search and filter by suite or "To review". The bell in the top bar shows how many versions await your review.
3. **New project** (`/problems/new`): pick a suite, give a title and description, and optionally attach PDF, DOCX, XLSX, TXT, MD, CSV or JSON files.
4. **Project workspace** (`/problems/[id]`): a three-column page. On the left are the project, overall progress, every deliverable with its status, and the AI agents. The centre shows the selected deliverable's report and its "Prompt & Version History" table, including the exact system and user prompts. On the right are the version picker and **Review & Approval**. The comment box is saved as the review note when you approve or reject, and is sent as feedback when you request changes. For each version you can:
   - **Approve** it. Only the latest approved version of each earlier agent is passed to later agents as context.
   - **Reject** it, with an optional review note.
   - **Request changes**, which sends your comment to the agent and creates a new version from that draft.
   - **Regenerate**, which creates a new version from scratch.
5. **Download** the approved pack (the latest approved version of each agent) as Word, Excel (one sheet per table) or PowerPoint.
6. **Agents** (`/agents`, second item in the top menu) lists every agent by suite with its current prompt version. Open an agent to:
   - **Edit its prompt.** Saving creates the next prompt version and makes it current. New runs use it straight away, and each run records the prompt version it used.
   - **See the version history.** Open any version to see who saved it, the change note, and a line-by-line comparison with the current prompt.
   - **Switch versions.** Make any older (or newer) version current again, or load it into the editor as the starting point for a new version.
   - **Change settings** that are not part of the prompt: position in the run order, group, icon, colour, and active/inactive. These changes don't create a version.
   - **Create a new agent** (`/agents/new`) in either suite, at any position.

   Only **admins** can change agents and prompts; other users can view them. The first account created becomes the admin. To make another account an admin, run `UPDATE users SET role = 'admin' WHERE email = '…';` against the database.
7. **Knowledge** (`/knowledge`) lists every document attached to your projects. **Settings** (`/settings`) shows your account, role, session and the configured AI model.

> The Cyber Security findings are an AI-assisted review of the material you provide. They don't replace a live penetration test.

## Database (code-first)

The schema is TypeScript in [db/schema.ts](db/schema.ts):

| Table | Holds |
|---|---|
| `users` | Email (unique, lower-case), name, bcrypt password hash, role (`admin` or `user`) |
| `agent_suites` | Each suite's name, brief label and **system prompt template** |
| `agents` | Every agent and its **current prompt** (`instructions`), role, order, icon and `prompt_version`. The app reads all agents from this table. |
| `agent_prompt_versions` | Every saved version of each agent's prompt, with author and change note. Switching versions copies one of these back into `agents`. |
| `problem_statements` | A user's problem statements, brief and attached document text |
| `agent_runs` | Every version: status, report, revision feedback, review note, reviewer, model used, and a snapshot of the system and user prompts |
| `knowledge_docs` | A user's knowledge library documents (the RAG corpus) and their extracted text |
| `knowledge_chunks` | Passages of each knowledge document with a 768-dimension embedding (`vector`, HNSW cosine index) |
| `problem_knowledge` | Which knowledge documents each project retrieves from |

**Knowledge (RAG)**

Documents uploaded on the **Knowledge** page are split into overlapping passages of about 1,200 characters and embedded with `gemini-embedding-001` (override with `EMBEDDING_MODEL`; it must support 768 output dimensions). Link documents to a project when you create it. On each agent run, the agent's title and summary, the project brief and any revision feedback are embedded as a query, and the 10 most similar passages from the project's linked documents are added to the prompt with their source names. Documents attached directly to a project are still passed in full, as before.

To change the schema, edit `db/schema.ts` and run `npm run db:generate`. This writes a SQL migration to `db/migrations/`. Pending migrations are applied automatically when the app starts.

On first start, the app seeds the two suites and all 21 agents from [db/seed/](db/seed/), and records each prompt as version 1. Seeding only inserts rows that are missing, so prompts edited in the app are kept. Edit prompts through **Agents & prompts** rather than directly in the database, so the version history stays complete.

**Where the data lives**

- With `DATABASE_URL` set, the app uses that PostgreSQL server. If the database in the URL does not exist, the app creates it (the user needs the `CREATEDB` privilege). The server needs the [pgvector](https://github.com/pgvector/pgvector) extension installed; the app checks this and the migrations enable it with `CREATE EXTENSION IF NOT EXISTS vector`. No Docker is needed: any local or managed PostgreSQL with pgvector works.
- Without it, the app uses an embedded PostgreSQL (PGlite) with pgvector, stored in `.data/pglite`, so no install is needed for local development. Its database is named `postgres`. This folder is git-ignored. `@electric-sql/pglite-pgvector` is pinned to the exact PGlite version it is built for; upgrade the two together.
- PGlite allows one process at a time. The app writes `tri-nexus.lock` in the folder and refuses to open it while another running process holds it, so stop the dev server before running the `db:` scripts against PGlite.

**Viewing the embedded database (pgAdmin, psql, DBeaver)**

PGlite runs inside the app, so database tools cannot open it directly. Set `PGLITE_PORT=5433` in `.env.local` and the running app also serves the database over the PostgreSQL protocol on `127.0.0.1:5433` (this machine only, using `@electric-sql/pglite-socket`). In pgAdmin, register a server with host `127.0.0.1`, port `5433`, maintenance database `postgres`, username `postgres` and any password. Or use psql: `psql -h 127.0.0.1 -p 5433 -U postgres postgres`.

All connections share the app's single database session, so use this to browse and query: commit or roll back any transaction you start, and do not change session settings such as `search_path`.

**Setting up the database**

The app creates the database, enables pgvector, applies migrations and seeds the agents on its first request. To do this without starting the app, or to check the state:

| Command | What it does |
|---|---|
| `npm run db:setup` | Create the database if missing, enable pgvector, apply migrations, seed |
| `npm run db:migrate` | Create if missing and apply pending migrations only |
| `npm run db:seed` | Insert missing agent suites and agents only (never overwrites edited prompts) |
| `npm run db:status` | Show the engine, database name, pgvector version, applied migrations and row counts |
| `npm run db:copy-to-postgres` | Copy all data, ids included, from the embedded database into `TARGET_DATABASE_URL` (created if missing, migrated, must be empty, then seeded). Works while the app runs if `PGLITE_PORT` is set. The app switches only when `DATABASE_URL` is set to that URL. |
The scripts read `DATABASE_URL` and `PGLITE_DIR` from `.env.local`.

## API routes

| Route | Purpose |
|---|---|
| `POST /api/auth/signup`, `/login`, `/logout` | Accounts and session cookie |
| `POST /api/problems` | Create a problem statement |
| `GET`/`DELETE /api/problems/[id]` | Problem detail (agents and all versions), or delete it |
| `POST /api/problems/[id]/runs` | Run an agent; streams the report and stores it as a new version |
| `PATCH /api/runs/[id]` | Approve or reject a version |
| `POST /api/knowledge` | Add documents to the knowledge library; chunks and embeds them |
| `DELETE /api/knowledge/[id]` | Delete a knowledge document and its passages |
| `POST /api/knowledge/search` | Semantic search: the passages most similar to a query |
| `POST /api/agents` | Create an agent (admin) |
| `PATCH /api/agents/[id]` | Change agent settings: position, group, icon, tone, active (admin) |
| `POST /api/agents/[id]/versions` | Save an edited prompt as a new version (admin) |
| `POST /api/agents/[id]/versions/[version]` | Switch the agent to an existing prompt version (admin) |
| `POST /api/extract` | Extract text from uploaded documents |
| `POST /api/export` | Build Word/Excel/PowerPoint downloads |

[proxy.ts](proxy.ts) checks the session token on every request. Pages redirect to `/login`, and API routes return 401. Every query is also scoped to the signed-in user, so users can only see their own data.

## Project structure

```
app/
  login/, signup/        Auth pages
  dashboard/             Problem statement cards
  problems/new/          Create a problem statement
  problems/[id]/         Details: agents, versions, prompts, review
  agents/                Agents & prompts: list, new agent, prompt editor and version history
  api/                   Route handlers (see above)
  components/            AppBar, AuthForm, Attachments, DownloadMenu, Markdown, icons
db/
  schema.ts              Code-first schema
  migrations/            Generated SQL migrations
  seed/                  Initial suites, prompt templates and agent prompts
  index.ts               Connection, auto-migrate and seed
lib/
  auth.ts, jwt.ts        RS256 sessions
  problems.ts            Data access and prompt building
  agents.ts, admin.ts    Agent management, prompt versions, admin checks
  prompt-template.ts     Fills a suite's system prompt template
  line-diff.ts           Line-by-line comparison of prompt versions
  llm.ts                 Gemini calls with model fallback
  exporters.ts, context.ts, markdown-blocks.ts
proxy.ts                 Route protection
scripts/generate-jwt-keys.mjs
```

## Run locally

Requires Node.js 22.12 or later. For the full walkthrough, including Windows commands, PostgreSQL, production and troubleshooting, see the **[setup guide](docs/SETUP.md)**.

```bash
npm ci
cp .env.example .env.local   # then set GOOGLE_GENERATIVE_AI_API_KEY in it
npm run keys:generate        # adds an RS256 key pair to .env.local (once)
npm run dev
```

Create a Gemini API key at https://aistudio.google.com/apikey. The other settings in [.env.example](.env.example) are optional.

Then open http://localhost:3000 and create an account.

For a production build, run `npm run build` and then `npm start`.

## Deploy

Set these environment variables on the host:

- `GOOGLE_GENERATIVE_AI_API_KEY` (and optionally `AI_MODEL`)
- `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY`, copied from `.env.local` after running `npm run keys:generate`, or generated separately for each environment
- `DATABASE_URL`, pointing at a managed PostgreSQL database. This is required on serverless hosts such as Vercel, where the embedded PGlite folder would not persist.

Serve the app over HTTPS. The session cookie is marked `Secure` in production.

## Limitations

- No password reset or email verification yet.
- No rate limiting on the login endpoint.
- There is no retrieval (RAG) over large document sets. Attached documents are passed in as plain text.
- No screen for managing users or roles; promote admins with SQL.
- The suites' shared system prompt templates are not editable in the app yet (only each agent's prompt is).
