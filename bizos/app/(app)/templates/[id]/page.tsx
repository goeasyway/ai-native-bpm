import { notFound } from 'next/navigation'
import Link from 'next/link'
import { currentUser } from '@/lib/auth'
import { getTemplateDraft, getTemplateStats } from '@/lib/queries'
import { TemplateReviewPanel, TemplateSubmitPanel } from '@/components/TemplateReviewPanel'
import { TemplateEvolver } from '@/components/TemplateEvolver'

export const dynamic = 'force-dynamic'

const KIND_LABEL: Record<string, string> = { auto: '自动', approval: '审批', notify: '通知' }
const KIND_CLS: Record<string, string> = {
  auto:     'border-slate-300 bg-slate-50 text-slate-500',
  approval: 'border-amber-300 bg-amber-50 text-amber-700',
  notify:   'border-blue-300 bg-blue-50 text-blue-700',
}
const ROLE_LABEL: Record<string, string> = {
  direct_manager: '直属上级', manager: '部门主管', director: '总监',
  hr: '人力资源', finance: '财务', cfo: 'CFO',
  procurement: '采购专员', it_lead: 'IT负责人',
}
const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  draft:          { label: '草稿',    cls: 'bg-slate-100 text-slate-500' },
  pending_review: { label: '待 IT 审批', cls: 'bg-yellow-50 text-yellow-600' },
  published:      { label: '已发布',  cls: 'bg-green-50 text-green-600' },
  rejected:       { label: '已退回',  cls: 'bg-red-50 text-red-500' },
  archived:       { label: '已归档',  cls: 'bg-slate-100 text-slate-400' },
}

export default async function TemplatePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [user, tpl] = await Promise.all([
    currentUser(),
    getTemplateDraft(id),
  ])
  if (!tpl) notFound()

  const isOwner   = tpl.owner_id === user.id
  const isItLead  = user.role === 'it_lead'
  const isPublished = tpl.status === 'published'
  const canEdit   = isOwner && ['draft', 'rejected'].includes(tpl.status)

  const stats = isPublished ? await getTemplateStats(id) : null
  const vd = tpl.version_data
  const badge = STATUS_BADGE[tpl.status] ?? { label: tpl.status, cls: 'bg-slate-100 text-slate-500' }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Link href="/templates" className="text-xs text-slate-400 hover:text-slate-600">← 模板列表</Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold text-slate-900">{tpl.name}</h1>
          <span className={`rounded px-2 py-0.5 text-xs ${badge.cls}`}>
            {badge.label}{isPublished ? ` v${tpl.current_version}` : ''}
          </span>
          {isOwner && <span className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-600">Owner</span>}
        </div>
        {tpl.description && (
          <p className="mt-1 text-sm text-slate-500">{tpl.description}</p>
        )}
        <p className="mt-0.5 text-xs text-slate-400">Owner: {tpl.owner_name}</p>

        {/* Rejection notice — new template rejected */}
        {tpl.status === 'rejected' && tpl.review_comment && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            <span className="font-medium">退回意见：</span>{tpl.review_comment}
          </div>
        )}

        {/* Revision rejection notice — revision was rejected on a published template */}
        {isPublished && !tpl.has_pending_version && tpl.review_comment && (
          <div className="mt-3 rounded-lg border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm text-orange-700">
            <span className="font-medium">版本更新退回：</span>{tpl.review_comment}
          </div>
        )}

        {/* Pending revision notice */}
        {isPublished && tpl.has_pending_version && (
          <div className="mt-3 rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-2.5 text-sm text-yellow-700">
            {isItLead
              ? `新版本（v${(tpl.current_version ?? 0) + 1}）待审批`
              : `新版本（v${(tpl.current_version ?? 0) + 1}）已提交，等待 IT Lead 审批`}
          </div>
        )}
      </div>

      {/* No version data yet */}
      {!vd && (
        <div className="rounded-xl border border-dashed border-slate-200 py-16 text-center">
          <p className="text-sm text-slate-400">模板尚无内容</p>
          {canEdit && (
            <Link href={`/templates/${id}/edit`} className="mt-2 inline-block text-xs text-blue-500 hover:underline">
              去编辑
            </Link>
          )}
        </div>
      )}

      {vd && (
        <div className="grid gap-6 md:grid-cols-5">
          {/* 左：节点 + 字段 */}
          <section className="md:col-span-3 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold text-slate-500">审批节点</h2>
              <ol className="space-y-0">
                {vd.nodes.map(n => (
                  <li key={n.seq} className="flex items-start gap-3 pb-4">
                    <div className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${KIND_CLS[n.kind] ?? 'border-slate-300 bg-slate-50 text-slate-500'}`}>
                      {n.seq}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-800">{n.title}</span>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] ${KIND_CLS[n.kind] ?? ''}`}>
                          {KIND_LABEL[n.kind]}
                        </span>
                        {!n.is_mandatory && (
                          <span className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-400">可选</span>
                        )}
                        {n.assignee_role && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                            {ROLE_LABEL[n.assignee_role] ?? n.assignee_role}
                          </span>
                        )}
                      </div>
                      {n.condition && (
                        <p className="mt-0.5 text-xs text-slate-400">
                          触发条件：{n.condition.field} {n.condition.op} {String(n.condition.value)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold text-slate-500">表单字段</h2>
              <div className="grid grid-cols-2 gap-3">
                {vd.fields.map(f => (
                  <div key={f.name} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="text-xs font-medium text-slate-700">{f.label}</div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] text-slate-400">{f.type}</span>
                      {f.required && <span className="text-[10px] text-red-400">必填</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 右：操作 + 统计 */}
          <section className="md:col-span-2 space-y-4">
            {/* Owner 编辑按钮 */}
            {canEdit && (
              <Link
                href={`/templates/${id}/edit`}
                className="block rounded-xl border border-slate-200 bg-white px-5 py-4 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                继续编辑草稿
              </Link>
            )}

            {/* Owner 提交 / 状态 */}
            {isOwner && ['draft', 'rejected', 'pending_review'].includes(tpl.status) && (
              <TemplateSubmitPanel templateId={id} status={tpl.status} />
            )}

            {/* IT Lead 审批面板（新模板 or 版本更新） */}
            {isItLead && (tpl.status === 'pending_review' || tpl.has_pending_version) && (
              <TemplateReviewPanel
                templateId={id}
                title={tpl.has_pending_version ? `审批版本更新 v${(tpl.current_version ?? 0) + 1}` : undefined}
              />
            )}

            {/* 运行统计（已发布时才有） */}
            {stats && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="mb-4 text-sm font-semibold text-slate-500">运行统计</h2>
                <dl className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <dt className="text-slate-500">总运行次数</dt>
                    <dd className="font-medium text-slate-800">{stats.total_runs}</dd>
                  </div>
                  <div className="flex justify-between text-sm">
                    <dt className="text-slate-500">平均完成时长</dt>
                    <dd className="font-medium text-slate-800">
                      {stats.avg_duration_hours != null ? `${stats.avg_duration_hours}h` : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between text-sm">
                    <dt className="text-slate-500">偏差次数</dt>
                    <dd className={`font-medium ${stats.deviation_count > 0 ? 'text-orange-600' : 'text-slate-800'}`}>
                      {stats.deviation_count}
                    </dd>
                  </div>
                  <div className="flex justify-between text-sm">
                    <dt className="text-slate-500">Agent 自动审批</dt>
                    <dd className="font-medium text-purple-600">{stats.agent_auto_count}</dd>
                  </div>
                </dl>
              </div>
            )}

            {stats && stats.deviation_types.length > 0 && (
              <div className="rounded-xl border border-orange-200 bg-orange-50 p-5">
                <h2 className="mb-3 text-sm font-semibold text-orange-600">高频偏差类型</h2>
                <ul className="space-y-2">
                  {stats.deviation_types.map(d => (
                    <li key={d.type} className="flex justify-between text-xs">
                      <span className="text-orange-700">{d.type}</span>
                      <span className="font-medium text-orange-800">{d.count} 次</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}

      {/* 模板优化（Owner + 已发布 + 无待审批版本） */}
      {isPublished && isOwner && !tpl.has_pending_version && (
        <TemplateEvolver templateId={id} />
      )}
    </div>
  )
}
