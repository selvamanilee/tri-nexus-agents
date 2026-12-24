import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Extension } from '@electric-sql/pglite';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';
import { seed } from './seed';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = path.join(process.cwd(), 'db', 'migrations');

// One connection per server process, kept across hot reloads in development.
const cache = globalThis as unknown as { tnDb?: Promise<Db> };

/**
 * Opens the database and makes it ready: creates it if missing, enables pgvector, applies
 * pending migrations and seeds the agent tables. Uses PostgreSQL from DATABASE_URL when set,
 * otherwise an embedded PGlite database with pgvector stored in PGLITE_DIR (default .data/pglite).
 */
export function getDb(): Promise<Db> {
  cache.tnDb ??= openDb({ serve: true }).then(
    ({ db }) => db,
    (error) => {
      cache.tnDb = undefined;
      throw error;
    }
  );
  return cache.tnDb;
}

export type OpenOptions = {
  /** Apply pending migrations (this also enables pgvector). Default true. */
  migrate?: boolean;
  /** Insert the agent suites and agents that are missing. Default true. */
  seed?: boolean;
  /** PGlite only: also serve the database on PGLITE_PORT for tools such as pgAdmin. Default false. */
  serve?: boolean;
  /** Open this PostgreSQL URL instead of the configured database (used by scripts). */
  postgresUrl?: string;
};

export type OpenedDb = { db: Db; engine: 'postgres' | 'pglite'; location: string; close: () => Promise<void> };

/** Opens a new connection and runs the requested setup steps. Used by getDb() and scripts/db.ts. */
export async function openDb({
  migrate = true,
  seed: runSeed = true,
  serve = false,
  postgresUrl = process.env.DATABASE_URL,
}: OpenOptions = {}): Promise<OpenedDb> {
  const opened = postgresUrl ? await openPostgres(postgresUrl, migrate) : await openPglite(migrate, serve);
  try {
    if (runSeed) await seed(opened.db);
    return opened;
  } catch (error) {
    // Release the connection (or PGlite's data folder) so a later attempt starts clean.
    await opened.close().catch(() => undefined);
    throw error;
  }
}

/**
 * For command-line scripts: like openDb(), but when the running app holds the embedded database,
 * goes through the app's PGLITE_PORT instead of failing, so the app need not be stopped.
 */
export async function openDbForScript(options: OpenOptions = {}): Promise<OpenedDb> {
  try {
    return await openDb(options);
  } catch (error) {
    const port = process.env.PGLITE_PORT;
    if (options.postgresUrl ?? process.env.DATABASE_URL) throw error;
    if (!port || !/in use by process/.test((error as Error).message)) throw error;
    console.log(`The app has the embedded database open; going through it on 127.0.0.1:${port}.\n`);
    return openDb({ ...options, postgresUrl: `postgres://postgres:viewer@127.0.0.1:${port}/postgres` });
  }
}

async function openPostgres(url: string, migrate: boolean): Promise<OpenedDb> {
  const { Pool } = await import('pg');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const { migrate: runMigrations } = await import('drizzle-orm/node-postgres/migrator');
  await ensureDatabase(url);
  const pool = new Pool({ connectionString: url });
  const pgDb = drizzle(pool, { schema });
  const db = pgDb as unknown as Db;
  const close = () => pool.end();
  try {
    if (migrate) {
      await ensurePgvectorAvailable(pool);
      await runMigrations(pgDb, { migrationsFolder: MIGRATIONS });
    }
  } catch (error) {
    await close().catch(() => undefined);
    throw error;
  }
  return { db, engine: 'postgres', location: describeUrl(url), close };
}

async function openPglite(migrate: boolean, serve: boolean): Promise<OpenedDb> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate: runMigrations } = await import('drizzle-orm/pglite/migrator');
  // PGlite creates the database files in this folder on first open.
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), '.data', 'pglite');
  mkdirSync(dir, { recursive: true });
  const releaseLock = claimFolder(dir);
  const client = new PGlite(dir, { extensions: { vector: pgvector() } });
  const liteDb = drizzle(client, { schema });
  const db = liteDb as unknown as Db;
  let stopServer = async () => {};
  const close = async () => {
    await stopServer();
    await client.close();
    releaseLock();
  };
  try {
    if (migrate) await runMigrations(liteDb, { migrationsFolder: MIGRATIONS });
    if (serve && process.env.PGLITE_PORT) stopServer = await serveForTools(client, Number(process.env.PGLITE_PORT));
  } catch (error) {
    await close().catch(() => undefined);
    throw error;
  }
  return { db, engine: 'pglite', location: dir, close };
}

/**
 * Serves the embedded database over the PostgreSQL protocol on 127.0.0.1, so pgAdmin, psql
 * or DBeaver can connect while the app runs. There is no password check, so it only listens
 * on this machine. Every connection shares the app's single PGlite session: use it to browse
 * and query, and avoid leaving transactions open or changing session settings.
 */
async function serveForTools(client: import('@electric-sql/pglite').PGlite, port: number) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`PGLITE_PORT must be a port number, not "${port}".`);
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');
  const server = new PGLiteSocketServer({ db: client, host: '127.0.0.1', port, maxConnections: 10 });
  try {
    await server.start();
  } catch (error) {
    // The app works without the viewer port, so a busy port is logged, not fatal.
    console.warn(`Could not serve the database on 127.0.0.1:${port}: ${(error as Error).message}`);
    return async () => {};
  }
  console.log(`Database tools can connect to postgres://postgres@127.0.0.1:${port}/postgres (any password).`);
  return () => server.stop();
}

const errorCode = (error: unknown) => (error as { code?: string }).code;

/**
 * Creates the database named in DATABASE_URL if it does not exist yet. Only when connecting
 * reports it missing does this connect to the server's "postgres" database to create it;
 * the user in the URL needs the CREATEDB privilege for that.
 */
async function ensureDatabase(url: string) {
  const { Client } = await import('pg');
  const probe = new Client({ connectionString: url });
  try {
    await probe.connect();
    return;
  } catch (error) {
    if (errorCode(error) !== '3D000') throw error; // 3D000: database does not exist
  } finally {
    await probe.end().catch(() => undefined);
  }

  const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  try {
    await client.connect();
    await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
    console.log(`Created database "${name}".`);
  } catch (error) {
    if (errorCode(error) === '42P04') return; // created by another process meanwhile
    throw new Error(
      `Database "${name}" does not exist and could not be created. Create it, or grant CREATEDB to the user in DATABASE_URL. (${(error as Error).message})`
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}

/** pgvector must be installed on the PostgreSQL server; the migrations then enable it with CREATE EXTENSION. */
async function ensurePgvectorAvailable(pool: import('pg').Pool) {
  const { rowCount } = await pool.query("select 1 from pg_available_extensions where name = 'vector'");
  if (!rowCount) {
    throw new Error(
      'The PostgreSQL server in DATABASE_URL does not have the pgvector extension installed, which the knowledge library needs. ' +
        'Install it on that server (https://github.com/pgvector/pgvector#installation; managed services such as Azure, AWS RDS, ' +
        'Supabase and Neon include it), or remove DATABASE_URL to use the embedded database, which includes pgvector.'
    );
  }
}

/** The URL without its password, for logs. */
function describeUrl(url: string) {
  const u = new URL(url);
  if (u.password) u.password = '***';
  return u.toString();
}

/**
 * PGlite is a single-process database: two processes opening one folder can corrupt it.
 * A lock file records the owning process; another live process holding it is refused.
 * Hot reloads stay in the same process, so they reopen freely.
 */
function claimFolder(dir: string) {
  const lock = path.join(dir, 'tri-nexus.lock');
  const owner = Number(existsSync(lock) ? readFileSync(lock, 'utf8') : 0);
  if (owner && owner !== process.pid && isRunning(owner)) {
    throw new Error(
      `The database in ${dir} is in use by process ${owner} (probably the dev server). Stop it first; PGlite allows one process at a time.`
    );
  }
  writeFileSync(lock, String(process.pid));
  const release = () => {
    try {
      if (readFileSync(lock, 'utf8') === String(process.pid)) rmSync(lock);
    } catch {
      // already gone
    }
  };
  process.once('exit', release);
  return release;
}

function isRunning(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errorCode(error) === 'EPERM'; // exists, owned by another user
  }
}

/**
 * The pgvector extension for PGlite, loaded from @electric-sql/pglite-pgvector by file path.
 * The package finds its bundle via import.meta.url, which breaks when Next.js bundles the module,
 * and PGlite then starts without the extension ("extension vector is not available").
 */
function pgvector(): Extension {
  const bundle = path.join(process.cwd(), 'node_modules', '@electric-sql', 'pglite-pgvector', 'dist', 'vector.tar.gz');
  if (!existsSync(bundle)) {
    throw new Error(`pgvector for PGlite is missing at ${bundle}. Run npm install.`);
  }
  return {
    name: 'vector',
    setup: async (_pg, emscriptenOpts) => ({ emscriptenOpts, bundlePath: pathToFileURL(bundle) }),
  };
}

export { schema };
