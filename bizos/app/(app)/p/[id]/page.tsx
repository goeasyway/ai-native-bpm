import { notFound } from 'next/navigation'
import Link from 'next/link'
import { currentUser } from '@/lib/auth'
import { getProcessDetail } from '@/lib/queries'
import { PlanView } from '@/components/PlanView'
import { ApprovalRecordBox } from '@/components/ApprovalRecordBox'
import { EventLog } from '@/components/EventLog'
import { ActZone } from '@/components/ActZone'
import { AddNodeForm } from '@/components/AddNodeForm'
import { StatusBadge } from '@/components/ProcessList'
import { CancelZone } from '@/components/CancelZone'

export const dynamic = 'force-dynamic'

export default async function ProcessDetail({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [user, detail] = await Promise.all([currentUser(), getProcessDetail(id)])
  if (!detail) notFound()

  const { process, nodes, approvalRecords, deviations, events } = detail
  const active = nodes.find(n => n.status === 'active' && !n.executed_by_agent)
  const canAct = !!active && (
    active.assignee_id === user.id ||
    (active.assignee_id == null && active.assignee_role === user.role)
  )
  const maxSeq = nodes.reduce((m, n) => Math.max(m, n.seq), 0)
  const isRunning = ['running', 'waiting'].includes(process.status)

  return (
    <div className="space-y-6">
      {/* 头部 */}
      <div>
        <Link href="/" className="text-xs text-slate-400 hover:text-slate-600">← 返回工作台</Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <span className="font-mono text-sm text-slate-400">{process.serial_no}</span>
          <StatusBadge status={process.status} />
          {process.template_name && (
            <Link
              href={`/templates/${process.template_id}`}
              className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-600 hover:bg-blue-100"
            >
              {process.template_name} v{process.template_version}
            </Link>
          )}
          {deviations.length > 0 && (
            <span className="rounded bg-orange-50 px-2 py-0.5 text-xs text-orange-600">
              {deviations.length} 处偏差
            </span>
          )}
        </div>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">{process.title}</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          {process.initiator_name} 发起 · {new Date(process.created_at).toLocaleString('zh-CN')}
        </p>
      </div>

      {/* 当前待办 */}
      {active && (
        <ActZone
          processId={process.id}
          nodeId={active.id}
          canAct={canAct}
          nodeTitle={active.title}
        />
      )}

      <div className="grid gap-6 md:grid-cols-5">
        {/* 左：执行计划 + 业务数据 + 偏差 */}
        <section className="md:col-span-3 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-sm font-semibold text-slate-500">执行计划</h2>
            <PlanView nodes={nodes} />
            {isRunning && (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <AddNodeForm processId={process.id} maxSeq={maxSeq} />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-500">业务数据</h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {Object.entries(process.business_data).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[11px] text-slate-400">{k}</dt>
                  <dd className="text-sm text-slate-700">{String(v ?? '—')}</dd>
                </div>
              ))}
            </dl>
          </div>

          {deviations.length > 0 && (
            <div className="rounded-xl border border-orange-200 bg-orange-50 p-5">
              <h2 className="mb-3 text-sm font-semibold text-orange-600">
                流程偏差 <span className="font-normal text-orange-400">（与模板的差异）</span>
              </h2>
              <ul className="space-y-2">
                {deviations.map(d => (
                  <li key={d.id} className="text-xs text-orange-700">
                    <span className="font-medium">{d.deviation_type}</span>：{d.description}
                    <span className="ml-2 text-orange-400">
                      {new Date(d.created_at).toLocaleString('zh-CN')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* 右：审批记录 + 事件日志 + 取消 */}
        <section className="md:col-span-2 space-y-4">
          {approvalRecords.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-500">审批记录</h2>
              <ApprovalRecordBox records={approvalRecords} />
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-500">事件日志</h2>
            <EventLog events={events} />
          </div>

          {isRunning && <CancelZone processId={process.id} />}
        </section>
      </div>
    </div>
  )
}
