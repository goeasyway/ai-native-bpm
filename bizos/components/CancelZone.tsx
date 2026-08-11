'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export function CancelZone({ processId }: { processId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function cancel() {
    if (!confirm('确认取消这个流程？')) return
    setBusy(true)
    try {
      await fetch(`/api/processes/${processId}/cancel`, { method: 'POST' })
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      onClick={cancel}
      disabled={busy}
      className="w-full rounded-lg border border-red-200 py-2 text-sm text-red-500 hover:bg-red-50 disabled:opacity-40"
    >
      {busy ? '取消中…' : '取消流程'}
    </button>
  )
}
