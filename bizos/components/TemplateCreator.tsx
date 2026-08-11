'use client'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import type { DraftTemplate } from '@/lib/template-planner'

const KIND_LABEL: Record<string, { label: string; cls: string }> = {
  auto:     { label: '自动', cls: 'bg-slate-100 text-slate-500' },
  approval: { label: '审批', cls: 'bg-amber-50 text-amber-600' },
  notify:   { label: '通知', cls: 'bg-blue-50 text-blue-600' },
}

const ROLE_LABEL: Record<string, string> = {
  direct_manager: '直属上级',
  manager:        '部门主管',
  director:       '总监',
  hr:             '人力资源',
  finance:        '财务',
  cfo:            'CFO',
  procurement:    '采购专员',
  it_lead:        'IT负责人',
}

const CAT_LABEL: Record<string, string> = {
  leave: '请假', purchase: '采购', expense: '报销',
  hr: '人力资源', it: 'IT服务', other: '其他',
}

// ─── Template Preview ─────────────────────────────────────────────────────────

function TemplatePreview({ tpl }: { tpl: DraftTemplate }) {
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-base font-semibold text-slate-900">{tpl.name}</h2>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
            {CAT_LABEL[tpl.category] ?? tpl.category}
          </span>
        </div>
        {tpl.description && (
          <p className="text-xs text-slate-500 mt-0.5">{tpl.description}</p>
        )}
      </div>

      {/* Nodes */}
      <div>
        <h3 className="text-xs font-semibold text-slate-400 mb-2">审批节点</h3>
        <ol className="space-y-1.5">
          {tpl.nodes.map(n => (
            <li key={n.seq} className="flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-500">
                {n.seq}
              </span>
              <span className="text-xs text-slate-700 flex-1">{n.title}</span>
              <span className={`rounded px-1.5 py-0.5 text-[10px] ${KIND_LABEL[n.kind]?.cls ?? 'bg-slate-100 text-slate-400'}`}>
                {KIND_LABEL[n.kind]?.label ?? n.kind}
              </span>
              {n.assignee_role && (
                <span className="text-[10px] text-slate-400">
                  {ROLE_LABEL[n.assignee_role] ?? n.assignee_role}
                </span>
              )}
              {n.condition && (
                <span className="text-[10px] text-purple-500 bg-purple-50 rounded px-1.5 py-0.5">
                  {n.condition.field} {n.condition.op} {String(n.condition.value)}
                </span>
              )}
              {!n.is_mandatory && (
                <span className="text-[10px] text-slate-300">可选</span>
              )}
            </li>
          ))}
        </ol>
      </div>

      {/* Fields */}
      <div>
        <h3 className="text-xs font-semibold text-slate-400 mb-2">表单字段</h3>
        <div className="flex flex-wrap gap-2">
          {tpl.fields.map(f => (
            <span key={f.name} className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
              {f.label}
              <span className="text-[10px] text-slate-300">{f.type}</span>
              {f.required && <span className="text-[10px] text-red-400">*</span>}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Chat bubble ─────────────────────────────────────────────────────────────

type Message =
  | { role: 'user'; text: string }
  | { role: 'ai'; text: string }
  | { role: 'system'; text: string }

function ChatBubble({ msg }: { msg: Message }) {
  if (msg.role === 'system') {
    return (
      <div className="text-center text-[11px] text-slate-400 py-1">{msg.text}</div>
    )
  }
  return (
    <div className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
        msg.role === 'user'
          ? 'bg-slate-900 text-white'
          : 'bg-slate-100 text-slate-700'
      }`}>
        {msg.text}
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

interface TemplateCreatorProps {
  templateId?: string         // editing existing draft
  initialTemplate?: DraftTemplate
  initialMessages?: Message[]
  revisionOf?: string         // when set: save to /api/templates/[id]/save-revision
}

export function TemplateCreator({
  templateId: initId,
  initialTemplate,
  initialMessages,
  revisionOf,
}: TemplateCreatorProps) {
  const router = useRouter()
  const isRevision = Boolean(revisionOf)
  const [phase, setPhase] = useState<'intent' | 'edit'>(
    initialTemplate ? 'edit' : 'intent'
  )
  const [intent, setIntent] = useState('')
  const [template, setTemplate] = useState<DraftTemplate | null>(initialTemplate ?? null)
  const [messages, setMessages] = useState<Message[]>(
    initialMessages ?? [{ role: 'system', text: '描述你想要创建的流程模板，AI 将自动生成结构' }]
  )
  const [modInput, setModInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [templateId, setTemplateId] = useState<string | undefined>(initId)
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── Generate ──
  async function generate() {
    if (!intent.trim() || loading) return
    setLoading(true)
    addMsg({ role: 'user', text: intent })
    try {
      const res = await fetch('/api/templates/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setTemplate(data as DraftTemplate)
      setPhase('edit')
      addMsg({ role: 'ai', text: `已生成「${data.name}」模板，包含 ${data.nodes.length} 个节点、${data.fields.length} 个表单字段。你可以继续描述要调整的地方。` })
    } catch (e) {
      addMsg({ role: 'ai', text: `生成失败：${(e as Error).message}` })
    } finally {
      setLoading(false)
    }
  }

  // ── Modify ──
  async function modify() {
    if (!modInput.trim() || !template || loading) return
    setLoading(true)
    const req = modInput
    setModInput('')
    addMsg({ role: 'user', text: req })
    try {
      const res = await fetch('/api/templates/modify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: template, request: req }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setTemplate(data.template)
      addMsg({ role: 'ai', text: data.summary })
    } catch (e) {
      addMsg({ role: 'ai', text: `修改失败：${(e as Error).message}` })
    } finally {
      setLoading(false)
    }
  }

  // ── Save draft / revision ──
  async function saveDraft(andSubmit = false) {
    if (!template) return
    setSaving(true)
    try {
      if (isRevision && revisionOf) {
        // Revision mode: save to save-revision endpoint
        const res = await fetch(`/api/templates/${revisionOf}/save-revision`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...template, submit: andSubmit }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        if (andSubmit) {
          router.push(`/templates/${revisionOf}`)
        } else {
          addMsg({ role: 'system', text: '版本草稿已保存' })
        }
        return
      }

      let id = templateId
      if (!id) {
        const res = await fetch('/api/templates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(template),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        id = data.id as string
        setTemplateId(id)
      } else {
        const res = await fetch(`/api/templates/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(template),
        })
        if (!res.ok) {
          const data = await res.json()
          throw new Error(data.error)
        }
      }

      if (andSubmit && id) {
        const res = await fetch(`/api/templates/${id}/submit`, { method: 'POST' })
        if (!res.ok) {
          const data = await res.json()
          throw new Error(data.error)
        }
        router.push('/templates')
      } else {
        addMsg({ role: 'system', text: '草稿已保存' })
        if (!templateId) setTemplateId(id)
      }
    } catch (e) {
      addMsg({ role: 'ai', text: `保存失败：${(e as Error).message}` })
    } finally {
      setSaving(false)
    }
  }

  // ── Delete ──
  async function deleteDraft() {
    if (!templateId) { router.push('/templates'); return }
    if (!confirm('确定要删除这个草稿吗？')) return
    await fetch(`/api/templates/${templateId}`, { method: 'DELETE' })
    router.push('/templates')
  }

  function addMsg(m: Message) {
    setMessages(prev => [...prev, m])
  }

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      {/* Left: Preview */}
      <div className="flex-1 min-w-0">
        <div className="rounded-xl border border-slate-200 bg-white p-5 min-h-64">
          {template ? (
            <TemplatePreview tpl={template} />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-slate-300">
              AI 生成后将在此预览模板结构
            </div>
          )}
        </div>

        {/* Action bar */}
        {template && (
          <div className="mt-3 flex flex-wrap gap-2">
            {!isRevision && (
              <button
                onClick={() => saveDraft(false)}
                disabled={saving}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                {saving ? '保存中…' : '保存草稿'}
              </button>
            )}
            <button
              onClick={() => saveDraft(true)}
              disabled={saving}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {saving ? '提交中…' : isRevision ? '提交新版本审批' : '提交 IT Lead 审批'}
            </button>
            {!isRevision && (
              <button
                onClick={deleteDraft}
                className="ml-auto rounded-lg border border-red-200 px-4 py-2 text-sm text-red-500 hover:bg-red-50"
              >
                {templateId ? '删除草稿' : '放弃'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right: Chat */}
      <div className="w-full lg:w-80 shrink-0 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="text-xs font-semibold text-slate-500">AI 对话设计</h3>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2" style={{ maxHeight: 360 }}>
          {messages.map((m, i) => <ChatBubble key={i} msg={m} />)}
          {loading && (
            <div className="flex justify-start">
              <div className="rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-400">
                AI 思考中…
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input */}
        <div className="border-t border-slate-100 p-3">
          {phase === 'intent' ? (
            <div className="space-y-2">
              <textarea
                value={intent}
                onChange={e => setIntent(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); generate() } }}
                placeholder="描述你的流程需求，例如：员工报销申请，需要直属上级和财务审批，超过5000元需CFO审批…"
                rows={3}
                className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-slate-400"
              />
              <button
                onClick={generate}
                disabled={loading || !intent.trim()}
                className="w-full rounded-lg bg-slate-900 py-2 text-xs font-medium text-white disabled:opacity-40"
              >
                {loading ? 'AI 生成中…' : '生成模板'}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                type="text"
                value={modInput}
                onChange={e => setModInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') modify() }}
                placeholder="描述你想调整的地方…"
                disabled={loading}
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 disabled:opacity-40"
              />
              <button
                onClick={modify}
                disabled={loading || !modInput.trim()}
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
              >
                发送
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
