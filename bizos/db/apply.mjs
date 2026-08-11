#!/usr/bin/env node
/**
 * 建表 + 灌种子数据。
 * 替代 `psql -f`（本机没装 psql），用 pg 直接执行 schema.sql 和 seed.sql。
 * 用法: node db/apply.mjs   或   pnpm db:reset
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import pg from 'pg'

const __dirname = dirname(fileURLToPath(import.meta.url))

// 读 .env.local 里的 DATABASE_URL（不引入 dotenv，手动解析一行）
function readEnv(key) {
  if (process.env[key]) return process.env[key]
  try {
    const txt = readFileSync(join(__dirname, '..', '.env.local'), 'utf-8')
    const m = txt.match(new RegExp(`^${key}=(.*)$`, 'm'))
    return m ? m[1].trim() : undefined
  } catch { return undefined }
}

const DATABASE_URL = readEnv('DATABASE_URL')
if (!DATABASE_URL) { console.error('❌ 缺少 DATABASE_URL'); process.exit(1) }

const client = new pg.Client(DATABASE_URL)
await client.connect()

for (const file of ['schema.sql', 'seed.sql']) {
  const sql = readFileSync(join(__dirname, file), 'utf-8')
  await client.query(sql)
  console.log(`✅ 执行 ${file}`)
}

const { rows } = await client.query(
  `SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`
)
console.log('表:', rows.map(r => r.tablename).join(', '))

await client.end()
