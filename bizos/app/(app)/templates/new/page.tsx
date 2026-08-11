import Link from 'next/link'
import { TemplateCreator } from '@/components/TemplateCreator'

export const dynamic = 'force-dynamic'

export default function NewTemplatePage() {
  return (
    <div className="space-y-6">
      <div>
        <Link href="/templates" className="text-xs text-slate-400 hover:text-slate-600">← 模板列表</Link>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">创建流程模板</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          用自然语言描述你的流程，AI 自动生成模板结构；创建后需提交 IT Lead 审批才能发布
        </p>
      </div>

      <TemplateCreator />
    </div>
  )
}
