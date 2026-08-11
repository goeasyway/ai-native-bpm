/**
 * lib/agent-engine.ts
 * 流程 Agent：条件求值 + LLM 推理 + 自动审批
 */

import { db } from './db'
import type { PoolClient } from 'pg'
import type { AgentAuthorization } from './types'
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
  baseURL: process.env.ANTHROPIC_BASE_URL,
})

// ═══ Agent 条件求值 ═══

function evalAgentCondition(
  cond: AgentAuthorization['conditions'][number],
  data: Record<string, unknown>
): boolean {
  const v = data[cond.field]
  const n = Number(v)
  const cn = Number(cond.value)
  switch (cond.op) {
    case 'eq':  return v === cond.value
    case 'neq': return v !== cond.value
    case 'gt':  return n > cn
    case 'gte': return n >= cn
    case 'lt':  return n < cn
    case 'lte': return n <= cn
    case 'in':  return Array.isArray(cond.value) && (cond.value as unknown[]).includes(v)
  }
  return false
}

export interface AgentEvalResult {
  canAuto: boolean
  reason: string        // 不能自动审批的原因（canAuto=false 时填写）
}

/**
 * 判断 Agent 是否可以自动审批某节点。
 * 纯代码条件判断，不调用 LLM。
 */
export async function evaluateAgentAuth(
  c: PoolClient,
  processId: string,
  nodeId: string,
  approverId: string
): Promise<AgentEvalResult & { agentId?: string; authId?: string; configVersion?: number; authDescription?: string }> {
  // 找 Agent
  const { rows: [agent] } = await c.query(
    `SELECT pa.* FROM process_agents pa WHERE pa.owner_id=$1 AND pa.is_active=true`,
    [approverId]
  )
  if (!agent) return { canAuto: false, reason: '审批人未配置 Agent' }
  if (agent.mode !== 'auto') return { canAuto: false, reason: `Agent 模式为 ${agent.mode}，不自动审批` }

  // 找授权规则
  const { rows: [proc] } = await c.query(
    `SELECT template_id, business_data FROM processes WHERE id=$1`, [processId]
  )
  if (!proc) return { canAuto: false, reason: '流程不存在' }

  const { rows: [auth] } = await c.query(
    `SELECT * FROM agent_authorizations
     WHERE agent_id=$1 AND template_id=$2 AND is_active=true`,
    [agent.id, proc.template_id]
  )
  if (!auth) return { canAuto: false, reason: '该模板未配置 Agent 授权规则' }
  if (!auth.can_approve) return { canAuto: false, reason: 'Agent 未被授权自动审批' }

  const data = proc.business_data as Record<string, unknown>

  // 若无 markdown 描述，回退到结构化条件判断（向下兼容）
  if (!auth.description) {
    // 金额限制
    if (auth.max_amount != null && auth.amount_field) {
      const amount = Number(data[auth.amount_field] ?? 0)
      if (amount > auth.max_amount) {
        return {
          canAuto: false,
          reason: `金额 ¥${amount.toLocaleString()} 超出 Agent 自动审批上限 ¥${Number(auth.max_amount).toLocaleString()}`,
        }
      }
    }
    const conditions: AgentAuthorization['conditions'] = auth.conditions ?? []
    for (const cond of conditions) {
      if (!evalAgentCondition(cond, data)) {
        return {
          canAuto: false,
          reason: `条件 ${cond.field} ${cond.op} ${cond.value} 不满足（当前值：${data[cond.field]}）`,
        }
      }
    }
  }

  // 每日限额
  if (auth.daily_limit) {
    const { rows: [cnt] } = await c.query(
      `SELECT COUNT(*) AS n FROM approval_records
       WHERE agent_id=$1 AND executor_type='AGENT'
         AND created_at >= CURRENT_DATE`,
      [agent.id]
    )
    if (Number(cnt.n) >= auth.daily_limit) {
      return { canAuto: false, reason: `已达今日自动审批上限 ${auth.daily_limit} 次` }
    }
  }

  return {
    canAuto: true,
    reason: '',
    agentId: agent.id,
    authId: auth.id,
    configVersion: agent.config_version,
    authDescription: auth.description ?? undefined,
  }
}

// ═══ Agent 生成审批理由 ═══

export async function generateAgentReasoning(input: {
  templateName: string
  authDescription?: string          // markdown 规则描述（新模式）
  templateRules?: { rule_id: string; description: string }[]  // 结构化规则（旧模式兜底）
  businessData: Record<string, unknown>
  nodeTitle: string
  approverName: string
  agentName: string
  result: 'approved' | 'rejected'
}): Promise<string> {
  const dataText = Object.entries(input.businessData)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join('\n')

  const rulesSection = input.authDescription
    ? `授权规则（Markdown）：\n${input.authDescription}`
    : (input.templateRules ?? []).map(r => `- ${r.rule_id}: ${r.description}`).join('\n')

  const prompt = `你是 ${input.approverName} 的流程 Agent（${input.agentName}）。
当前任务：为「${input.templateName}」流程的「${input.nodeTitle}」节点生成审批理由。

业务数据：
${dataText}

${rulesSection}

审批结果：${input.result === 'approved' ? '自动批准' : '自动拒绝'}

请用 2-4 句话简洁说明本次自动审批的依据，包括：满足了哪些条件、核实了哪些数据，以及是否存在注意事项。
输出纯文本，不要 JSON 或 markdown 标题。`

  try {
    const res = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 300,
      messages: [{ role: 'user', content: prompt }],
    })
    return (res.content[0] as { text: string }).text.trim()
  } catch {
    const condText = input.result === 'approved'
      ? '业务数据符合自动审批条件'
      : '业务数据不符合自动审批条件'
    return `${input.agentName} 代表 ${input.approverName} 完成自动${input.result === 'approved' ? '审批' : '拒绝'}。${condText}，按照已配置的授权规则处理。`
  }
}
