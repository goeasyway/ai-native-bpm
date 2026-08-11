import Link from 'next/link'
import { currentUser } from '@/lib/auth'
import { listTemplates, listPendingTasks, listMyProcesses } from '@/lib/queries'
import { getTemplateWithVersion } from '@/lib/queries'
import { ProcessList, StatusBadge } from '@/components/ProcessList'
import { TemplateCard } from '@/components/TemplateCard'

export const dynamic = 'force-dynamic'

export default async function Workbench() {
  const user = await currentUser()
  const [templates, pending, myProcesses] = await Promise.all([
    listTemplates('published'),
    listPendingTasks(user),
    listMyProcesses(user.id, 10),
  ])

  // 加载每个模板的最新版本数据（含节点/字段定义）
  const templatesWithVersions = await Promise.all(
    templates.map(t => getTemplateWithVersion(t.id).then(v => ({
      ...t,
      version_data: v?.version_data,
    })))
  )

  return (
    <div className="space-y-8">
      {/* 待我审批 */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-500">
          待我处理 <span className="text-slate-400">（{user.name}）</span>
        </h2>
        {pending.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white py-6 text-center text-sm text-slate-400">
            暂无待处理审批
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {pending.map(p => (
              <li key={p.node_id}>
                <Link href={`/p/${p.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-400">{p.serial_no}</span>
                      {p.template_name && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-600">
                          {p.template_name}
                        </span>
                      )}
                      <StatusBadge status={p.status} />
                    </div>
                    <div className="mt-0.5 text-sm text-slate-800 truncate">{p.title}</div>
                    <div className="text-xs text-amber-700">待办：{p.node_title}</div>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400 ml-4">
                    {new Date(p.created_at).toLocaleDateString('zh-CN')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 可用流程模板 */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-500">可发起的流程</h2>
          <Link
            href="/templates"
            className="text-xs text-blue-600 hover:underline"
          >
            管理模板 →
          </Link>
        </div>
        {templatesWithVersions.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white py-6 text-center text-sm text-slate-400">
            暂无已发布的流程模板
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {templatesWithVersions.map(t => (
              <TemplateCard key={t.id} template={t as Parameters<typeof TemplateCard>[0]['template']} />
            ))}
          </div>
        )}
      </section>

      {/* 我发起的流程 */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-500">我发起的流程</h2>
        <ProcessList rows={myProcesses} empty="还没有发起过流程，从上面选择模板开始" />
      </section>
    </div>
  )
}
