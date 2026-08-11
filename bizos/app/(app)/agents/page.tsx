import Link from 'next/link'
import { currentUser } from '@/lib/auth'
import { getMyAgent, listAgentApprovals, listTemplates } from '@/lib/queries'
import { AgentConfig } from '@/components/AgentConfig'

export const dynamic = 'force-dynamic'

export default async function AgentsPage() {
  const user = await currentUser()
  const [agent, templates] = await Promise.all([
    getMyAgent(user.id),
    listTemplates(),
  ])
  const approvals = agent ? await listAgentApprovals(agent.id) : []

  // 排除已有授权的模板，避免重复
  const authorizedTemplateIds = new Set((agent?.authorizations ?? []).map(a => a.template_id))
  const availableTemplates = templates.filter(t => !authorizedTemplateIds.has(t.id))

  return (
    <div className="space-y-6">
      <div>
        <Link href="/" className="text-xs text-slate-400 hover:text-slate-600">← 返回工作台</Link>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">我的流程 Agent</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          配置你的个人 Agent，在你授权的范围内自动处理审批节点
        </p>
      </div>

      <AgentConfig
        agent={agent}
        approvals={approvals}
        availableTemplates={availableTemplates.map(t => ({ id: t.id, name: t.name }))}
      />
    </div>
  )
}
