'use client'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import type { User } from '@/lib/types'

export function UserSwitcher({ users, current }: { users: User[]; current?: User }) {
  const router = useRouter()
  const [pending, start] = useTransition()

  async function switchUser(uid: string) {
    await fetch('/api/user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid }),
    })
    start(() => router.refresh())
  }

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-slate-400">当前用户</span>
      <select
        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-900 disabled:opacity-50"
        value={current?.id ?? ''}
        disabled={pending}
        onChange={e => switchUser(e.target.value)}
      >
        {users.map(u => (
          <option key={u.id} value={u.id}>
            {u.name}（{u.role}{u.on_leave ? '·休假' : ''}）
          </option>
        ))}
      </select>
    </label>
  )
}
