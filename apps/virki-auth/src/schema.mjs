import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SCHEMA_FILE = fileURLToPath(new URL('../schema.sql', import.meta.url));

// Idempotent (CREATE ... IF NOT EXISTS): run on every start, so a restored empty database just works.
export async function applySchema(db) {
  await db.query(readFileSync(SCHEMA_FILE, 'utf8'), []);
}
