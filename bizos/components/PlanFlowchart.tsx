'use client'
import { useEffect, useId, useRef, useState } from 'react'

export interface FlowNode {
  seq: number
  kind: string
  title: string
  status?: string
  assignee_name?: string | null
  assignee_role?: string | null
  is_deviation?: boolean
  executed_by_agent?: boolean
}

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function buildMermaid(nodes: FlowNode[]): string {
  const ns = [...nodes].sort((a, b) => a.seq - b.seq)
  const hasApproval = ns.some(n => n.kind === 'approval')
  const nid = (n: FlowNode) => 'N' + n.seq
  const lines: string[] = ['flowchart TD', '  START(["开始"])']

  for (const n of ns) {
    const who = n.assignee_name || n.assignee_role || ''
    const agentMark = n.executed_by_agent ? ' 🤖' : ''
    const devMark = n.is_deviation ? ' ⚡' : ''
    const label = `${n.seq}. ${esc(n.title)}${agentMark}${devMark}` + (who ? `<br/><small>${esc(who)}</small>` : '')
    if (n.kind === 'approval') lines.push(`  ${nid(n)}{"${label}"}`)
    else if (n.kind === 'notify') lines.push(`  ${nid(n)}[/"${label}"/]`)
    else lines.push(`  ${nid(n)}["${label}"]`)
  }
  lines.push('  DONE(["完成 / 归档"])')
  if (hasApproval) lines.push('  REJ(["已拒绝 / 结束"])')

  const chain = [
    { id: 'START', kind: 'terminal' },
    ...ns.map(n => ({ id: nid(n), kind: n.kind })),
    { id: 'DONE', kind: 'terminal' },
  ]
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i], b = chain[i + 1]
    lines.push(a.kind === 'approval' ? `  ${a.id} -->|通过| ${b.id}` : `  ${a.id} --> ${b.id}`)
  }
  if (hasApproval) for (const n of ns) if (n.kind === 'approval') lines.push(`  ${nid(n)} -->|拒绝| REJ`)

  lines.push('  classDef done fill:#dcfce7,stroke:#16a34a,color:#166534')
  lines.push('  classDef active fill:#fef3c7,stroke:#d97706,color:#92400e,font-weight:bold')
  lines.push('  classDef pending fill:#ffffff,stroke:#cbd5e1,color:#475569')
  lines.push('  classDef skipped fill:#f1f5f9,stroke:#cbd5e1,color:#94a3b8')
  lines.push('  classDef rejected fill:#fee2e2,stroke:#dc2626,color:#991b1b')
  lines.push('  classDef terminal fill:#f8fafc,stroke:#94a3b8,color:#334155')
  lines.push(`  class START${hasApproval ? ',REJ' : ''},DONE terminal`)
  for (const n of ns) {
    const cls = n.status === 'done' ? 'done'
      : n.status === 'active' ? 'active'
      : n.status === 'skipped' ? 'skipped'
      : n.status === 'rejected' ? 'rejected' : 'pending'
    lines.push(`  class ${nid(n)} ${cls}`)
  }
  return lines.join('\n')
}

export function PlanFlowchart({ nodes }: { nodes: FlowNode[] }) {
  const host = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const mermaid = (await import('mermaid')).default
        mermaid.initialize({
          startOnLoad: false, securityLevel: 'loose', theme: 'neutral',
          flowchart: { htmlLabels: true, curve: 'basis', nodeSpacing: 40, rankSpacing: 45 },
        })
        const code = buildMermaid(nodes)
        const { svg } = await mermaid.render('mmd' + rawId, code)
        if (!cancelled && host.current) host.current.innerHTML = svg
      } catch (e) {
        if (!cancelled) setError((e as Error).message)
      }
    })()
    return () => { cancelled = true }
  }, [nodes, rawId])

  return (
    <div>
      <div ref={host} className="flex justify-center overflow-x-auto py-2 [&_svg]:max-w-full" />
      {error && <p className="text-xs text-red-500">流程图渲染失败：{error}</p>}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
        <span>■ 矩形 = 自动</span>
        <span>◇ 菱形 = 审批</span>
        <span>▱ = 通知</span>
        <span className="text-green-600">绿=完成</span>
        <span className="text-amber-600">黄=进行中</span>
        <span className="text-purple-500">🤖 = Agent 处理</span>
        <span className="text-orange-500">⚡ = 偏差节点</span>
      </div>
    </div>
  )
}
