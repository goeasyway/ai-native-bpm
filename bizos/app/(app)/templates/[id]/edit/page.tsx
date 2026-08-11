import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { currentUser } from '@/lib/auth'
import { getTemplateDraft } from '@/lib/queries'
import { TemplateCreator } from '@/components/TemplateCreator'
import type { DraftTemplate } from '@/lib/template-planner'

export const dynamic = 'force-dynamic'

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  draft:          { label: '草稿',   cls: 'bg-slate-100 text-slate-500' },
  rejected:       { label: '已退回', cls: 'bg-red-50 text-red-500' },
  pending_review: { label: '待审批', cls: 'bg-yellow-50 text-yellow-600' },
}

export default async function EditTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [user, tpl] = await Promise.all([currentUser(), getTemplateDraft(id)])
  if (!tpl) notFound()
  if (tpl.owner_id !== user.id) redirect('/templates')
  if (!['draft', 'rejected'].includes(tpl.status)) redirect(`/templates/${id}`)

  const vd = tpl.version_data
  const initialTemplate: DraftTemplate | undefined = vd ? {
    name:        vd.name,
    description: vd.description ?? '',
    category:    tpl.category,
    nodes:       vd.nodes,
    fields:      vd.fields,
  } : undefined

  return (
    <div className="space-y-6">
      <div>
        <Link href="/templates" className="text-xs text-slate-400 hover:text-slate-600">← 模板列表</Link>
        <div className="mt-1 flex items-center gap-3">
          <h1 className="text-xl font-semibold text-slate-900">{tpl.name}</h1>
          <span className={`rounded px-2 py-0.5 text-xs ${STATUS_LABEL[tpl.status]?.cls ?? 'bg-slate-100'}`}>
            {STATUS_LABEL[tpl.status]?.label ?? tpl.status}
          </span>
        </div>
        {tpl.status === 'rejected' && tpl.review_comment && (
          <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            <span className="font-medium">退回意见：</span>{tpl.review_comment}
          </div>
        )}
      </div>

      <TemplateCreator
        templateId={id}
        initialTemplate={initialTemplate}
        initialMessages={[
          { role: 'system', text: '继续描述你想调整的地方，AI 将更新模板结构' }
        ]}
      />
    </div>
  )
}
