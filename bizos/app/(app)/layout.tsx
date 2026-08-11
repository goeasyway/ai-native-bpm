import Link from 'next/link'
import { currentUser, listUsers } from '@/lib/auth'
import { UserSwitcher } from '@/components/UserSwitcher'

const NAV = [
  { href: '/',          label: '工作台' },
  { href: '/templates', label: '流程模板' },
  { href: '/agents',    label: '我的 Agent' },
]

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, users] = await Promise.all([currentUser(), listUsers()])

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-6">
            <Link href="/" className="font-semibold tracking-tight">
              BizOS <span className="text-slate-400 font-normal">/ AI Native BPM</span>
            </Link>
            <nav className="flex gap-4 text-sm text-slate-600">
              {NAV.map(n => (
                <Link key={n.href} href={n.href} className="hover:text-slate-900">
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
          <UserSwitcher users={users} current={user} />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
    </div>
  )
}
