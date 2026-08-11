import { cookies } from 'next/headers'

/** 切换当前用户（MVP 极简登录）——写 cookie 即登录 */
export async function POST(req: Request) {
  const { uid } = await req.json()
  if (!uid) return Response.json({ error: '缺少 uid' }, { status: 400 })
  const c = await cookies()
  c.set('uid', uid, { httpOnly: true, sameSite: 'lax', path: '/' })
  return Response.json({ ok: true })
}
