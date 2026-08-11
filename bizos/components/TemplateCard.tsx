'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { ProcessTemplate, TemplateVersion, TemplateFieldDef } from '@/lib/types'

type Template = ProcessTemplate & { owner_name?: string; version_data?: TemplateVersion }

const CATEGORY_ICON: Record<string, string> = {
  leave:    '🏖',
  purchase: '🛒',
  default:  '📋',
}

/** 模板卡片 —— 点击展开表单发起流程 */
export function TemplateCard({ template }: { template: Template }) {
  const router = useRouter()
  const [expanded, setExpanded] = useState(false)
  const [formData, setFormData] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fields: TemplateFieldDef[] = template.version_data?.fields ?? []
  const nodes = template.version_data?.nodes ?? []
  const icon = CATEGORY_ICON[template.category] ?? CATEGORY_ICON.default

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      // 将 number 字段转为数字类型
      const businessData: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(formData)) {
        const field = fields.find(f => f.name === k)
        businessData[k] = field?.type === 'number' ? Number(v) : v
      }

      const res = await fetch('/api/processes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: template.id, businessData }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? '发起失败'); return }
      router.push(`/p/${data.process_id}`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <button
        onClick={() => setExpanded(v => !v)}
        className="w-full flex items-start gap-3 p-4 text-left hover:bg-slate-50 transition-colors"
      >
        <span className="text-2xl">{icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-900">{template.name}</span>
            <span className="text-[10px] rounded bg-green-50 px-1.5 py-0.5 text-green-600">
              v{template.current_version}
            </span>
          </div>
          {template.description && (
            <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{template.description}</p>
          )}
          <p className="mt-1 text-[10px] text-slate-400">
            Owner: {template.owner_name} · {nodes.length} 个节点
          </p>
        </div>
        <span className="text-slate-300 text-lg">{expanded ? '▲' : '▼'}</span>
      </button>

      {expanded && (
        <div className="border-t border-slate-100 p-4">
          {/* 节点预览 */}
          <div className="mb-4">
            <p className="text-xs font-medium text-slate-500 mb-2">流程节点</p>
            <ol className="space-y-1">
              {nodes.map((n, i) => (
                <li key={i} className="flex items-center gap-2 text-xs">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-100 text-[10px] text-slate-500">
                    {n.seq}
                  </span>
                  <span className="text-slate-700">{n.title}</span>
                  <span className={`rounded px-1 text-[10px] ${
                    n.kind === 'approval' ? 'bg-amber-50 text-amber-600'
                    : n.kind === 'notify' ? 'bg-blue-50 text-blue-600'
                    : 'bg-slate-100 text-slate-500'
                  }`}>{n.kind}</span>
                  {n.condition && (
                    <span className="text-slate-400">
                      (条件: {n.condition.field} {n.condition.op} {String(n.condition.value)})
                    </span>
                  )}
                  {!n.is_mandatory && (
                    <span className="text-slate-400 text-[10px]">可选</span>
                  )}
                </li>
              ))}
            </ol>
          </div>

          {/* 发起表单 */}
          <form onSubmit={submit} className="space-y-3">
            <p className="text-xs font-medium text-slate-500">填写申请信息</p>
            {fields.map(f => (
              <div key={f.name}>
                <label className="block text-xs text-slate-600 mb-1">
                  {f.label}{f.required && <span className="text-red-500 ml-0.5">*</span>}
                </label>
                {f.type === 'select' ? (
                  <select
                    required={f.required}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-slate-400"
                    value={formData[f.name] ?? ''}
                    onChange={e => setFormData(d => ({ ...d, [f.name]: e.target.value }))}
                  >
                    <option value="">请选择</option>
                    {f.options?.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : f.type === 'textarea' ? (
                  <textarea
                    required={f.required}
                    rows={3}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-slate-400 resize-none"
                    placeholder={f.label}
                    value={formData[f.name] ?? ''}
                    onChange={e => setFormData(d => ({ ...d, [f.name]: e.target.value }))}
                  />
                ) : (
                  <input
                    type={f.type}
                    required={f.required}
                    min={f.min}
                    step={f.type === 'number' ? 'any' : undefined}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-slate-400"
                    placeholder={f.label}
                    value={formData[f.name] ?? ''}
                    onChange={e => setFormData(d => ({ ...d, [f.name]: e.target.value }))}
                  />
                )}
              </div>
            ))}

            {error && (
              <p className="text-xs text-red-600 bg-red-50 rounded px-3 py-2">{error}</p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
              >
                {busy ? '发起中…' : '发起流程'}
              </button>
              <button
                type="button"
                onClick={() => { setExpanded(false); setFormData({}); setError(null) }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
              >
                取消
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
