// Database setup from the command line, without starting the app:
//   npm run db:setup     create the database if missing, enable pgvector, migrate and seed
//   npm run db:migrate   create if missing and apply pending migrations only
//   npm run db:seed      insert missing agent suites and agents only
//   npm run db:status    show the engine, migrations, pgvector and row counts
// The app runs the same setup automatically on its first request.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { openDbForScript, type OpenedDb, type OpenOptions } from '../db';

try {
  process.loadEnvFile('.env.local');
} catch {
  // no .env.local: use the environment as is
}

const COMMANDS: Record<string, OpenOptions> = {
  setup: { migrate: true, seed: true },
  migrate: { migrate: true, seed: false },
  seed: { migrate: false, seed: true },
  status: { migrate: false, seed: false },
};

async function rows<T>({ db }: OpenedDb, query: ReturnType<typeof sql>) {
  return ((await db.execute(query)) as unknown as { rows: T[] }).rows;
}

async function report(opened: OpenedDb) {
  const journal = JSON.parse(readFileSync(path.join('db', 'migrations', 'meta', '_journal.json'), 'utf8')) as {
    entries: { tag: string }[];
  };
  const hasTable = async (schema: string, table: string) =>
    (await rows<{ ok: boolean }>(opened, sql`select to_regclass(${`${schema}.${table}`}) is not null as ok`))[0].ok;

  const applied = (await hasTable('drizzle', '__drizzle_migrations'))
    ? Number((await rows<{ n: number }>(opened, sql`select count(*)::int as n from drizzle.__drizzle_migrations`))[0].n)
    : 0;
  const [vector] = await rows<{ extversion: string }>(
    opened,
    sql`select extversion from pg_extension where extname = 'vector'`
  );
  const [{ db: name, version }] = await rows<{ db: string; version: string }>(
    opened,
    sql`select current_database() as db, version() as version`
  );

  console.log(`Engine      ${/PGlite/.test(version) ? 'PGlite (embedded)' : version.split(' on ')[0]}`);
  console.log(`Location    ${opened.location}`);
  console.log(`Database    ${name}`);
  console.log(`pgvector    ${vector ? vector.extversion : 'not enabled (run npm run db:migrate)'}`);
  console.log(`Migrations  ${applied} of ${journal.entries.length} applied`);
  for (const [i, entry] of journal.entries.entries()) console.log(`  ${i < applied ? '✓' : '·'} ${entry.tag}`);

  const tables = ['users', 'agent_suites', 'agents', 'problem_statements', 'agent_runs', 'knowledge_docs', 'knowledge_chunks'];
  console.log('Rows');
  for (const table of tables) {
    const count = (await hasTable('public', table))
      ? (await rows<{ n: number }>(opened, sql`select count(*)::int as n from ${sql.identifier(table)}`))[0].n
      : '-';
    console.log(`  ${table.padEnd(20)} ${count}`);
  }
}

async function main() {
  const command = process.argv[2] ?? 'setup';
  const options = COMMANDS[command];
  if (!options) {
    console.error(`Unknown command "${command}". Use one of: ${Object.keys(COMMANDS).join(', ')}.`);
    process.exit(1);
  }
  const opened = await openDbForScript(options);
  try {
    if (command !== 'status') console.log(`Done: ${command}.\n`);
    await report(opened);
  } finally {
    await opened.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
