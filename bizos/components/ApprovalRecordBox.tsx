import type { ApprovalRecord } from '@/lib/types'
import { Markdown } from './Markdown'

const EXECUTOR_LABEL: Record<string, { label: string; cls: string }> = {
  HUMAN:                     { label: '人工',      cls: 'bg-blue-50 text-blue-700' },
  AGENT:                     { label: 'Agent 自动', cls: 'bg-purple-50 text-purple-700' },
  AGENT_CONFIRMED_BY_HUMAN:  { label: 'Agent + 人确认', cls: 'bg-indigo-50 text-indigo-700' },
}

const RESULT_CLS: Record<string, string> = {
  approved: 'text-green-600',
  rejected: 'text-red-600',
  returned: 'text-amber-600',
}

export function ApprovalRecordBox({ records }: { records: ApprovalRecord[] }) {
  if (!records.length) return null

  return (
    <div className="space-y-3">
      {records.map(r => {
        const ex = EXECUTOR_LABEL[r.executor_type] ?? { label: r.executor_type, cls: 'bg-slate-100 text-slate-600' }
        return (
          <div key={r.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-sm font-medium text-slate-800">
                {r.node_title ?? '节点'}
              </span>
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${ex.cls}`}>
                {ex.label}
              </span>
              <span className={`text-xs font-medium ${RESULT_CLS[r.result] ?? 'text-slate-600'}`}>
                {r.result === 'approved' ? '通过' : r.result === 'rejected' ? '拒绝' : '退回'}
              </span>
              <span className="ml-auto text-xs text-slate-400">
                {r.approver_name} · {new Date(r.created_at).toLocaleString('zh-CN')}
              </span>
            </div>

            <div className="text-xs text-slate-500 mb-1 font-medium">审批理由</div>
            <Markdown>{r.reasoning}</Markdown>

            {r.comment && (
              <p className="mt-2 text-xs text-slate-500 border-t border-slate-100 pt-2">
                备注：{r.comment}
              </p>
            )}

            {r.model_id && (
              <p className="mt-1 text-[10px] text-slate-300">
                模型：{r.model_id} · 模板版本 v{r.template_version}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
