'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

const ROLES = [
  'direct_manager', 'department_director', 'hr',
  'it_lead', 'procurement', 'finance', 'finance_director', 'cfo',
]

/** 运行时追加节点 —— 流程演化。放在详情页折叠区。 */
export function AddNodeForm({ processId, maxSeq }: { processId: string; maxSeq: number }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [afterSeq, setAfterSeq] = useState(1)
  const [title, setTitle] = useState('')
  const [role, setRole] = useState('direct_manager')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!title.trim() || !reason.trim()) { setError('标题和理由必填'); return }
    setBusy(true); setError(null)
    try {
      const res = await fetch(`/api/processes/${processId}/nodes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          after_seq: afterSeq,
          node: { kind: 'approval', title, assignee_role: role, reason },
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? '追加失败'); return }
      setTitle(''); setReason(''); setOpen(false)
      router.refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="text-xs text-slate-400 underline hover:text-slate-600"
      >
        + 追加审批节点（流程演化）
      </button>
    )
  }

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
      <div className="flex gap-2">
        <label className="flex items-center gap-1 text-xs text-slate-500">
          插入到 seq
          <select
            className="rounded border border-slate-300 bg-white px-1 py-0.5"
            value={afterSeq}
            onChange={e => setAfterSeq(Number(e.target.value))}
          >
            {Array.from({ length: maxSeq }, (_, i) => i + 1).map(s => (
              <option key={s} value={s}>{s} 之后</option>
            ))}
          </select>
        </label>
        <select
          className="rounded border border-slate-300 bg-white px-1 py-0.5 text-xs"
          value={role}
          onChange={e => setRole(e.target.value)}
        >
          {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>
      <input
        className="w-full rounded border border-slate-300 px-2 py-1"
        placeholder="节点标题，如「项目经理确认」"
        value={title}
        onChange={e => setTitle(e.target.value)}
      />
      <input
        className="w-full rounded border border-slate-300 px-2 py-1"
        placeholder="为什么追加这个节点"
        value={reason}
        onChange={e => setReason(e.target.value)}
      />
      <div className="flex gap-2">
        <button
          onClick={submit}
          disabled={busy}
          className="rounded bg-slate-900 px-3 py-1 text-xs text-white disabled:opacity-40"
        >
          追加
        </button>
        <button onClick={() => setOpen(false)} className="text-xs text-slate-400">取消</button>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
