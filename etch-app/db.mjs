// Postgres when DATABASE_URL is set (Supabase/Neon), otherwise embedded PGlite on disk.
// Both run db/schema.sql unchanged and return { rows } from query().
import { readFileSync } from 'node:fs'

const schema = readFileSync(new URL('./db/schema.sql', import.meta.url), 'utf8')
const url = process.env.DATABASE_URL

let db
if (url) {
  const { default: pg } = await import('pg')
  db = new pg.Pool({ connectionString: url })
  await db.query(schema)
} else {
  const { PGlite } = await import('@electric-sql/pglite')
  db = await PGlite.create(process.env.PGLITE_DIR ?? './data/pg')
  await db.exec(schema)
}

export const q = (sql, params = []) => db.query(sql, params).then((r) => r.rows)
export const closeDb = () => (url ? db.end() : db.close())
