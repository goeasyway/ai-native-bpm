/**
 * lib/template-engine.ts
 * 模板管理：创建、发布、实例化
 */

import { db } from './db'
import type { PoolClient } from 'pg'
import type { TemplateNodeDef, TemplateFieldDef, TemplateRuleRef } from './types'
import { recordEvent } from './engine'

// ═══ 条件求值 ═══

export function evalCondition(
  cond: { field: string; op: string; value: unknown } | null,
  data: Record<string, unknown>
): boolean {
  if (!cond) return true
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
  return true
}

// ═══ 创建模板 ═══

export async function createTemplate(input: {
  name: string
  description?: string
  category: string
  owner_id: string
  nodes: TemplateNodeDef[]
  fields: TemplateFieldDef[]
  rules?: TemplateRuleRef[]
  change_note?: string
}): Promise<string> {
  const c = await db.connect()
  try {
    await c.query('BEGIN')

    const { rows: [tpl] } = await c.query(
      `INSERT INTO process_templates (name, description, category, owner_id, current_version, status)
       VALUES ($1,$2,$3,$4,0,'draft') RETURNING id`,
      [input.name, input.description ?? null, input.category, input.owner_id]
    )

    await c.query('COMMIT')
    return tpl.id
  } catch (e) {
    await c.query('ROLLBACK'); throw e
  } finally { c.release() }
}

// ═══ 保存草稿版本 ═══

export async function saveDraftVersion(
  templateId: string,
  input: {
    name: string
    description?: string
    nodes: TemplateNodeDef[]
    fields: TemplateFieldDef[]
    rules?: TemplateRuleRef[]
    change_note?: string
  },
  userId: string
): Promise<void> {
  const c = await db.connect()
  try {
    await c.query('BEGIN')

    const { rows: [tpl] } = await c.query(
      `SELECT * FROM process_templates WHERE id=$1 FOR UPDATE`, [templateId]
    )
    if (!tpl) throw new Error('模板不存在')

    const nextVersion = tpl.current_version + 1

    await c.query(
      `INSERT INTO template_versions
        (template_id, version, name, description, nodes, fields, rules, change_note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (template_id, version) DO UPDATE SET
         name=EXCLUDED.name, description=EXCLUDED.description,
         nodes=EXCLUDED.nodes, fields=EXCLUDED.fields,
         rules=EXCLUDED.rules, change_note=EXCLUDED.change_note`,
      [
        templateId, nextVersion, input.name, input.description ?? null,
        JSON.stringify(input.nodes), JSON.stringify(input.fields),
        JSON.stringify(input.rules ?? []), input.change_note ?? null,
      ]
    )

    await c.query('COMMIT')
  } catch (e) {
    await c.query('ROLLBACK'); throw e
  } finally { c.release() }
}

// ═══ 发布新版本 ═══

export async function publishTemplate(
  templateId: string,
  input: {
    name: string
    description?: string
    nodes: TemplateNodeDef[]
    fields: TemplateFieldDef[]
    rules?: TemplateRuleRef[]
    change_note?: string
  },
  userId: string
): Promise<number> {
  const c = await db.connect()
  try {
    await c.query('BEGIN')

    const { rows: [tpl] } = await c.query(
      `SELECT * FROM process_templates WHERE id=$1 FOR UPDATE`, [templateId]
    )
    if (!tpl) throw new Error('模板不存在')

    const newVersion = tpl.current_version + 1

    await c.query(
      `INSERT INTO template_versions
        (template_id, version, name, description, nodes, fields, rules, change_note, published_at, published_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW(),$9)
       ON CONFLICT (template_id, version) DO UPDATE SET
         name=EXCLUDED.name, description=EXCLUDED.description,
         nodes=EXCLUDED.nodes, fields=EXCLUDED.fields, rules=EXCLUDED.rules,
         change_note=EXCLUDED.change_note, published_at=NOW(), published_by=EXCLUDED.published_by`,
      [
        templateId, newVersion, input.name, input.description ?? null,
        JSON.stringify(input.nodes), JSON.stringify(input.fields),
        JSON.stringify(input.rules ?? []), input.change_note ?? null, userId,
      ]
    )

    await c.query(
      `UPDATE process_templates SET current_version=$2, status='published' WHERE id=$1`,
      [templateId, newVersion]
    )

    await c.query('COMMIT')
    return newVersion
  } catch (e) {
    await c.query('ROLLBACK'); throw e
  } finally { c.release() }
}

// ═══ 从模板实例化流程 ═══

export async function instantiateProcess(input: {
  templateId: string
  businessData: Record<string, unknown>
  initiatedBy: string
}): Promise<string> {
  const c = await db.connect()
  try {
    await c.query('BEGIN')

    // 加载已发布的模板版本
    const { rows: [tpl] } = await c.query(
      `SELECT t.*, tv.nodes, tv.fields, tv.name AS version_name
       FROM process_templates t
       JOIN template_versions tv ON tv.template_id=t.id AND tv.version=t.current_version
       WHERE t.id=$1 AND t.status='published'`,
      [input.templateId]
    )
    if (!tpl) throw new Error('模板未发布或不存在')

    const nodes: TemplateNodeDef[] = tpl.nodes
    const serialNo = await generateSerial(c, tpl.category)

    // 根据业务数据过滤节点（求值条件）
    const activeNodes = nodes.filter(n => evalCondition(n.condition, input.businessData))

    // 生成标题
    const titleField = buildTitle(tpl.name, input.businessData)

    // 创建流程实例
    const { rows: [proc] } = await c.query(
      `INSERT INTO processes
        (serial_no, template_id, template_version, title, business_data, status, initiated_by)
       VALUES ($1,$2,$3,$4,$5,'running',$6)
       RETURNING id`,
      [
        serialNo, input.templateId, tpl.current_version,
        titleField, JSON.stringify(input.businessData), input.initiatedBy,
      ]
    )
    const processId = proc.id

    // 插入节点
    for (const n of activeNodes) {
      await c.query(
        `INSERT INTO process_nodes
          (process_id, template_node_seq, seq, kind, title, assignee_role, is_mandatory, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'pending')`,
        [processId, n.seq, n.seq, n.kind, n.title, n.assignee_role ?? null, n.is_mandatory]
      )
    }

    await recordEvent(c, processId, 'ProcessCreated', {
      template_id: input.templateId,
      template_version: tpl.current_version,
      node_count: activeNodes.length,
    }, 'human', input.initiatedBy)

    await c.query('COMMIT')
    return processId
  } catch (e) {
    await c.query('ROLLBACK'); throw e
  } finally { c.release() }
}

// ═══ 小工具 ═══

function buildTitle(templateName: string, data: Record<string, unknown>): string {
  const who = (data.applicant_name as string) ?? ''
  const type = (data.leave_type as string) ?? (data.item_name as string) ?? ''
  const days = data.days ? `${data.days}天` : ''
  const amount = data.amount ? `¥${Number(data.amount).toLocaleString()}` : ''
  const detail = [type, days, amount].filter(Boolean).join(' ')
  return [who, templateName, detail].filter(Boolean).join(' · ')
}

async function generateSerial(c: PoolClient, category: string): Promise<string> {
  const { rows: [r] } = await c.query(`SELECT next_serial($1) AS s`, [category])
  return r.s as string
}
