import fs from 'node:fs';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { sql } from 'drizzle-orm';
import { getAppEnv, isRemoteLibsqlUrl } from '../lib/env.ts';
import * as schema from './schema/index.ts';

export type AppDatabase = LibSQLDatabase<typeof schema> & { $client: Client };
export type AppTransaction = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

const remoteDatabaseClients = new WeakSet<object>();

export function isRemoteDatabaseInstance(database: AppDatabase): boolean {
  return remoteDatabaseClients.has(database);
}

function ensureParentDir(databasePath: string): void {
  if (
    databasePath === ':memory:' ||
    databasePath.startsWith('file::memory:') ||
    isRemoteLibsqlUrl(databasePath)
  ) {
    return;
  }
  const cleanPath = databasePath.startsWith('file:') ? databasePath.slice(5) : databasePath;
  const dir = path.dirname(cleanPath);
  fs.mkdirSync(dir, { recursive: true });
}

export function createDatabase(databaseUrl: string, authToken?: string): AppDatabase {
  const isRemote = isRemoteLibsqlUrl(databaseUrl);
  if (!isRemote) {
    ensureParentDir(databaseUrl);
  }
  const client = createClient({
    url: databaseUrl,
    authToken: authToken || undefined,
    timeout: 5000,
  });

  const db = drizzle({ client, schema });
  if (isRemote) {
    remoteDatabaseClients.add(db);
  }
  return db;
}

/** Configure SQLite WAL mode and foreign key enforcement on local file/in-memory connections. */
export async function configureSqlitePragmas(database: AppDatabase): Promise<void> {
  if (isRemoteDatabaseInstance(database)) {
    return;
  }
  await database.$client.execute('PRAGMA foreign_keys = ON');
  await database.$client.execute('PRAGMA journal_mode = WAL');
  await database.$client.execute('PRAGMA synchronous = NORMAL');
}

/**
 * Execute an atomic write transaction with foreign keys guaranteed enabled
 * on the transaction connection.
 */
export async function runWriteTransaction<T>(
  database: AppDatabase,
  fn: (tx: AppTransaction) => Promise<T>
): Promise<T> {
  const isRemote = isRemoteDatabaseInstance(database);
  return database.transaction(async (tx) => {
    if (!isRemote) {
      await tx.run(sql`PRAGMA foreign_keys = ON`);
    }
    return fn(tx);
  });
}

const globalForDb = globalThis as unknown as {
  __titiptrackDb?: AppDatabase;
  __titiptrackDbReady?: Promise<void>;
};

export function getDb(): AppDatabase {
  if (!globalForDb.__titiptrackDb) {
    const env = getAppEnv();
    globalForDb.__titiptrackDb = createDatabase(env.databaseUrl, env.databaseAuthToken);
  }
  return globalForDb.__titiptrackDb;
}

export async function getReadyDb(): Promise<AppDatabase> {
  const database = getDb();
  if (!globalForDb.__titiptrackDbReady) {
    globalForDb.__titiptrackDbReady = configureSqlitePragmas(database);
  }
  await globalForDb.__titiptrackDbReady;
  return database;
}
