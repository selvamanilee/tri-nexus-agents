// Copies all data from the embedded PGlite database into a PostgreSQL database, keeping every id:
//   npm run db:copy-to-postgres
// The target is TARGET_DATABASE_URL (or DATABASE_URL). It is created if missing, migrated
// (which enables pgvector), filled, checked row by row count, then seeded; seeding only adds
// agents that are missing. The target must not contain app data yet.
// The source is opened directly when the app is stopped, or read through the app's
// PGLITE_PORT while the app runs. The app keeps using PGlite until DATABASE_URL points at the target.
import { getTableName, sql, type Table } from 'drizzle-orm';
import { openDb, openDbForScript, schema, type OpenedDb } from '../db';
import { seed } from '../db/seed';

try {
  process.loadEnvFile('.env.local');
} catch {
  // no .env.local: use the environment as is
}

// Parents before children, so foreign keys are satisfied as rows arrive.
const TABLES: Table[] = [
  schema.users,
  schema.agentSuites,
  schema.agents,
  schema.agentPromptVersions,
  schema.problemStatements,
  schema.agentRuns,
  schema.knowledgeDocs,
  schema.knowledgeChunks,
  schema.problemKnowledge,
];
const NAMES = TABLES.map(getTableName);
const BATCH = 200;

async function rows<T>({ db }: OpenedDb, query: ReturnType<typeof sql>) {
  return ((await db.execute(query)) as unknown as { rows: T[] }).rows;
}

async function count(opened: OpenedDb, table: string) {
  return Number((await rows<{ n: number }>(opened, sql`select count(*)::int as n from ${sql.identifier(table)}`))[0].n);
}

/** The embedded database: opened directly, or through the running app's PGLITE_PORT. */
const openSource = () => openDbForScript({ postgresUrl: '', migrate: false, seed: false });

async function main() {
  const targetUrl = process.env.TARGET_DATABASE_URL || process.env.DATABASE_URL;
  if (!targetUrl) throw new Error('Set TARGET_DATABASE_URL in .env.local to the PostgreSQL database to copy into.');

  const target = await openDb({ postgresUrl: targetUrl, migrate: true, seed: false });
  let source: OpenedDb | undefined;
  try {
    for (const table of NAMES) {
      if (await count(target, table)) {
        throw new Error(`The target already has rows in "${table}". Copy only into a new, empty database.`);
      }
    }
    source = await openSource();
    console.log(`From ${source.location}\nTo   ${target.location}\n`);

    await target.db.transaction(async (tx) => {
      for (const table of NAMES) {
        const id = sql.identifier(table);
        // Each row as JSON: jsonb, enums, timestamps and vectors survive the trip and are
        // converted back to the column types by json_populate_recordset.
        const all = await rows<{ row: unknown }>(source!, sql`select row_to_json(t) as row from ${id} t`);
        for (let i = 0; i < all.length; i += BATCH) {
          const batch = JSON.stringify(all.slice(i, i + BATCH).map((r) => r.row));
          await tx.execute(sql`insert into ${id} select * from json_populate_recordset(null::${id}, ${batch}::json)`);
        }
        console.log(`  ${table.padEnd(24)} ${all.length} rows`);
      }
    });

    for (const table of NAMES) {
      const [from, to] = [await count(source, table), await count(target, table)];
      if (from !== to) {
        throw new Error(`Row count mismatch in "${table}": ${from} in the embedded database, ${to} in PostgreSQL. Run the copy again into an empty database.`);
      }
    }
    await seed(target.db);
    console.log('\nDone: every row was copied, the counts match, and the target is seeded.');
    console.log('The app still uses the embedded database. To switch, set DATABASE_URL to the same URL and restart the app.');
  } finally {
    await source?.close();
    await target.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
