/** Apply additive AI protocol, vendor, and image/asset SQL migrations in order. Dry run by default. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import postgres from 'postgres';

const MIGRATIONS = [
  'docs/migrations/2026-10-29-llm-protocol.sql',
  'docs/migrations/2026-10-29-ai-vendors.sql',
  'docs/migrations/2026-12-16-ai-image-and-assets.sql',
] as const;

async function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const configPath = path.join(process.cwd(), 'db.config.json');
  const raw = JSON.parse(await readFile(configPath, 'utf8')) as { url?: string };
  if (!raw.url) throw new Error('DATABASE_URL or db.config.json url is required');
  return raw.url;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--apply')) {
    throw new Error('Usage: apply-ai-migrations [--apply]');
  }
  const apply = args[0] === '--apply';
  const url = await resolveDatabaseUrl();
  const sql = postgres(url, { max: 1 });
  try {
    await sql`SELECT 1`;
    if (!apply) {
      console.log(JSON.stringify({ apply: false, migrations: MIGRATIONS }));
      return;
    }
    for (const relPath of MIGRATIONS) {
      const content = await readFile(path.join(process.cwd(), relPath), 'utf8');
      await sql.unsafe(content);
      console.log(`Applied ${relPath}`);
    }
  } finally {
    await sql.end();
  }
}

main().then(() => process.exit(0)).catch((err: unknown) => {
  console.error('AI schema migration failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
