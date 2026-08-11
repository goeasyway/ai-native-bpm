import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { currentUser } from '@/lib/auth'
import { getTemplateDraft } from '@/lib/queries'
import { analyzeTemplate } from '@/lib/template-planner'
import { TemplateCreator } from '@/components/TemplateCreator'
import { db } from '@/lib/db'
import type { DraftTemplate } from '@/lib/template-planner'

export const dynamic = 'force-dynamic'

export default async function EvolvePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [user, tpl] = await Promise.all([currentUser(), getTemplateDraft(id)])
  if (!tpl) notFound()
  if (tpl.status !== 'published') redirect(`/templates/${id}`)
  if (tpl.owner_id !== user.id) redirect(`/templates/${id}`)
  if (tpl.has_pending_version) redirect(`/templates/${id}`)  // already has a pending version

  const vd = tpl.version_data
  if (!vd) redirect(`/templates/${id}`)

  // 加载分析所需数据
  const [statsRows, devRows, nodeStatRows] = await Promise.all([
    db.query(
      `SELECT
         COUNT(*)::int AS total_runs,
         SUM(CASE WHEN status IN ('done','archived') THEN 1 ELSE 0 END)::int AS completed,
         SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END)::int AS rejected,
         ROUND(AVG(EXTRACT(EPOCH FROM (completed_at - created_at))/3600)::numeric, 1) AS avg_hours
       FROM processes WHERE template_id=$1 AND status IN ('done','rejected','archived')`,
      [id]
    ),
    db.query(
      `SELECT deviation_type, description, COUNT(*)::int AS count
       FROM process_deviations WHERE template_id=$1
       GROUP BY deviation_type, description ORDER BY count DESC`,
      [id]
    ),
    db.query(
      `SELECT pn.title,
              COUNT(ar.id)::int AS total,
              SUM(CASE WHEN ar.result='rejected' THEN 1 ELSE 0 END)::int AS rejections,
              ROUND(AVG(EXTRACT(EPOCH FROM (ar.created_at - pn.started_at))/3600)::numeric, 1) AS avg_hours
       FROM process_nodes pn
       JOIN approval_records ar ON ar.node_id=pn.id
       JOIN processes p ON p.id=pn.process_id
       WHERE p.template_id=$1 GROUP BY pn.title`,
      [id]
    ),
  ])

  const stats = statsRows.rows[0]

  // 服务端生成偏差分析（作为 AI 对话的初始上下文）
  const analysis = await analyzeTemplate({
    templateName:      vd.name,
    templateDescription: vd.description ?? '',
    nodes:             vd.nodes,
    totalRuns:         Number(stats?.total_runs ?? 0),
    completedRuns:     Number(stats?.completed ?? 0),
    rejectedRuns:      Number(stats?.rejected ?? 0),
    avgDurationHours:  stats?.avg_hours != null ? Number(stats.avg_hours) : null,
    deviations:        devRows.rows,
    nodeStats:         nodeStatRows.rows.map(r => ({
      ...r,
      avg_hours: r.avg_hours != null ? Number(r.avg_hours) : null,
    })),
  })

  const initialTemplate: DraftTemplate = {
    name:        vd.name,
    description: vd.description ?? '',
    category:    tpl.category,
    nodes:       vd.nodes,
    fields:      vd.fields,
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/templates/${id}`} className="text-xs text-slate-400 hover:text-slate-600">
          ← {tpl.name}
        </Link>
        <div className="mt-1 flex items-center gap-3">
          <h1 className="text-xl font-semibold text-slate-900">优化模板</h1>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
            当前 v{tpl.current_version} → 新版本
          </span>
        </div>
        <p className="mt-0.5 text-sm text-slate-500">
          基于偏差数据分析，AI 已给出优化建议；在对话中描述改动，确认后提交 IT Lead 审批
        </p>
      </div>

      <TemplateCreator
        initialTemplate={initialTemplate}
        initialMessages={[
          {
            role: 'ai',
            text: `已加载「${tpl.name}」当前版本（v${tpl.current_version}），以下是偏差分析：\n\n${analysis}`,
          },
          {
            role: 'system',
            text: '描述你希望做的改进，AI 将更新模板结构',
          },
        ]}
        revisionOf={id}
      />
    </div>
  )
}
