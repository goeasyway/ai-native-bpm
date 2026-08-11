import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { db } from '@/lib/db'

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await currentUser()
    if (user.role !== 'it_lead') {
      return NextResponse.json({ error: '只有 IT Lead 可以审批模板' }, { status: 403 })
    }

    const { id } = await params
    const { rows: [tpl] } = await db.query(
      `SELECT * FROM process_templates WHERE id=$1`, [id]
    )
    if (!tpl) return NextResponse.json({ error: '模板不存在' }, { status: 404 })

    // ─── Case 1: 审批新模板 ────────────────────────────────────────────────────
    if (tpl.status === 'pending_review') {
      const { rows: [tv] } = await db.query(
        `SELECT * FROM template_versions WHERE template_id=$1 ORDER BY version DESC LIMIT 1`, [id]
      )
      if (!tv) return NextResponse.json({ error: '未找到版本内容' }, { status: 400 })

      const newVersion = tpl.current_version + 1
      await db.query(
        `INSERT INTO template_versions
          (template_id, version, name, description, nodes, fields, rules, change_note, published_at, published_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW(),$9)
         ON CONFLICT (template_id, version) DO UPDATE SET published_at=NOW(), published_by=EXCLUDED.published_by`,
        [id, newVersion, tv.name, tv.description, JSON.stringify(tv.nodes),
          JSON.stringify(tv.fields), JSON.stringify(tv.rules ?? []), tv.change_note ?? null, user.id]
      )
      await db.query(
        `UPDATE process_templates SET status='published', current_version=$2, review_comment=NULL WHERE id=$1`,
        [id, newVersion]
      )
      return NextResponse.json({ ok: true, version: newVersion })
    }

    // ─── Case 2: 审批新版本（修订）────────────────────────────────────────────
    if (tpl.status === 'published' && tpl.has_pending_version) {
      const draftVersion = tpl.current_version + 1
      const { rows: [tv] } = await db.query(
        `SELECT * FROM template_versions WHERE template_id=$1 AND version=$2`, [id, draftVersion]
      )
      if (!tv) return NextResponse.json({ error: '未找到待审批版本内容' }, { status: 400 })

      await db.query(
        `UPDATE template_versions SET published_at=NOW(), published_by=$3
         WHERE template_id=$1 AND version=$2`,
        [id, draftVersion, user.id]
      )
      await db.query(
        `UPDATE process_templates
         SET current_version=$2, has_pending_version=false, review_comment=NULL, updated_at=NOW()
         WHERE id=$1`,
        [id, draftVersion]
      )
      return NextResponse.json({ ok: true, version: draftVersion })
    }

    return NextResponse.json({ error: '当前状态不可审批' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
