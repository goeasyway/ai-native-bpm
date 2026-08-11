import { addNode } from '@/lib/engine'
import { currentUser } from '@/lib/auth'

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const { after_seq, node } = await req.json()
  if (typeof after_seq !== 'number' || !node?.title || !node?.kind) {
    return Response.json({ error: '缺少 after_seq 或 node 字段' }, { status: 400 })
  }
  const user = await currentUser()

  try {
    await addNode(id, after_seq, node, user.id)
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 })
  }
}
