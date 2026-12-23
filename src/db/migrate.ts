import path from 'node:path';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { configureSqlitePragmas, createDatabase, type AppDatabase } from './index.ts';
import { getAppEnv } from '../lib/env.ts';

export async function runMigrations(
  database: AppDatabase,
  migrationsFolder = path.resolve(process.cwd(), 'drizzle')
): Promise<void> {
  await configureSqlitePragmas(database);
  await migrate(database, { migrationsFolder });
}

async function main() {
  const env = getAppEnv();
  const db = createDatabase(env.databaseUrl, env.databaseAuthToken);
  try {
    await runMigrations(db);
    console.log(`Migrations applied to ${env.databasePath}`);
  } finally {
    db.$client.close();
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  Boolean(import.meta.filename) &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isDirectRun) {
  main().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}
