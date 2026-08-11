import type { ProcessNode } from '@/lib/types'

type Node = ProcessNode & { assignee_name?: string; acted_by_name?: string }

const MARK: Record<string, string> = {
  done: '✓', active: '▸', pending: ' ', skipped: '–', rejected: '✗',
}
const KIND_LABEL: Record<string, string> = {
  auto: 'auto', approval: '审批', notify: '通知',
}

export function FlowGraph({ nodes }: { nodes: Node[] }) {
  return (
    <ol className="space-y-0">
      {nodes.map(n => (
        <li key={n.id}>
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-sm font-bold
                ${n.status === 'done'     ? 'border-green-500 bg-green-50 text-green-600'
                : n.status === 'active'   ? 'border-amber-500 bg-amber-50 text-amber-600'
                : n.status === 'rejected' ? 'border-red-500 bg-red-50 text-red-600'
                : n.status === 'skipped'  ? 'border-slate-300 bg-slate-50 text-slate-400'
                : 'border-slate-300 bg-white text-slate-300'}`}
            >
              {MARK[n.status] ?? ' '}
            </div>
            <div className="min-w-0 flex-1 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-slate-800">
                  {n.seq}. {n.title}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                  {KIND_LABEL[n.kind] ?? n.kind}
                </span>
                {n.is_deviation && (
                  <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] text-orange-600">
                    偏差节点
                  </span>
                )}
                {n.executed_by_agent && (
                  <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] text-purple-600">
                    Agent 处理
                  </span>
                )}
                {!n.is_mandatory && (
                  <span className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-400">
                    非强制
                  </span>
                )}
                <span className="ml-auto text-xs text-slate-400">
                  {n.assignee_name ?? n.assignee_role ?? ''}
                </span>
              </div>
              {n.deviation_reason && (
                <p className="mt-0.5 text-xs text-orange-500">偏差原因：{n.deviation_reason}</p>
              )}
              {n.outcome && (
                <p className="mt-0.5 text-xs">
                  <span className={n.outcome === 'approved' ? 'text-green-600' : 'text-red-600'}>
                    {n.outcome === 'approved' ? '已通过' : '已拒绝'}
                  </span>
                  {n.acted_by_name && <span className="text-slate-400">　by {n.acted_by_name}</span>}
                  {n.comment && <span className="text-slate-500">　"{n.comment}"</span>}
                </p>
              )}
              {n.skip_reason && (
                <p className="mt-0.5 text-xs text-slate-400">跳过：{n.skip_reason}</p>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}
