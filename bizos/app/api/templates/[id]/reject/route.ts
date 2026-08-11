import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { db } from '@/lib/db'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await currentUser()
    if (user.role !== 'it_lead') {
      return NextResponse.json({ error: '只有 IT Lead 可以审批模板' }, { status: 403 })
    }

    const { id } = await params
    const { comment } = await req.json()

    const { rows: [tpl] } = await db.query(
      `SELECT status, current_version, has_pending_version FROM process_templates WHERE id=$1`, [id]
    )
    if (!tpl) return NextResponse.json({ error: '模板不存在' }, { status: 404 })

    // ─── Case 1: 退回新模板 ────────────────────────────────────────────────────
    if (tpl.status === 'pending_review') {
      await db.query(
        `UPDATE process_templates SET status='rejected', review_comment=$2, updated_at=NOW() WHERE id=$1`,
        [id, comment ?? '未通过审批']
      )
      return NextResponse.json({ ok: true })
    }

    // ─── Case 2: 退回新版本草稿 ────────────────────────────────────────────────
    if (tpl.status === 'published' && tpl.has_pending_version) {
      const draftVersion = tpl.current_version + 1
      // 删除草稿版本
      await db.query(
        `DELETE FROM template_versions WHERE template_id=$1 AND version=$2`,
        [id, draftVersion]
      )
      await db.query(
        `UPDATE process_templates
         SET has_pending_version=false, review_comment=$2, updated_at=NOW()
         WHERE id=$1`,
        [id, comment ?? '新版本未通过审批']
      )
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: '当前状态不可退回' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
