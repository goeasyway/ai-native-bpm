import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { db } from '@/lib/db'

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await currentUser()
    const { id } = await params

    const { rows: [tpl] } = await db.query(
      `SELECT owner_id, status FROM process_templates WHERE id=$1`, [id]
    )
    if (!tpl) return NextResponse.json({ error: '模板不存在' }, { status: 404 })
    if (tpl.owner_id !== user.id) {
      return NextResponse.json({ error: '无权提交此模板' }, { status: 403 })
    }
    if (!['draft', 'rejected'].includes(tpl.status)) {
      return NextResponse.json({ error: '当前状态不可提交' }, { status: 400 })
    }

    // 检查是否有草稿版本内容
    const { rows: [tv] } = await db.query(
      `SELECT id FROM template_versions WHERE template_id=$1 LIMIT 1`, [id]
    )
    if (!tv) {
      return NextResponse.json({ error: '请先保存模板内容再提交' }, { status: 400 })
    }

    await db.query(
      `UPDATE process_templates
       SET status='pending_review', review_comment=NULL, updated_at=NOW()
       WHERE id=$1`,
      [id]
    )

    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
