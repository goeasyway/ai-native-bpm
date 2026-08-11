import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { instantiateProcess } from '@/lib/template-engine'
import { advance } from '@/lib/engine'

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser()
    const { templateId, businessData } = await req.json()
    if (!templateId) return NextResponse.json({ error: '缺少模板 ID' }, { status: 400 })

    const processId = await instantiateProcess({
      templateId,
      businessData: businessData ?? {},
      initiatedBy: user.id,
    })

    // 开始推进（处理 auto/notify 节点，或触发 Agent 自动审批）
    await advance(processId)

    return NextResponse.json({ process_id: processId }, { status: 201 })
  } catch (e) {
    const msg = (e as Error).message
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
