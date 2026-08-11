/**
 * BizOS Core MVP — 极简登录
 * lib/auth.ts
 *
 * MVP 不做真登录：cookie 里存一个 user_id，前端下拉框切换。
 * 足够测试所有审批场景（申请人 / 主管 / 代理人 / 总监 / HR / 财务…）。
 */
import { cookies } from 'next/headers'
import { db } from './db'
import type { User } from './types'

export async function currentUser(): Promise<User> {
  const c = await cookies()
  const id = c.get('uid')?.value
  const { rows } = await db.query(
    id ? `SELECT * FROM users WHERE id=$1`
       : `SELECT * FROM users WHERE role='employee' ORDER BY created_at LIMIT 1`,
    id ? [id] : []
  )
  // 传入的 uid 失效时（如换库）退回默认员工
  if (!rows.length) {
    const { rows: fb } = await db.query(
      `SELECT * FROM users WHERE role='employee' ORDER BY created_at LIMIT 1`
    )
    return fb[0] as User
  }
  return rows[0] as User
}

export async function listUsers(): Promise<User[]> {
  const { rows } = await db.query(`SELECT * FROM users ORDER BY created_at`)
  return rows as User[]
}
