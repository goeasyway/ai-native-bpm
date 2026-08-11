import { cancelProcess } from '@/lib/engine'
import { currentUser } from '@/lib/auth'

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const user = await currentUser()

  try {
    await cancelProcess(id, user.id)
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 })
  }
}
