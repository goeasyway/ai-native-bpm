import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { publishTemplate } from '@/lib/template-engine'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const user = await currentUser()
    const body = await req.json()
    const { name, description, nodes, fields, rules, change_note } = body

    if (!name || !Array.isArray(nodes) || !Array.isArray(fields)) {
      return NextResponse.json({ error: '缺少必要字段' }, { status: 400 })
    }

    const version = await publishTemplate(
      id, { name, description, nodes, fields, rules, change_note }, user.id
    )
    return NextResponse.json({ version })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
