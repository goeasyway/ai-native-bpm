'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export function ActZone({
  processId, nodeId, canAct, nodeTitle,
}: {
  processId: string
  nodeId: string
  canAct: boolean
  nodeTitle: string
}) {
  const router = useRouter()
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function act(action: 'approved' | 'rejected') {
    setBusy(true); setError(null)
    try {
      const res = await fetch(`/api/processes/${processId}/act`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ node_id: nodeId, action, comment }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? '操作失败'); return }
      setComment('')
      router.refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <div className="mb-2 text-sm font-medium text-amber-800">当前待办：{nodeTitle}</div>
      {canAct ? (
        <>
          <input
            className="mb-3 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-400"
            placeholder="审批意见（可选）"
            value={comment}
            onChange={e => setComment(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              onClick={() => act('approved')}
              disabled={busy}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              通过
            </button>
            <button
              onClick={() => act('rejected')}
              disabled={busy}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              拒绝
            </button>
          </div>
        </>
      ) : (
        <p className="text-sm text-amber-700">
          该节点等待其他人审批，切换到对应用户后可操作。
        </p>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
