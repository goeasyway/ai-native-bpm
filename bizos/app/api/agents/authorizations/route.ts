import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { db } from '@/lib/db'

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser()
    const { template_id, description } = await req.json()

    if (!template_id) {
      return NextResponse.json({ error: '请选择流程模板' }, { status: 400 })
    }

    // 获取或创建 Agent
    let { rows: [agent] } = await db.query(
      `SELECT id FROM process_agents WHERE owner_id = $1`, [user.id]
    )
    if (!agent) {
      const { rows: [created] } = await db.query(
        `INSERT INTO process_agents (owner_id, name, mode, is_active)
         VALUES ($1, $2, 'suggest', true) RETURNING id`,
        [user.id, `${user.name}的流程助手`]
      )
      agent = created
    }

    // 检查是否已有该模板的授权
    const { rows: [existing] } = await db.query(
      `SELECT id FROM agent_authorizations WHERE agent_id = $1 AND template_id = $2`,
      [agent.id, template_id]
    )
    if (existing) {
      return NextResponse.json({ error: '已存在该模板的授权规则，请直接编辑' }, { status: 409 })
    }

    await db.query(
      `INSERT INTO agent_authorizations
         (agent_id, template_id, is_active, can_approve, can_reject, description)
       VALUES ($1, $2, true, true, false, $3)`,
      [agent.id, template_id, description ?? null]
    )

    await db.query(
      `UPDATE process_agents SET config_version = config_version + 1, updated_at = NOW()
       WHERE id = $1`,
      [agent.id]
    )

    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
