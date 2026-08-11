import type { ProcessEvent } from '@/lib/types'

type Ev = ProcessEvent & { actor_name?: string }

const LABEL: Record<string, string> = {
  ProcessCreated:   '流程发起',
  NodeActivated:    '节点激活',
  NodeCompleted:    '节点完成',
  NodeSkipped:      '节点跳过',
  NodeAdded:        '追加节点',
  AgentApproved:    'Agent 自动审批',
  AgentTransferred: 'Agent 转人工',
  ProcessApproved:  '流程通过',
  ProcessRejected:  '流程拒绝',
  ProcessArchived:  '流程归档',
  ProcessCancelled: '流程取消',
}

const ACTOR_LABEL: Record<string, string> = { human: '人工', agent: 'Agent', system: '系统' }

export function EventLog({ events }: { events: Ev[] }) {
  if (!events.length) {
    return <p className="text-xs text-slate-400">暂无事件</p>
  }
  return (
    <ul className="space-y-2">
      {events.map(e => (
        <li key={e.id} className="flex gap-3 text-xs">
          <span className="w-28 shrink-0 text-slate-400">
            {new Date(e.created_at).toLocaleString('zh-CN')}
          </span>
          <span className={`w-24 shrink-0 font-medium ${
            e.event_type.includes('Agent') ? 'text-purple-600'
            : e.event_type.includes('Rejected') || e.event_type.includes('Cancelled') ? 'text-red-600'
            : e.event_type.includes('Approved') || e.event_type.includes('Archived') ? 'text-green-600'
            : 'text-slate-700'
          }`}>
            {LABEL[e.event_type] ?? e.event_type}
          </span>
          <span className="text-slate-500">
            {ACTOR_LABEL[e.actor_type] ?? e.actor_type}
            {e.actor_name ? `·${e.actor_name}` : ''}
          </span>
        </li>
      ))}
    </ul>
  )
}
