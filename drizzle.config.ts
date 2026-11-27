
import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_URL_DIRECT;

if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL_DIRECT belum dikonfigurasi. Migrasi dibatalkan.'
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl,
  },
  verbose: true,
  strict: true,
});
