import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { db } from '@/lib/db'

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await currentUser()
    const { id } = await params

    const { rows: [auth] } = await db.query(
      `SELECT aa.id FROM agent_authorizations aa
       JOIN process_agents pa ON pa.id = aa.agent_id
       WHERE aa.id = $1 AND pa.owner_id = $2`,
      [id, user.id]
    )
    if (!auth) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const { is_active, description } = await req.json()

    await db.query(
      `UPDATE agent_authorizations
       SET is_active = COALESCE($2, is_active),
           description = $3,
           updated_at = NOW()
       WHERE id = $1`,
      [id, is_active ?? null, description ?? null]
    )

    await db.query(
      `UPDATE process_agents SET config_version = config_version + 1, updated_at = NOW()
       WHERE owner_id = $1`,
      [user.id]
    )

    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
