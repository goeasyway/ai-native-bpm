import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { getMyAgent } from '@/lib/queries'
import { db } from '@/lib/db'

export async function GET() {
  const user = await currentUser()
  const agent = await getMyAgent(user.id)
  return NextResponse.json(agent ?? null)
}

export async function PUT(req: NextRequest) {
  try {
    const user = await currentUser()
    const { mode, is_active } = await req.json()

    const { rows: [existing] } = await db.query(
      `SELECT id FROM process_agents WHERE owner_id=$1`, [user.id]
    )

    if (existing) {
      await db.query(
        `UPDATE process_agents
         SET mode=COALESCE($2, mode), is_active=COALESCE($3, is_active),
             config_version=config_version+1
         WHERE id=$1`,
        [existing.id, mode ?? null, is_active ?? null]
      )
    } else {
      await db.query(
        `INSERT INTO process_agents (owner_id, name, mode, is_active)
         VALUES ($1, $2, $3, $4)`,
        [user.id, `${user.name}的流程助手`, mode ?? 'suggest', is_active ?? true]
      )
    }

    const updated = await getMyAgent(user.id)
    return NextResponse.json(updated)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
