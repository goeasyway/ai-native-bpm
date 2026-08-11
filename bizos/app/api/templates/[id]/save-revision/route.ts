import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { db } from '@/lib/db'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await currentUser()
    const { id } = await params
    const { name, description, category, nodes, fields, submit } = await req.json()

    if (!name || !category || !Array.isArray(nodes) || !Array.isArray(fields)) {
      return NextResponse.json({ error: '缺少必要字段' }, { status: 400 })
    }

    const { rows: [tpl] } = await db.query(
      `SELECT owner_id, status, current_version FROM process_templates WHERE id=$1`, [id]
    )
    if (!tpl) return NextResponse.json({ error: '模板不存在' }, { status: 404 })
    if (tpl.status !== 'published') {
      return NextResponse.json({ error: '只能为已发布的模板创建新版本' }, { status: 400 })
    }
    if (tpl.owner_id !== user.id) {
      return NextResponse.json({ error: '只有 Owner 可以创建新版本' }, { status: 403 })
    }

    const draftVersion = tpl.current_version + 1

    // 保存到 template_versions（草稿，无 published_at）
    await db.query(
      `INSERT INTO template_versions
         (template_id, version, name, description, nodes, fields, rules, change_note)
       VALUES ($1,$2,$3,$4,$5,$6,'[]'::jsonb,$7)
       ON CONFLICT (template_id, version) DO UPDATE SET
         name=EXCLUDED.name, description=EXCLUDED.description,
         nodes=EXCLUDED.nodes, fields=EXCLUDED.fields`,
      [
        id, draftVersion, name, description ?? null,
        JSON.stringify(nodes), JSON.stringify(fields),
        `版本 ${draftVersion} 草稿`,
      ]
    )

    if (submit) {
      // 更新模板元数据，标记有待审批版本
      if (category) {
        await db.query(
          `UPDATE process_templates SET name=$2, category=$3, has_pending_version=true, updated_at=NOW() WHERE id=$1`,
          [id, name, category]
        )
      } else {
        await db.query(
          `UPDATE process_templates SET has_pending_version=true, updated_at=NOW() WHERE id=$1`, [id]
        )
      }
    }

    return NextResponse.json({ ok: true, draftVersion })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
