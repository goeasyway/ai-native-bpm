'use client'
import { useState } from 'react'
import Link from 'next/link'
import ReactMarkdown from 'react-markdown'

interface Props {
  templateId: string
}

export function TemplateEvolver({ templateId }: Props) {
  const [analysis, setAnalysis] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function analyze() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/templates/${templateId}/analyze`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setAnalysis(data.analysis)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">模板优化</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            分析历史流程偏差，AI 将给出优化建议，你可以据此生成新版本
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!loading && (
            <button
              onClick={analyze}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
            >
              分析差异
            </button>
          )}
          {loading && (
            <span className="text-xs text-slate-400">AI 分析中…</span>
          )}
          <Link
            href={`/templates/${templateId}/evolve`}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            优化此模板
          </Link>
        </div>
      </div>

      {error && (
        <p className="text-xs text-red-500">{error}</p>
      )}

      {analysis && (
        <div className="rounded-lg bg-slate-50 border border-slate-100 p-4 prose prose-sm prose-slate max-w-none text-xs leading-relaxed">
          <ReactMarkdown>{analysis}</ReactMarkdown>
        </div>
      )}

      {!analysis && !loading && (
        <p className="text-xs text-slate-300 text-center py-4">
          点击「分析差异」查看 AI 对历史流程的偏差分析报告
        </p>
      )}
    </div>
  )
}
