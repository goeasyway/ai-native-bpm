import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { analyzeTemplate } from '@/lib/template-planner'

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const { rows: [tpl] } = await db.query(
      `SELECT t.*, tv.nodes, tv.name AS version_name, tv.description AS version_desc
       FROM process_templates t
       JOIN template_versions tv ON tv.template_id=t.id AND tv.version=t.current_version
       WHERE t.id=$1 AND t.status='published'`,
      [id]
    )
    if (!tpl) {
      return NextResponse.json({ error: '模板不存在或未发布' }, { status: 404 })
    }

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
         WHERE p.template_id=$1
         GROUP BY pn.title`,
        [id]
      ),
    ])

    const stats = statsRows.rows[0]

    const analysis = await analyzeTemplate({
      templateName:      tpl.version_name ?? tpl.name,
      templateDescription: tpl.version_desc ?? tpl.description ?? '',
      nodes:             tpl.nodes ?? [],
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

    return NextResponse.json({ analysis })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
