import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { saveDraftVersion } from '@/lib/template-engine'
import { getTemplateWithVersion } from '@/lib/queries'
import { db } from '@/lib/db'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const tpl = await getTemplateWithVersion(id)
  if (!tpl) return NextResponse.json({ error: '模板不存在' }, { status: 404 })
  return NextResponse.json(tpl)
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await currentUser()
    const { id } = await params
    const { name, description, category, nodes, fields } = await req.json()

    if (!name || !category || !Array.isArray(nodes) || !Array.isArray(fields)) {
      return NextResponse.json({ error: '缺少必要字段' }, { status: 400 })
    }

    // 只能编辑自己的草稿或被退回的模板
    const { rows: [tpl] } = await db.query(
      `SELECT owner_id, status FROM process_templates WHERE id=$1`, [id]
    )
    if (!tpl) return NextResponse.json({ error: '模板不存在' }, { status: 404 })
    if (tpl.owner_id !== user.id) {
      return NextResponse.json({ error: '无权编辑此模板' }, { status: 403 })
    }
    if (!['draft', 'rejected'].includes(tpl.status)) {
      return NextResponse.json({ error: '当前状态不可编辑' }, { status: 400 })
    }

    await db.query(
      `UPDATE process_templates SET name=$2, description=$3, category=$4 WHERE id=$1`,
      [id, name, description ?? null, category]
    )
    await saveDraftVersion(id, { name, description, nodes, fields }, user.id)

    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}

export async function DELETE(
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
      return NextResponse.json({ error: '无权删除此模板' }, { status: 403 })
    }
    if (!['draft', 'rejected'].includes(tpl.status)) {
      return NextResponse.json({ error: '只能删除草稿或被退回的模板' }, { status: 400 })
    }

    await db.query(`DELETE FROM process_templates WHERE id=$1`, [id])
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
