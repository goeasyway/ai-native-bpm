'use client'
import { useState } from 'react'
import { FlowGraph } from './FlowGraph'
import { PlanFlowchart, type FlowNode } from './PlanFlowchart'
import type { ProcessNode } from '@/lib/types'

type Node = ProcessNode & { assignee_name?: string; acted_by_name?: string }

export function PlanView({ nodes }: { nodes: Node[] }) {
  const [view, setView] = useState<'list' | 'chart'>('list')

  const flowNodes: FlowNode[] = nodes.map(n => ({
    seq: n.seq, kind: n.kind, title: n.title, status: n.status,
    assignee_name: n.assignee_name, assignee_role: n.assignee_role,
    is_deviation: n.is_deviation, executed_by_agent: n.executed_by_agent,
  }))

  return (
    <div>
      <div className="mb-3 inline-flex rounded-lg border border-slate-200 p-0.5 text-xs">
        <button
          onClick={() => setView('list')}
          className={`rounded-md px-3 py-1 ${view === 'list' ? 'bg-slate-900 text-white' : 'text-slate-500'}`}
        >
          列表
        </button>
        <button
          onClick={() => setView('chart')}
          className={`rounded-md px-3 py-1 ${view === 'chart' ? 'bg-slate-900 text-white' : 'text-slate-500'}`}
        >
          流程图
        </button>
      </div>
      {view === 'list' ? <FlowGraph nodes={nodes} /> : <PlanFlowchart nodes={flowNodes} />}
    </div>
  )
}
