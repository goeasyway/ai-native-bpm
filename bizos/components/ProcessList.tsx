import Link from 'next/link'
import type { Process } from '@/lib/types'

const STATUS: Record<string, { label: string; cls: string }> = {
  running:   { label: '运行中',  cls: 'bg-blue-100 text-blue-700' },
  waiting:   { label: '等待审批', cls: 'bg-amber-100 text-amber-700' },
  done:      { label: '已完成',  cls: 'bg-green-100 text-green-700' },
  rejected:  { label: '已拒绝',  cls: 'bg-red-100 text-red-700' },
  archived:  { label: '已归档',  cls: 'bg-slate-100 text-slate-500' },
  cancelled: { label: '已取消',  cls: 'bg-slate-100 text-slate-400 line-through' },
}

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: 'bg-slate-100 text-slate-500' }
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${s.cls}`}>
      {s.label}
    </span>
  )
}

type Row = Process & { initiator_name?: string; template_name?: string }

export function ProcessList({ rows, empty }: { rows: Row[]; empty?: string }) {
  if (!rows.length) {
    return <p className="py-8 text-center text-sm text-slate-400">{empty ?? '暂无流程'}</p>
  }
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
      {rows.map(p => (
        <li key={p.id}>
          <Link
            href={`/p/${p.id}`}
            className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-slate-400">{p.serial_no}</span>
                {p.template_name && (
                  <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-600">
                    {p.template_name}
                  </span>
                )}
                <StatusBadge status={p.status} />
              </div>
              <div className="mt-0.5 truncate text-sm text-slate-800">{p.title}</div>
            </div>
            <div className="shrink-0 text-right text-xs text-slate-400">
              <div>{p.initiator_name ?? ''}</div>
              <div>{new Date(p.created_at).toLocaleDateString('zh-CN')}</div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
