import { act } from '@/lib/engine'
import { currentUser } from '@/lib/auth'

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const { node_id, action, comment } = await req.json()
  if (action !== 'approved' && action !== 'rejected') {
    return Response.json({ error: '非法操作' }, { status: 400 })
  }
  const user = await currentUser()

  try {
    await act(id, node_id, user.id, action, comment)
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 })
  }
}
