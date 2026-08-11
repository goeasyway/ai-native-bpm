import { NextRequest, NextResponse } from 'next/server'
import { generateTemplate } from '@/lib/template-planner'

export async function POST(req: NextRequest) {
  try {
    const { intent } = await req.json()
    if (!intent?.trim()) {
      return NextResponse.json({ error: '请描述你的流程需求' }, { status: 400 })
    }
    const template = await generateTemplate(intent)
    return NextResponse.json(template)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
