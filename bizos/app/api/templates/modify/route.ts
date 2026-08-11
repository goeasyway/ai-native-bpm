import { NextRequest, NextResponse } from 'next/server'
import { modifyTemplate } from '@/lib/template-planner'

export async function POST(req: NextRequest) {
  try {
    const { current, request } = await req.json()
    if (!current || !request?.trim()) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 })
    }
    const result = await modifyTemplate(current, request)
    return NextResponse.json(result)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
