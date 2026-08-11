/**
 * BizOS Core MVP v2 — 共享类型
 * 模板约束 + Agent 审批 + 偏差追踪
 */

// ═══ 枚举 ═══

export type ProcessStatus =
  | 'running' | 'waiting' | 'done' | 'rejected' | 'archived' | 'cancelled'

export type NodeKind   = 'auto' | 'approval' | 'notify'
export type NodeStatus = 'pending' | 'active' | 'done' | 'rejected' | 'skipped'

export type ExecutorType =
  | 'HUMAN'
  | 'AGENT'
  | 'AGENT_CONFIRMED_BY_HUMAN'

export type ActorType = 'human' | 'agent' | 'system'

export type EventType =
  | 'ProcessCreated'  | 'ProcessApproved' | 'ProcessRejected'
  | 'ProcessArchived' | 'ProcessCancelled'
  | 'NodeActivated'   | 'NodeCompleted'   | 'NodeSkipped'
  | 'NodeAdded'       | 'AgentApproved'   | 'AgentTransferred'

export type DeviationType =
  | 'added_node' | 'removed_node' | 'changed_approver'
  | 'transferred' | 'returned'

export type TemplateStatus = 'draft' | 'pending_review' | 'published' | 'rejected' | 'archived'
export type AgentMode      = 'suggest' | 'auto' | 'disabled'

// ═══ 用户 ═══

export interface User {
  id: string
  name: string
  email: string
  role: string
  department?: string
  manager_id?: string
  on_leave: boolean
  delegate_id?: string
}

// ═══ 模板节点定义（存在 template_versions.nodes 里）═══

export interface TemplateNodeCondition {
  field: string
  op: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in'
  value: unknown
}

export interface TemplateNodeDef {
  seq: number
  kind: NodeKind
  title: string
  assignee_role: string | null
  is_mandatory: boolean
  condition: TemplateNodeCondition | null   // null = 始终包含
}

// ═══ 模板字段定义 ═══

export interface TemplateFieldDef {
  name: string
  label: string
  type: 'text' | 'number' | 'date' | 'select' | 'textarea'
  required: boolean
  options?: string[]     // select 类型的选项
  min?: number
}

// ═══ 模板规则引用 ═══

export interface TemplateRuleRef {
  rule_id: string
  description: string
  mandatory: boolean
}

// ═══ 流程模板 ═══

export interface ProcessTemplate {
  id: string
  name: string
  description?: string
  category: string
  owner_id: string
  current_version: number
  status: TemplateStatus
  has_pending_version: boolean
  review_comment?: string | null
  created_at: string
  updated_at: string
  owner_name?: string
}

// ═══ 模板版本快照 ═══

export interface TemplateVersion {
  id: string
  template_id: string
  version: number
  name: string
  description?: string
  nodes: TemplateNodeDef[]
  fields: TemplateFieldDef[]
  rules: TemplateRuleRef[]
  change_note?: string
  published_at?: string
  published_by?: string
}

// ═══ 流程实例 ═══

export interface Process {
  id: string
  serial_no: string
  template_id: string
  template_version: number
  title: string
  business_data: Record<string, unknown>
  status: ProcessStatus
  current_seq: number
  initiated_by: string
  created_at: string
  updated_at: string
  completed_at?: string
  // 关联查询
  initiator_name?: string
  template_name?: string
  template_category?: string
}

// ═══ 流程节点 ═══

export interface ProcessNode {
  id: string
  process_id: string
  template_node_seq?: number | null
  seq: number
  kind: NodeKind
  title: string
  assignee_role?: string
  assignee_id?: string
  is_mandatory: boolean
  is_deviation: boolean
  deviation_reason?: string
  status: NodeStatus
  outcome?: string
  acted_by?: string
  executed_by_agent: boolean
  acted_at?: string
  comment?: string
  skip_reason?: string
  started_at?: string
  done_at?: string
  // 关联查询
  assignee_name?: string
  acted_by_name?: string
}

// ═══ 审批记录 ═══

export interface ApprovalRecord {
  id: string
  process_id: string
  node_id: string
  approver_id: string
  executor_type: ExecutorType
  result: 'approved' | 'rejected' | 'returned'
  reasoning: string
  comment?: string
  business_data_snapshot?: Record<string, unknown>
  rules_applied?: { rule_id: string; description: string }[]
  agent_id?: string
  agent_config_version?: number
  template_version?: number
  model_id?: string
  created_at: string
  // 关联查询
  approver_name?: string
  node_title?: string
}

// ═══ 流程偏差 ═══

export interface ProcessDeviation {
  id: string
  process_id: string
  template_id: string
  template_version: number
  deviation_type: DeviationType
  description: string
  node_id?: string
  initiated_by?: string
  created_at: string
}

// ═══ 流程 Agent ═══

export interface ProcessAgent {
  id: string
  owner_id: string
  name: string
  is_active: boolean
  mode: AgentMode
  config_version: number
  created_at: string
  updated_at: string
  owner_name?: string
}

// ═══ Agent 授权规则 ═══

export interface AgentCondition {
  field: string
  op: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in'
  value: unknown
}

export interface AgentAuthorization {
  id: string
  agent_id: string
  template_id: string
  is_active: boolean
  can_approve: boolean
  can_reject: boolean
  max_amount?: number | null
  amount_field?: string | null
  conditions: AgentCondition[]
  daily_limit?: number
  description?: string | null
  created_at: string
  // 关联查询
  template_name?: string
}

// ═══ 流程事件 ═══

export interface ProcessEvent {
  id: number
  process_id: string
  event_type: EventType
  payload: Record<string, unknown>
  actor_id?: string
  actor_type: ActorType
  created_at: string
  actor_name?: string
}
