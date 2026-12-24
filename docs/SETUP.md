# Setup guide

How to get TriNexus AI running on your machine, and what to change for PostgreSQL and production. For what the app does, see the [README](../README.md).

## 1. Prerequisites

| Need | Notes |
|---|---|
| Node.js 22.12 or later | An even-numbered LTS release (22 or 24) is recommended. Check with `node -v`. |
| npm | Comes with Node.js. |
| Git | To clone the repository. |
| Google Gemini API key | Create one at https://aistudio.google.com/apikey. |
| PostgreSQL with pgvector | **Optional.** Without it, the app uses an embedded database that needs no install. |

## 2. Get the code and install

```bash
git clone <repository-url>
cd tri-nexus-agent
npm ci
```

`npm ci` installs the exact versions in `package-lock.json`. Prefer it to `npm install`, because some dependencies are declared as `latest`.

## 3. Configure the environment

Create `.env.local` in the project root from the template:

```bash
# macOS, Linux, Git Bash
cp .env.example .env.local
```

```powershell
# Windows PowerShell
Copy-Item .env.example .env.local
```

Open `.env.local` and set `GOOGLE_GENERATIVE_AI_API_KEY` to your key. Then generate the keys that sign user sessions:

```bash
npm run keys:generate
```

This adds `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY` to `.env.local`. `.env.local` is git-ignored; never commit it.

### All variables

| Variable | Required | Purpose |
|---|---|---|
| `GOOGLE_GENERATIVE_AI_API_KEY` | Yes | Agent runs and knowledge library embeddings |
| `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY` | Yes | Sign and verify sessions; written by `npm run keys:generate` |
| `AI_MODEL` | No | Model tried first (default `gemini-3.8-flash`) |
| `EMBEDDING_MODEL` | No | Embedding model (default `gemini-embedding-001`); must support 768 dimensions |
| `DATABASE_URL` | No | PostgreSQL server; leave unset for the embedded database |
| `PGLITE_DIR` | No | Embedded database folder (default `.data/pglite`) |
| `PGLITE_PORT` | No | Serves the embedded database to tools such as pgAdmin on `127.0.0.1` |
| `TARGET_DATABASE_URL` | No | Destination for `npm run db:copy-to-postgres` |

Restart the app after changing any of these.

## 4. Set up the database

**Embedded (default).** Nothing to install or configure. Data is stored in `.data/pglite`.

**PostgreSQL.** Install [pgvector](https://github.com/pgvector/pgvector#installation) on the server, then set this in `.env.local`:

```bash
DATABASE_URL=postgres://user:password@localhost:5432/trinexus
```

If the database doesn't exist, the app creates it, which needs the `CREATEDB` privilege. Percent-encode special characters in the password (for example, `@` becomes `%40`).

For either option, create the tables and load the agents:

```bash
npm run db:setup
```

The output should end with `Migrations  4 of 4 applied`, 2 `agent_suites` and 21 `agents` (the migration count grows as the schema changes). The app also does this on its first request, so this step mainly confirms that the database works. Run `npm run db:status` to check it again later.

## 5. Start the app

```bash
npm run dev
```

Open http://localhost:3000 and sign up. **The first account created becomes the admin**, who can edit agents and prompts, so create your own first. Passwords need at least 8 characters.

## 6. Check that it works

1. Create a project from **New project** with a title and short description.
2. Run the first agent. A report should stream in; this confirms the Gemini key works.
3. Upload a small document on the **Knowledge** page. This confirms embeddings and pgvector work.

## Production

```bash
npm ci
npm run build
npm start
```

- Set the required variables on the host. Use a separate JWT key pair for each environment.
- Set `DATABASE_URL` on serverless hosts such as Vercel, because the embedded database folder doesn't persist there.
- Serve the app over HTTPS. The session cookie is marked `Secure` in production, so sign-in fails over plain HTTP on anything but `localhost`.
- Agent runs and knowledge uploads can take up to 300 seconds; check that your host allows it.
- Create the admin account before sharing the URL.

To use another port, run `npm start -- -p 4000` (or `npm run dev -- -p 4000`).

## Moving from the embedded database to PostgreSQL

1. Set `TARGET_DATABASE_URL` in `.env.local` to a new, empty PostgreSQL database.
2. Stop the app, then run `npm run db:copy-to-postgres`. It copies every row and checks the counts.
3. Set `DATABASE_URL` to the same URL and start the app.

The embedded data is left in place.

## Troubleshooting

| Problem | Fix |
|---|---|
| `JWT_PRIVATE_KEY is not set` or `JWT_PUBLIC_KEY is not set` | Run `npm run keys:generate` and restart the app. |
| `JWT keys already exist`, but the values are blank | Run `npm run keys:generate -- --force`. With working keys, this signs everyone out. |
| An agent run fails with an API key error | Check `GOOGLE_GENERATIVE_AI_API_KEY` in `.env.local`, then restart. |
| `The AI service is busy right now` | Every model was overloaded or rate-limited. Wait a minute, or check your Gemini quota. |
| `The database in … is in use by process …` | The embedded database allows one process at a time. Stop the app before running `db:` scripts, or set `PGLITE_PORT` and restart it. |
| `does not have the pgvector extension installed` | Install pgvector on the PostgreSQL server, or remove `DATABASE_URL`. |
| `does not exist and could not be created` | Create the database yourself, or grant the user `CREATEDB`. |
| `pgvector for PGlite is missing` | Run `npm ci` again. |
| Port 3000 is in use | Start on another port with `npm run dev -- -p 4000`. |
| You need another admin | Run `UPDATE users SET role = 'admin' WHERE email = '…';` against the database. |
