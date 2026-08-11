import Link from 'next/link'
import { currentUser } from '@/lib/auth'
import { listTemplates, listMyDraftTemplates, listPendingReviewTemplates } from '@/lib/queries'

export const dynamic = 'force-dynamic'

const CATEGORY_LABEL: Record<string, string> = {
  leave: '请假', purchase: '采购', expense: '报销',
  hr: '人力资源', it: 'IT服务', other: '其他',
}

const DRAFT_STATUS: Record<string, { label: string; cls: string }> = {
  draft:          { label: '草稿',    cls: 'bg-slate-100 text-slate-500' },
  pending_review: { label: '待 IT 审批', cls: 'bg-yellow-50 text-yellow-600' },
  rejected:       { label: '已退回',  cls: 'bg-red-50 text-red-500' },
}

export default async function TemplatesPage() {
  const user = await currentUser()
  const isItLead = user.role === 'it_lead'

  const [published, myDrafts, pendingReview] = await Promise.all([
    listTemplates('published'),
    listMyDraftTemplates(user.id),
    isItLead ? listPendingReviewTemplates() : Promise.resolve([]),
  ])

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/" className="text-xs text-slate-400 hover:text-slate-600">← 返回工作台</Link>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">流程模板</h1>
          <p className="mt-0.5 text-sm text-slate-500">员工创建模板，IT Lead 审批后发布</p>
        </div>
        <Link
          href="/templates/new"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          + 创建模板
        </Link>
      </div>

      {/* IT Lead 审批队列 */}
      {isItLead && pendingReview.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-slate-500 flex items-center gap-2">
            待我审批
            <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-[10px] text-yellow-700">
              {pendingReview.length}
            </span>
          </h2>
          <div className="space-y-2">
            {pendingReview.map(t => (
              <Link
                key={t.id}
                href={`/templates/${t.id}`}
                className="flex items-center justify-between rounded-xl border border-yellow-200 bg-yellow-50 px-5 py-4 hover:bg-yellow-100 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-slate-900">{t.name}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                      {CATEGORY_LABEL[t.category] ?? t.category}
                    </span>
                    {t.review_kind === 'revision' ? (
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-600">
                        版本更新
                      </span>
                    ) : (
                      <span className="rounded bg-purple-50 px-1.5 py-0.5 text-[10px] text-purple-600">
                        新模板
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    提交人：{t.owner_name} · {new Date(t.updated_at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <span className="text-xs text-yellow-700 font-medium">去审批 →</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 我的草稿 */}
      {myDrafts.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-slate-500">我的草稿</h2>
          <div className="space-y-2">
            {myDrafts.map(t => {
              const st = DRAFT_STATUS[t.status] ?? { label: t.status, cls: 'bg-slate-100 text-slate-500' }
              const canEdit = ['draft', 'rejected'].includes(t.status)
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-800">{t.name}</span>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] ${st.cls}`}>{st.label}</span>
                    </div>
                    {t.status === 'rejected' && (t as typeof t & { review_comment?: string }).review_comment && (
                      <p className="text-xs text-red-500 mt-0.5 truncate max-w-sm">
                        退回：{(t as typeof t & { review_comment?: string }).review_comment}
                      </p>
                    )}
                    <p className="text-xs text-slate-400 mt-0.5">
                      {new Date(t.updated_at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })} 更新
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {canEdit && (
                      <Link
                        href={`/templates/${t.id}/edit`}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                      >
                        编辑
                      </Link>
                    )}
                    <Link
                      href={`/templates/${t.id}`}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                    >
                      查看
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* 已发布模板 */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-500">已发布模板</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {published.map(t => (
            <Link
              key={t.id}
              href={`/templates/${t.id}`}
              className="rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 hover:shadow-sm transition-all"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-slate-900">{t.name}</span>
                    <span className="text-[10px] rounded bg-green-50 px-1.5 py-0.5 text-green-600">
                      v{t.current_version}
                    </span>
                  </div>
                  {t.description && (
                    <p className="text-xs text-slate-500 line-clamp-2">{t.description}</p>
                  )}
                </div>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 shrink-0 ml-2">
                  {CATEGORY_LABEL[t.category] ?? t.category}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                <span>Owner: {t.owner_name}</span>
                <span>{new Date(t.updated_at).toLocaleDateString('zh-CN')} 更新</span>
              </div>
            </Link>
          ))}
        </div>
        {published.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center">
            <p className="text-sm text-slate-400">暂无已发布的流程模板</p>
          </div>
        )}
      </section>
    </div>
  )
}
