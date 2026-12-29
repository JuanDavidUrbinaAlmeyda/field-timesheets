import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { openEmbedded, openPostgres } from '../src/db.ts';

/** A clean database for each test file: embedded, or a new one on the server in TEST_DATABASE_URL that goes away at the end. */
export async function openTestDatabase() {
  const server = process.env.TEST_DATABASE_URL;
  if (!server) return openEmbedded();
  const name = `field_timesheets_test_${randomUUID().slice(0, 8)}`;
  const admin = async (statement: string) => {
    const client = new pg.Client({ connectionString: server });
    await client.connect();
    await client.query(statement).finally(() => client.end());
  };
  await admin(`CREATE DATABASE ${name}`);
  const url = new URL(server);
  url.pathname = `/${name}`;
  const { db, migrate, close } = openPostgres(url.href);
  await migrate();
  return { db, close: async () => { await close(); await admin(`DROP DATABASE ${name}`); } };
}
