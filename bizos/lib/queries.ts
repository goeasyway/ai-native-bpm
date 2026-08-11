/**
 * lib/queries.ts
 * RSC 数据查询
 */
import { db } from './db'
import type {
  Process, ProcessNode, ProcessTemplate, TemplateVersion,
  ApprovalRecord, ProcessEvent, ProcessDeviation, ProcessAgent, AgentAuthorization, User,
} from './types'

// ═══ 模板 ═══

export async function listTemplates(statusFilter?: string): Promise<
  (ProcessTemplate & { owner_name: string })[]
> {
  const where = statusFilter ? `WHERE t.status=$1` : `WHERE t.status='published'`
  const params = statusFilter ? [statusFilter] : []
  const { rows } = await db.query(
    `SELECT t.*, u.name AS owner_name
     FROM process_templates t JOIN users u ON u.id=t.owner_id
     ${where}
     ORDER BY t.updated_at DESC`,
    params
  )
  return rows as (ProcessTemplate & { owner_name: string })[]
}

export async function getTemplateWithVersion(
  templateId: string, version?: number
): Promise<(ProcessTemplate & { version_data: TemplateVersion; owner_name: string }) | null> {
  const { rows: [tpl] } = await db.query(
    `SELECT t.*, u.name AS owner_name FROM process_templates t
     JOIN users u ON u.id=t.owner_id WHERE t.id=$1`,
    [templateId]
  )
  if (!tpl) return null

  const ver = version ?? tpl.current_version
  const { rows: [tv] } = await db.query(
    `SELECT * FROM template_versions WHERE template_id=$1 AND version=$2`,
    [templateId, ver]
  )
  if (!tv) return null

  return { ...tpl, version_data: tv as TemplateVersion, owner_name: tpl.owner_name }
}

// ═══ 流程列表 ═══

export async function listProcesses(limit = 50): Promise<
  (Process & { initiator_name: string; template_name: string })[]
> {
  const { rows } = await db.query(
    `SELECT p.*, u.name AS initiator_name, t.name AS template_name, t.category AS template_category
     FROM processes p
     JOIN users u ON u.id=p.initiated_by
     JOIN process_templates t ON t.id=p.template_id
     ORDER BY p.created_at DESC LIMIT $1`,
    [limit]
  )
  return rows as (Process & { initiator_name: string; template_name: string })[]
}

export async function listMyProcesses(userId: string, limit = 20): Promise<
  (Process & { initiator_name: string; template_name: string })[]
> {
  const { rows } = await db.query(
    `SELECT p.*, u.name AS initiator_name, t.name AS template_name, t.category AS template_category
     FROM processes p
     JOIN users u ON u.id=p.initiated_by
     JOIN process_templates t ON t.id=p.template_id
     WHERE p.initiated_by=$1
     ORDER BY p.created_at DESC LIMIT $2`,
    [userId, limit]
  )
  return rows as (Process & { initiator_name: string; template_name: string })[]
}

export async function listPendingTasks(user: User): Promise<
  (Process & { node_id: string; node_title: string; template_name: string })[]
> {
  const { rows } = await db.query(
    `SELECT p.*, t.name AS template_name,
            n.id AS node_id, n.title AS node_title
     FROM processes p
     JOIN process_templates t ON t.id=p.template_id
     JOIN process_nodes n ON n.process_id=p.id
     WHERE n.status='active'
       AND n.executed_by_agent=false
       AND (n.assignee_id=$1 OR (n.assignee_id IS NULL AND n.assignee_role=$2))
     ORDER BY p.created_at DESC`,
    [user.id, user.role]
  )
  return rows as (Process & { node_id: string; node_title: string; template_name: string })[]
}

// ═══ 流程详情 ═══

export interface ProcessDetail {
  process: Process & { initiator_name: string; template_name: string }
  nodes: (ProcessNode & { assignee_name?: string; acted_by_name?: string })[]
  approvalRecords: (ApprovalRecord & { approver_name: string; node_title: string })[]
  deviations: ProcessDeviation[]
  events: (ProcessEvent & { actor_name?: string })[]
}

export async function getProcessDetail(id: string): Promise<ProcessDetail | null> {
  const { rows: procRows } = await db.query(
    `SELECT p.*, u.name AS initiator_name, t.name AS template_name, t.category AS template_category
     FROM processes p
     JOIN users u ON u.id=p.initiated_by
     JOIN process_templates t ON t.id=p.template_id
     WHERE p.id=$1`,
    [id]
  )
  if (!procRows.length) return null

  const [nodes, records, deviations, events] = await Promise.all([
    db.query(
      `SELECT n.*, a.name AS assignee_name, b.name AS acted_by_name
       FROM process_nodes n
       LEFT JOIN users a ON a.id=n.assignee_id
       LEFT JOIN users b ON b.id=n.acted_by
       WHERE n.process_id=$1 ORDER BY n.seq`,
      [id]
    ),
    db.query(
      `SELECT ar.*, u.name AS approver_name, pn.title AS node_title
       FROM approval_records ar
       JOIN users u ON u.id=ar.approver_id
       JOIN process_nodes pn ON pn.id=ar.node_id
       WHERE ar.process_id=$1 ORDER BY ar.created_at`,
      [id]
    ),
    db.query(
      `SELECT * FROM process_deviations WHERE process_id=$1 ORDER BY created_at`,
      [id]
    ),
    db.query(
      `SELECT e.*, u.name AS actor_name FROM process_events e
       LEFT JOIN users u ON u.id=e.actor_id
       WHERE e.process_id=$1 ORDER BY e.id DESC LIMIT 100`,
      [id]
    ),
  ])

  return {
    process: procRows[0] as ProcessDetail['process'],
    nodes: nodes.rows as ProcessDetail['nodes'],
    approvalRecords: records.rows as ProcessDetail['approvalRecords'],
    deviations: deviations.rows as ProcessDeviation[],
    events: events.rows as ProcessDetail['events'],
  }
}

// ═══ 模板统计（给 Owner 看）═══

export interface TemplateStats {
  total_runs: number
  avg_duration_hours: number | null
  deviation_count: number
  deviation_types: { type: string; count: number }[]
  agent_auto_count: number
}

export async function getTemplateStats(templateId: string): Promise<TemplateStats> {
  const [runs, devs, agentCnt] = await Promise.all([
    db.query(
      `SELECT COUNT(*) AS n,
              AVG(EXTRACT(EPOCH FROM (completed_at - created_at))/3600) AS avg_hours
       FROM processes WHERE template_id=$1 AND status IN ('done','rejected','archived')`,
      [templateId]
    ),
    db.query(
      `SELECT deviation_type AS type, COUNT(*) AS count
       FROM process_deviations WHERE template_id=$1
       GROUP BY deviation_type ORDER BY count DESC`,
      [templateId]
    ),
    db.query(
      `SELECT COUNT(*) AS n FROM approval_records ar
       JOIN processes p ON p.id=ar.process_id
       WHERE p.template_id=$1 AND ar.executor_type='AGENT'`,
      [templateId]
    ),
  ])

  return {
    total_runs: Number(runs.rows[0]?.n ?? 0),
    avg_duration_hours: runs.rows[0]?.avg_hours ? Number(Number(runs.rows[0].avg_hours).toFixed(1)) : null,
    deviation_count: devs.rows.reduce((s, r) => s + Number(r.count), 0),
    deviation_types: devs.rows.map(r => ({ type: r.type, count: Number(r.count) })),
    agent_auto_count: Number(agentCnt.rows[0]?.n ?? 0),
  }
}

// ═══ Agent 配置 ═══

export async function getMyAgent(userId: string): Promise<
  (ProcessAgent & { authorizations: AgentAuthorization[] }) | null
> {
  const { rows: [agent] } = await db.query(
    `SELECT pa.*, u.name AS owner_name FROM process_agents pa
     JOIN users u ON u.id=pa.owner_id WHERE pa.owner_id=$1`,
    [userId]
  )
  if (!agent) return null

  const { rows: auths } = await db.query(
    `SELECT aa.*, t.name AS template_name
     FROM agent_authorizations aa JOIN process_templates t ON t.id=aa.template_id
     WHERE aa.agent_id=$1`,
    [agent.id]
  )
  return { ...agent, authorizations: auths as AgentAuthorization[] }
}

// ═══ 模板草稿管理 ═══

export async function listMyDraftTemplates(userId: string): Promise<
  (ProcessTemplate & { owner_name: string })[]
> {
  const { rows } = await db.query(
    `SELECT t.*, u.name AS owner_name
     FROM process_templates t JOIN users u ON u.id=t.owner_id
     WHERE t.owner_id=$1 AND t.status NOT IN ('published','archived')
     ORDER BY t.updated_at DESC`,
    [userId]
  )
  return rows as (ProcessTemplate & { owner_name: string })[]
}

export async function listPendingReviewTemplates(): Promise<
  (ProcessTemplate & { owner_name: string; review_kind: 'new' | 'revision' })[]
> {
  const { rows } = await db.query(
    `SELECT t.*, u.name AS owner_name,
            CASE WHEN t.status='pending_review' THEN 'new' ELSE 'revision' END AS review_kind
     FROM process_templates t JOIN users u ON u.id=t.owner_id
     WHERE t.status='pending_review' OR t.has_pending_version=true
     ORDER BY t.updated_at ASC`
  )
  return rows as (ProcessTemplate & { owner_name: string; review_kind: 'new' | 'revision' })[]
}

export async function getTemplateDraft(id: string): Promise<
  (ProcessTemplate & { owner_name: string; version_data: TemplateVersion | null }) | null
> {
  const { rows: [tpl] } = await db.query(
    `SELECT t.*, u.name AS owner_name FROM process_templates t
     JOIN users u ON u.id=t.owner_id WHERE t.id=$1`,
    [id]
  )
  if (!tpl) return null

  // 加载最新版本（草稿）
  const { rows: [tv] } = await db.query(
    `SELECT * FROM template_versions WHERE template_id=$1
     ORDER BY version DESC LIMIT 1`,
    [id]
  )
  return { ...tpl, version_data: tv ?? null }
}

export async function listAllUsers(): Promise<User[]> {
  const { rows } = await db.query(
    `SELECT * FROM users ORDER BY name`
  )
  return rows as User[]
}

// ═══ Agent 审批历史 ═══

export interface AgentApprovalItem {
  id: string
  process_id: string
  process_serial_no: string
  process_title: string
  template_name: string
  node_title: string
  result: string
  reasoning: string
  executor_type: string
  created_at: string
}

export async function listAgentApprovals(agentId: string, limit = 30): Promise<AgentApprovalItem[]> {
  const { rows } = await db.query(
    `SELECT ar.id, ar.process_id, ar.result, ar.reasoning, ar.executor_type, ar.created_at,
            p.serial_no AS process_serial_no, p.title AS process_title,
            t.name AS template_name, pn.title AS node_title
     FROM approval_records ar
     JOIN processes p  ON p.id  = ar.process_id
     JOIN process_templates t ON t.id = p.template_id
     JOIN process_nodes pn ON pn.id = ar.node_id
     WHERE ar.agent_id = $1
     ORDER BY ar.created_at DESC
     LIMIT $2`,
    [agentId, limit]
  )
  return rows as AgentApprovalItem[]
}
