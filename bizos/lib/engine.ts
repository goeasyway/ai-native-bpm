/**
 * lib/engine.ts
 * 流程执行引擎：状态机 + Agent 自动审批 + 偏差追踪
 */

import { db } from './db'
import type { PoolClient } from 'pg'
import type { EventType, ActorType } from './types'
import { evaluateAgentAuth, generateAgentReasoning } from './agent-engine'

// ═══ 事件写入 ═══

export async function recordEvent(
  c: PoolClient,
  processId: string,
  type: EventType,
  payload: Record<string, unknown> = {},
  actorType: ActorType = 'system',
  actorId?: string
): Promise<void> {
  await c.query(
    `INSERT INTO process_events (process_id, event_type, payload, actor_type, actor_id)
     VALUES ($1,$2,$3,$4,$5)`,
    [processId, type, JSON.stringify(payload), actorType, actorId ?? null]
  )
}

// ═══ 偏差记录 ═══

async function recordDeviation(
  c: PoolClient,
  processId: string,
  type: string,
  description: string,
  nodeId?: string,
  initiatedBy?: string
): Promise<void> {
  const { rows: [p] } = await c.query(
    `SELECT template_id, template_version FROM processes WHERE id=$1`, [processId]
  )
  if (!p) return
  await c.query(
    `INSERT INTO process_deviations
      (process_id, template_id, template_version, deviation_type, description, node_id, initiated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [processId, p.template_id, p.template_version, type, description, nodeId ?? null, initiatedBy ?? null]
  )
}

// ═══ 审批人解析（COMMON-002：不在岗转代理人）═══

export async function resolveAssignee(
  c: PoolClient,
  role: string,
  initiatorId: string
): Promise<{ id: string | null; note: string }> {
  let sql: string; let params: unknown[]

  switch (role) {
    case 'direct_manager':
      sql = `SELECT m.* FROM users u JOIN users m ON m.id = u.manager_id WHERE u.id=$1`
      params = [initiatorId]
      break
    case 'department_director':
      sql = `SELECT * FROM users WHERE role='director'
             AND department=(SELECT department FROM users WHERE id=$1) LIMIT 1`
      params = [initiatorId]
      break
    default:
      sql = `SELECT * FROM users WHERE role=$1 LIMIT 1`
      params = [role]
  }

  const { rows } = await c.query(sql, params)
  if (!rows.length) return { id: null, note: `未找到角色 ${role}` }

  const person = rows[0]

  // 职责分离：申请人即为该角色，上移一级
  if (person.id === initiatorId && person.manager_id) {
    const { rows: up } = await c.query(`SELECT * FROM users WHERE id=$1`, [person.manager_id])
    if (up.length) return { id: up[0].id, note: `按职责分离规则转交 ${up[0].name}` }
  }

  // 不在岗转代理
  if (person.on_leave && person.delegate_id) {
    const { rows: d } = await c.query(`SELECT * FROM users WHERE id=$1`, [person.delegate_id])
    if (d.length) return { id: d[0].id, note: `${person.name} 休假，转代理人 ${d[0].name}` }
  }

  return { id: person.id, note: '' }
}

// ═══ 核心推进 ═══

/**
 * 从当前位置往下推进，处理 auto/notify 节点，遇到 approval 停下。
 * 若 approval 节点的审批人有 Agent 且满足自动审批条件，Agent 直接处理并继续推进。
 */
export async function advance(processId: string): Promise<void> {
  const c = await db.connect()
  try {
    await c.query('BEGIN')
    await _advance(c, processId)
    await c.query('COMMIT')
  } catch (e) {
    await c.query('ROLLBACK'); throw e
  } finally { c.release() }
}

async function _advance(c: PoolClient, processId: string): Promise<void> {
  const { rows: [proc] } = await c.query(
    `SELECT * FROM processes WHERE id=$1 FOR UPDATE`, [processId]
  )
  if (!proc) throw new Error('流程不存在')
  if (['done', 'rejected', 'archived', 'cancelled'].includes(proc.status)) return

  for (;;) {
    const { rows: [next] } = await c.query(
      `SELECT * FROM process_nodes
       WHERE process_id=$1 AND status='pending'
       ORDER BY seq LIMIT 1`,
      [processId]
    )

    // 没有待处理节点 → 流程完成
    if (!next) {
      await c.query(
        `UPDATE processes SET status='done', completed_at=NOW() WHERE id=$1`, [processId]
      )
      await recordEvent(c, processId, 'ProcessApproved', {})
      await _archive(c, processId)
      break
    }

    // approval 节点：解析审批人，然后检查 Agent
    if (next.kind === 'approval') {
      const { id: assigneeId, note } = await resolveAssignee(c, next.assignee_role, proc.initiated_by)

      await c.query(
        `UPDATE process_nodes
         SET status='active', assignee_id=$2, started_at=NOW()
         WHERE id=$1`,
        [next.id, assigneeId]
      )
      await c.query(
        `UPDATE processes SET status='waiting', current_seq=$2 WHERE id=$1`,
        [processId, next.seq]
      )
      await recordEvent(c, processId, 'NodeActivated', {
        seq: next.seq, title: next.title, assignee_id: assigneeId, note,
      })

      // 检查 Agent
      if (assigneeId) {
        const eval_ = await evaluateAgentAuth(c, processId, next.id, assigneeId)
        if (eval_.canAuto) {
          await _agentApprove(c, processId, next, assigneeId, eval_, proc)
          continue   // Agent 处理完，继续推进下一个节点
        }
      }
      break   // 等待人工
    }

    // auto / notify：直接完成，继续
    await c.query(
      `UPDATE process_nodes SET status='done', started_at=NOW(), done_at=NOW() WHERE id=$1`,
      [next.id]
    )
    await c.query(
      `UPDATE processes SET status='running', current_seq=$2 WHERE id=$1`,
      [processId, next.seq]
    )
    await recordEvent(c, processId, 'NodeCompleted', {
      seq: next.seq, title: next.title, kind: next.kind,
    })
  }
}

// Agent 自动审批
async function _agentApprove(
  c: PoolClient,
  processId: string,
  node: Record<string, unknown>,
  approverId: string,
  eval_: { agentId?: string; authId?: string; configVersion?: number; authDescription?: string },
  proc: Record<string, unknown>
): Promise<void> {
  // 加载模板规则信息（用于生成理由）
  const { rows: [tv] } = await c.query(
    `SELECT tv.name, tv.rules FROM template_versions tv
     WHERE tv.template_id=$1 AND tv.version=$2`,
    [proc.template_id, proc.template_version]
  )

  const { rows: [agentRow] } = await c.query(
    `SELECT pa.name, u.name AS owner_name
     FROM process_agents pa JOIN users u ON u.id=pa.owner_id
     WHERE pa.id=$1`, [eval_.agentId]
  )
  const { rows: [approver] } = await c.query(
    `SELECT name FROM users WHERE id=$1`, [approverId]
  )

  const reasoning = await generateAgentReasoning({
    templateName: tv?.name ?? '流程',
    authDescription: eval_.authDescription,
    templateRules: (tv?.rules ?? []) as { rule_id: string; description: string }[],
    businessData: proc.business_data as Record<string, unknown>,
    nodeTitle: node.title as string,
    approverName: approver?.name ?? '审批人',
    agentName: agentRow?.name ?? 'Agent',
    result: 'approved',
  })

  // 写入审批记录
  await c.query(
    `INSERT INTO approval_records
      (process_id, node_id, approver_id, executor_type, result, reasoning,
       business_data_snapshot, agent_id, agent_config_version, template_version, model_id)
     VALUES ($1,$2,$3,'AGENT','approved',$4,$5,$6,$7,$8,'claude-sonnet-4-6')`,
    [
      processId, node.id, approverId, reasoning,
      JSON.stringify(proc.business_data), eval_.agentId ?? null,
      eval_.configVersion ?? null, proc.template_version,
    ]
  )

  // 完成节点
  await c.query(
    `UPDATE process_nodes
     SET status='done', outcome='approved', executed_by_agent=true,
         acted_by=$2, acted_at=NOW(), done_at=NOW()
     WHERE id=$1`,
    [node.id, approverId]
  )

  await recordEvent(c, processId, 'AgentApproved', {
    seq: node.seq, title: node.title,
    agent_id: eval_.agentId, approver_id: approverId,
  }, 'agent', approverId)
}

// ═══ 归档 ═══

async function _archive(c: PoolClient, processId: string): Promise<void> {
  await c.query(
    `UPDATE processes SET status='archived' WHERE id=$1`, [processId]
  )
  await recordEvent(c, processId, 'ProcessArchived', {})
}

// ═══ 人工审批 ═══

export async function act(
  processId: string,
  nodeId: string,
  userId: string,
  action: 'approved' | 'rejected',
  comment?: string
): Promise<void> {
  const c = await db.connect()
  try {
    await c.query('BEGIN')

    const { rows: [node] } = await c.query(
      `SELECT * FROM process_nodes WHERE id=$1 AND process_id=$2 FOR UPDATE`,
      [nodeId, processId]
    )
    if (!node) throw new Error('节点不存在')
    if (node.status !== 'active') throw new Error('该节点当前不可操作')
    if (node.assignee_id && node.assignee_id !== userId) throw new Error('你不是该节点的审批人')

    const { rows: [proc] } = await c.query(
      `SELECT * FROM processes WHERE id=$1`, [processId]
    )

    // 写审批记录
    const reasoning = comment || (action === 'approved' ? '人工审批通过' : '人工审批拒绝')
    await c.query(
      `INSERT INTO approval_records
        (process_id, node_id, approver_id, executor_type, result, reasoning, comment,
         business_data_snapshot, template_version)
       VALUES ($1,$2,$3,'HUMAN',$4,$5,$6,$7,$8)`,
      [
        processId, nodeId, userId, action, reasoning, comment ?? null,
        JSON.stringify(proc.business_data), proc.template_version,
      ]
    )

    await c.query(
      `UPDATE process_nodes
       SET status=$2, outcome=$3, acted_by=$4, acted_at=NOW(), done_at=NOW(), comment=$5
       WHERE id=$1`,
      [nodeId, action === 'approved' ? 'done' : 'rejected', action, userId, comment ?? null]
    )

    await recordEvent(
      c, processId,
      action === 'approved' ? 'NodeCompleted' : 'ProcessRejected',
      { seq: node.seq, title: node.title, comment },
      'human', userId
    )

    if (action === 'rejected') {
      await c.query(
        `UPDATE processes SET status='rejected', completed_at=NOW() WHERE id=$1`, [processId]
      )
      await c.query(
        `UPDATE process_nodes SET status='skipped', skip_reason='前序节点被拒绝'
         WHERE process_id=$1 AND status='pending'`,
        [processId]
      )
      await _archive(c, processId)
    }

    await c.query('COMMIT')
  } catch (e) {
    await c.query('ROLLBACK'); throw e
  } finally { c.release() }

  if (action === 'approved') await advance(processId)
}

// ═══ 取消流程 ═══

export async function cancelProcess(processId: string, userId: string): Promise<void> {
  const c = await db.connect()
  try {
    await c.query('BEGIN')

    const { rows: [p] } = await c.query(
      `SELECT status FROM processes WHERE id=$1 FOR UPDATE`, [processId]
    )
    if (!p) throw new Error('流程不存在')
    if (['done', 'rejected', 'archived', 'cancelled'].includes(p.status)) {
      throw new Error('该流程已结束，无法取消')
    }

    await c.query(
      `UPDATE processes SET status='cancelled', completed_at=NOW() WHERE id=$1`, [processId]
    )
    await c.query(
      `UPDATE process_nodes SET status='skipped', skip_reason='流程被取消'
       WHERE process_id=$1 AND status IN ('pending','active')`,
      [processId]
    )
    await recordEvent(c, processId, 'ProcessCancelled', {}, 'human', userId)

    await c.query('COMMIT')
  } catch (e) {
    await c.query('ROLLBACK'); throw e
  } finally { c.release() }
}

// ═══ 追加节点（运行中偏差）═══

export async function addNode(
  processId: string,
  afterSeq: number,
  node: { kind: 'approval' | 'notify'; title: string; assignee_role?: string; reason: string },
  userId: string
): Promise<void> {
  const c = await db.connect()
  try {
    await c.query('BEGIN')

    const { rows: [proc] } = await c.query(
      `SELECT status FROM processes WHERE id=$1 FOR UPDATE`, [processId]
    )
    if (!proc) throw new Error('流程不存在')
    if (!['running', 'waiting'].includes(proc.status)) {
      throw new Error('该流程当前不可追加节点')
    }

    await c.query(
      `UPDATE process_nodes SET seq=seq+1000 WHERE process_id=$1 AND seq>$2`,
      [processId, afterSeq]
    )
    const { rows: [newNode] } = await c.query(
      `INSERT INTO process_nodes
        (process_id, seq, kind, title, assignee_role, is_deviation, deviation_reason, status)
       VALUES ($1,$2,$3,$4,$5,true,$6,'pending')
       RETURNING id`,
      [processId, afterSeq + 1, node.kind, node.title, node.assignee_role ?? null, node.reason]
    )
    await c.query(
      `UPDATE process_nodes SET seq=seq-999 WHERE process_id=$1 AND seq>1000`,
      [processId]
    )

    await recordDeviation(
      c, processId, 'added_node',
      `人工追加节点：${node.title}（原因：${node.reason}）`,
      newNode.id, userId
    )

    await recordEvent(c, processId, 'NodeAdded', {
      after_seq: afterSeq, title: node.title, reason: node.reason,
    }, 'human', userId)

    await c.query('COMMIT')
  } catch (e) {
    await c.query('ROLLBACK'); throw e
  } finally { c.release() }
}
