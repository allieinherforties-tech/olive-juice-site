import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";

/**
 * Minimal SQL migration runner (spec D2). Runs the files in
 * supabase/migrations in lexicographic order inside one transaction each,
 * tracked in schema_migrations. Supabase CLI, when Allie's project exists,
 * understands the same files — this runner exists so local Postgres and CI
 * need no Supabase tooling.
 */

export async function runMigrations(connectionString: string): Promise<void> {
  const pool = new Pool({ connectionString });
  try {
    await pool.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const migrationsDir = path.join(
      path.dirname(new URL(import.meta.url).pathname),
      "../../../supabase/migrations",
    );
    const files = readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    for (const file of files) {
      const applied = await pool.query(
        "select 1 from schema_migrations where name = $1",
        [file],
      );
      if (applied.rowCount && applied.rowCount > 0) continue;
      const sql = readFileSync(path.join(migrationsDir, file), "utf8");
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query(sql);
        await client.query(
          "insert into schema_migrations (name) values ($1)",
          [file],
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw new Error(`migration ${file} failed: ${String(error)}`);
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}
