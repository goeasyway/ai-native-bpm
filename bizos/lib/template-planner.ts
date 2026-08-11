/**
 * lib/template-planner.ts
 * AI 辅助流程模板设计：生成 + 对话式修改
 */

import Anthropic from '@anthropic-ai/sdk'
import type { TemplateNodeDef, TemplateFieldDef } from './types'

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
  baseURL: process.env.ANTHROPIC_BASE_URL,
})

export interface DraftTemplate {
  name: string
  description: string
  category: string
  nodes: TemplateNodeDef[]
  fields: TemplateFieldDef[]
}

const SYSTEM_CONTEXT = `你是一个企业 BPM 流程设计专家，擅长将业务需求转化为结构化的流程模板。

可用的审批角色（assignee_role）：
- direct_manager: 直属上级
- manager: 部门主管
- director: 总监
- hr: 人力资源
- finance: 财务
- cfo: CFO
- procurement: 采购专员
- it_lead: IT负责人

节点类型（kind）：
- auto: 自动节点（系统校验，无需人工，assignee_role 为 null）
- approval: 审批节点（需要人工或 Agent 审批）
- notify: 通知节点（自动发送通知，assignee_role 为 null）

字段类型（type）：
- text: 单行文本
- number: 数字
- date: 日期
- select: 下拉选择（需提供 options 数组）
- textarea: 多行文本

条件（condition）：仅当某个字段满足条件时才包含该节点，格式 {"field":"字段名","op":"gte|lte|gt|lt|eq","value":数字}
不需要条件时设为 null。

分类（category）：leave / purchase / expense / hr / it / other`

// ═══ 初始生成 ═══

export async function generateTemplate(intent: string): Promise<DraftTemplate> {
  const prompt = `${SYSTEM_CONTEXT}

用户需求：${intent}

请根据需求生成一个完整的流程模板，以 JSON 格式返回，不要有任何额外说明：

{
  "name": "流程名称（15字以内）",
  "description": "流程说明（30字以内）",
  "category": "分类",
  "nodes": [
    {"seq":1,"kind":"...","title":"...","assignee_role":"...|null","is_mandatory":true,"condition":null}
  ],
  "fields": [
    {"name":"英文字段名","label":"中文标签","type":"...","required":true,"options":null}
  ]
}`

  const res = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1500,
    messages: [{ role: 'user', content: prompt }],
  })

  return parseTemplateJSON((res.content[0] as { text: string }).text)
}

// ═══ 对话式修改 ═══

export async function modifyTemplate(
  current: DraftTemplate,
  request: string
): Promise<{ template: DraftTemplate; summary: string }> {
  const prompt = `${SYSTEM_CONTEXT}

当前流程模板：
${JSON.stringify(current, null, 2)}

用户的修改要求：${request}

请返回修改后的完整模板 JSON，格式：
{"template":{...完整模板...},"summary":"一句话说明本次修改内容"}`

  const res = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1500,
    messages: [{ role: 'user', content: prompt }],
  })

  const text = (res.content[0] as { text: string }).text.trim()
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('AI 未返回有效 JSON')

  const parsed = JSON.parse(jsonMatch[0]) as {
    template: DraftTemplate
    summary: string
  }

  return {
    template: normalizeTemplate(parsed.template),
    summary: parsed.summary ?? '已更新模板',
  }
}

// ═══ 偏差分析 ═══

export interface DeviationStat {
  deviation_type: string
  description: string
  count: number
}

export interface NodeStat {
  title: string
  total: number
  rejections: number
  avg_hours: number | null
}

export async function analyzeTemplate(input: {
  templateName: string
  templateDescription: string
  nodes: DraftTemplate['nodes']
  totalRuns: number
  completedRuns: number
  rejectedRuns: number
  avgDurationHours: number | null
  deviations: DeviationStat[]
  nodeStats: NodeStat[]
}): Promise<string> {
  const {
    templateName, templateDescription, nodes,
    totalRuns, completedRuns, rejectedRuns, avgDurationHours,
    deviations, nodeStats,
  } = input

  const nodesText = nodes
    .map(n => `  ${n.seq}. [${n.kind}] ${n.title}${n.assignee_role ? ` (${n.assignee_role})` : ''}${n.condition ? ` 条件:${n.condition.field}${n.condition.op}${n.condition.value}` : ''}`)
    .join('\n')

  const devText = deviations.length
    ? deviations.map(d => `  - ${d.deviation_type}: "${d.description}" × ${d.count}次`).join('\n')
    : '  无偏差记录'

  const nodeStatText = nodeStats.length
    ? nodeStats.map(n =>
        `  - ${n.title}: 审批${n.total}次, 拒绝${n.rejections}次${n.avg_hours != null ? `, 平均耗时${n.avg_hours.toFixed(1)}h` : ''}`
      ).join('\n')
    : '  无节点执行数据'

  const prompt = `你是一个企业 BPM 流程优化专家，请分析以下流程模板的运行数据，给出改进建议。

模板：${templateName}
说明：${templateDescription}

当前节点：
${nodesText}

运行统计：
  总运行次数：${totalRuns}
  已完成：${completedRuns}（拒绝${rejectedRuns}次）
  平均完成时长：${avgDurationHours != null ? avgDurationHours.toFixed(1) + 'h' : '暂无数据'}

偏差记录（实际执行与模板的差异）：
${devText}

各节点执行情况：
${nodeStatText}

请用 Markdown 格式输出分析报告，包含：
1. **执行效率分析**：整体运转情况评估
2. **偏差规律**：哪些节点最常被修改、添加或跳过，背后可能的原因
3. **改进建议**：基于数据提出 2-4 条具体的模板优化方向

要求：简洁专业，每条建议对应具体的节点或字段，可供 Owner 直接参考。`

  try {
    const res = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 800,
      messages: [{ role: 'user', content: prompt }],
    })
    return (res.content[0] as { text: string }).text.trim()
  } catch {
    return '**暂时无法生成分析**\n\n请稍后重试，或根据偏差记录手动评估模板改进方向。'
  }
}

// ═══ 内部工具 ═══

function parseTemplateJSON(text: string): DraftTemplate {
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('AI 未返回有效的模板结构')
  return normalizeTemplate(JSON.parse(jsonMatch[0]) as DraftTemplate)
}

function normalizeTemplate(data: DraftTemplate): DraftTemplate {
  return {
    ...data,
    nodes: (data.nodes ?? []).map(n => ({
      ...n,
      assignee_role: n.assignee_role === 'null' ? null : (n.assignee_role ?? null),
      condition: n.condition ?? null,
      is_mandatory: n.is_mandatory ?? true,
    })),
    fields: (data.fields ?? []).map(f => ({
      ...f,
      options: (f as TemplateFieldDef & { options?: string[] | null }).options ?? undefined,
      min: (f as TemplateFieldDef & { min?: number | null }).min ?? undefined,
    })),
  }
}
