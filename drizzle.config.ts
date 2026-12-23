import { defineConfig } from 'drizzle-kit';

const dbPath = process.env.DATABASE_PATH || './storage/titiptrack.db';
const url = dbPath.startsWith('file:') || dbPath === ':memory:' ? dbPath : `file:${dbPath}`;

export default defineConfig({
  out: './drizzle',
  dialect: 'sqlite',
  schema: './src/db/schema/index.ts',
  dbCredentials: {
    url,
  },
});
