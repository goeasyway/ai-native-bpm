import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { createTemplate, saveDraftVersion } from '@/lib/template-engine'
import { listTemplates } from '@/lib/queries'

export async function GET(req: NextRequest) {
  const status = req.nextUrl.searchParams.get('status') ?? undefined
  const rows = await listTemplates(status)
  return NextResponse.json(rows)
}

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser()
    const body = await req.json()
    const { name, description, category, nodes, fields } = body

    if (!name || !category || !Array.isArray(nodes) || !Array.isArray(fields)) {
      return NextResponse.json({ error: '缺少必要字段' }, { status: 400 })
    }

    const templateId = await createTemplate({
      name, description, category,
      owner_id: user.id,
      nodes, fields, rules: [],
    })

    // 保存草稿版本（未发布）
    await saveDraftVersion(templateId, { name, description, nodes, fields }, user.id)

    return NextResponse.json({ id: templateId }, { status: 201 })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
