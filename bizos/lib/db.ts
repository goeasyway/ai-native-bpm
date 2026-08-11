/**
 * lib/db.ts —— PostgreSQL 连接池
 */
import { Pool } from 'pg'

const g = globalThis as unknown as { _pool?: Pool }

export const db = g._pool ?? new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
})

if (process.env.NODE_ENV !== 'production') g._pool = db
