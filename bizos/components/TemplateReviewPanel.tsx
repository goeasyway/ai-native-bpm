'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function TemplateReviewPanel({ templateId, title }: { templateId: string; title?: string }) {
  const router = useRouter()
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState('')

  async function approve() {
    setBusy('approve'); setError('')
    try {
      const res = await fetch(`/api/templates/${templateId}/approve`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      router.push('/templates')
      router.refresh()
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(null) }
  }

  async function reject() {
    if (!comment.trim()) { setError('请填写退回意见'); return }
    setBusy('reject'); setError('')
    try {
      const res = await fetch(`/api/templates/${templateId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      router.push('/templates')
      router.refresh()
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(null) }
  }

  return (
    <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-5 space-y-4">
      <h2 className="text-sm font-semibold text-yellow-700">{title ?? 'IT Lead 审批'}</h2>

      <div>
        <label className="block text-xs text-slate-500 mb-1">退回意见（退回时必填）</label>
        <textarea
          value={comment}
          onChange={e => setComment(e.target.value)}
          placeholder="如有问题请说明原因，帮助创建者改进…"
          rows={3}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-slate-400 resize-none"
        />
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      <div className="flex gap-2">
        <button
          onClick={approve}
          disabled={busy !== null}
          className="flex-1 rounded-lg bg-slate-900 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {busy === 'approve' ? '审批中…' : '通过并发布'}
        </button>
        <button
          onClick={reject}
          disabled={busy !== null}
          className="flex-1 rounded-lg border border-red-300 bg-white py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-40"
        >
          {busy === 'reject' ? '退回中…' : '退回修改'}
        </button>
      </div>
    </div>
  )
}

export function TemplateSubmitPanel({
  templateId,
  status,
}: {
  templateId: string
  status: string
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    setBusy(true); setError('')
    try {
      const res = await fetch(`/api/templates/${templateId}/submit`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      router.refresh()
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  if (status === 'pending_review') {
    return (
      <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-5">
        <p className="text-sm text-yellow-700 font-medium">已提交，等待 IT Lead 审批</p>
        <p className="text-xs text-yellow-600 mt-1">审批通过后模板将自动发布</p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
      <h2 className="text-sm font-semibold text-slate-500">提交审批</h2>
      <p className="text-xs text-slate-400">模板设计完成后，提交给 IT Lead 审批，通过后即可发布</p>
      {error && <p className="text-xs text-red-500">{error}</p>}
      <button
        onClick={submit}
        disabled={busy}
        className="w-full rounded-lg bg-slate-900 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        {busy ? '提交中…' : '提交 IT Lead 审批'}
      </button>
    </div>
  )
}
