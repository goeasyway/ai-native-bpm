'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Markdown from 'react-markdown'
import type { ProcessAgent, AgentAuthorization } from '@/lib/types'
import type { AgentApprovalItem } from '@/lib/queries'

type AgentWithAuths = ProcessAgent & { authorizations: AgentAuthorization[] }

const MODE_LABEL: Record<string, { label: string; desc: string }> = {
  disabled: { label: '禁用',    desc: '不参与任何审批' },
  suggest:  { label: '建议模式', desc: '给出建议，人工确认' },
  auto:     { label: '自动模式', desc: '满足条件时自动审批' },
}

// ─── Toggle ──────────────────────────────────────────────────────────────────

function Toggle({ checked, onChange, label }: {
  checked: boolean; onChange: (v: boolean) => void; label: string
}) {
  return (
    <label className="flex items-center gap-2 cursor-pointer select-none">
      <div
        onClick={() => onChange(!checked)}
        className={`relative w-8 h-4 rounded-full transition-colors ${
          checked ? 'bg-purple-500' : 'bg-slate-200'
        }`}
      >
        <div className={`absolute top-0 w-4 h-4 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`} />
      </div>
      <span className="text-xs text-slate-600">{label}</span>
    </label>
  )
}

// ─── Authorization card ───────────────────────────────────────────────────────

function AuthCard({ auth, onUpdated }: {
  auth: AgentAuthorization & { template_name?: string }
  onUpdated: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [isActive, setIsActive] = useState(auth.is_active)
  const [description, setDescription] = useState(auth.description ?? '')
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    try {
      const res = await fetch(`/api/agents/authorizations/${auth.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: isActive, description }),
      })
      if (!res.ok) throw new Error(await res.text())
      setEditing(false)
      onUpdated()
    } finally {
      setBusy(false)
    }
  }

  function cancel() {
    setIsActive(auth.is_active)
    setDescription(auth.description ?? '')
    setEditing(false)
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-800">
            {auth.template_name ?? auth.template_id}
          </span>
          <span className={`text-[10px] rounded px-1.5 py-0.5 ${
            isActive ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-400'
          }`}>
            {isActive ? '生效' : '暂停'}
          </span>
        </div>
        {!editing ? (
          <button
            onClick={() => setEditing(true)}
            className="text-[11px] text-blue-500 hover:text-blue-700"
          >
            编辑
          </button>
        ) : (
          <div className="flex items-center gap-3">
            <Toggle checked={isActive} onChange={setIsActive} label={isActive ? '生效' : '暂停'} />
            <button
              onClick={save}
              disabled={busy}
              className="text-[11px] font-medium text-white bg-slate-900 rounded px-2 py-1 disabled:opacity-40"
            >
              {busy ? '保存中…' : '保存'}
            </button>
            <button
              onClick={cancel}
              className="text-[11px] text-slate-400 hover:text-slate-600"
            >
              取消
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="px-4 py-3">
        {!editing ? (
          description ? (
            <div className="prose prose-sm prose-slate max-w-none text-xs leading-relaxed [&_h2]:text-xs [&_h3]:text-xs [&_ul]:pl-4 [&_p]:my-1">
              <Markdown>{description}</Markdown>
            </div>
          ) : (
            <p className="text-xs text-slate-300 italic">暂无规则描述，点击「编辑」添加</p>
          )
        ) : (
          <textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            rows={6}
            placeholder={`用 Markdown 描述自动审批规则，例如：

**适用条件**：
- 请假天数不超过 2 天
- 申请人为本部门员工

**注意事项**：节假日前后的请假须人工确认`}
            className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-400 resize-y font-mono"
          />
        )}
      </div>
    </div>
  )
}

// ─── Add authorization form ───────────────────────────────────────────────────

function AddAuthForm({
  templates,
  onAdded,
  onCancel,
}: {
  templates: { id: string; name: string }[]
  onAdded: () => void
  onCancel: () => void
}) {
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? '')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (!templateId) { setError('请选择流程模板'); return }
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/agents/authorizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ template_id: templateId, description }),
      })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? '操作失败')
        return
      }
      onAdded()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg border border-dashed border-purple-300 bg-purple-50 p-4 space-y-3">
      <h3 className="text-xs font-semibold text-purple-700">添加授权规则</h3>

      <div>
        <label className="block text-[11px] text-slate-500 mb-1">流程模板</label>
        {templates.length === 0 ? (
          <p className="text-xs text-slate-400">所有已发布的模板均已配置授权</p>
        ) : (
          <select
            value={templateId}
            onChange={e => setTemplateId(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
          >
            {templates.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        )}
      </div>

      <div>
        <label className="block text-[11px] text-slate-500 mb-1">
          规则描述 <span className="text-slate-300">（Markdown，描述自动审批的条件和范围）</span>
        </label>
        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          rows={5}
          placeholder={`例如：

**适用条件**：
- 请假天数不超过 2 天
- 申请人为本部门员工`}
          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-400 resize-y font-mono"
        />
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      <div className="flex gap-2">
        <button
          onClick={submit}
          disabled={busy || templates.length === 0}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
        >
          {busy ? '添加中…' : '添加授权'}
        </button>
        <button
          onClick={onCancel}
          className="rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-white"
        >
          取消
        </button>
      </div>
    </div>
  )
}

// ─── Approval history ─────────────────────────────────────────────────────────

const RESULT_STYLE: Record<string, string> = {
  approved: 'bg-green-50 text-green-600',
  rejected: 'bg-red-50 text-red-500',
  returned: 'bg-orange-50 text-orange-500',
}
const RESULT_LABEL: Record<string, string> = {
  approved: '通过', rejected: '拒绝', returned: '退回',
}

function ApprovalHistory({ items }: { items: AgentApprovalItem[] }) {
  const [expanded, setExpanded] = useState<string | null>(null)

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
        <p className="text-sm text-slate-400">Agent 尚未自动审批过任何流程</p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="mb-4 text-sm font-semibold text-slate-500">
        Agent 审批记录
        <span className="ml-2 rounded bg-purple-50 px-1.5 py-0.5 text-[10px] text-purple-500">
          {items.length} 条
        </span>
      </h2>
      <div className="space-y-2">
        {items.map(item => {
          const isOpen = expanded === item.id
          const resCls = RESULT_STYLE[item.result] ?? 'bg-slate-100 text-slate-500'
          const resLabel = RESULT_LABEL[item.result] ?? item.result
          return (
            <div key={item.id} className="rounded-lg border border-slate-100 bg-slate-50">
              <button
                onClick={() => setExpanded(isOpen ? null : item.id)}
                className="w-full flex items-center gap-3 p-3 text-left"
              >
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${resCls}`}>
                  {resLabel}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-slate-700 truncate">
                    {item.process_serial_no} · {item.node_title}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{item.process_title}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[10px] text-slate-400">
                    {new Date(item.created_at).toLocaleString('zh-CN', {
                      month: '2-digit', day: '2-digit',
                      hour: '2-digit', minute: '2-digit',
                    })}
                  </div>
                  <div className="text-[10px] text-slate-300 mt-0.5">{isOpen ? '▲' : '▼'}</div>
                </div>
              </button>
              {isOpen && (
                <div className="border-t border-slate-100 px-3 pb-3 pt-2">
                  <div className="flex items-center gap-2 mb-2">
                    <Link
                      href={`/p/${item.process_id}`}
                      className="text-[11px] text-blue-500 hover:underline"
                    >
                      查看流程 →
                    </Link>
                    <span className="text-[10px] text-slate-300">|</span>
                    <span className="text-[10px] text-slate-400">{item.template_name}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.reasoning}</p>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function AgentConfig({
  agent,
  approvals,
  availableTemplates,
}: {
  agent: AgentWithAuths | null
  approvals: AgentApprovalItem[]
  availableTemplates: { id: string; name: string }[]
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState(agent?.mode ?? 'suggest')
  const [isActive, setIsActive] = useState(agent?.is_active ?? true)
  const [showAddForm, setShowAddForm] = useState(false)

  async function saveMode() {
    setBusy(true)
    try {
      await fetch('/api/agents', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, is_active: isActive }),
      })
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* 基本配置 */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-700">
              {agent?.name ?? '我的流程助手'}
            </h2>
            {agent && (
              <p className="text-xs text-slate-400 mt-0.5">配置版本 v{agent.config_version}</p>
            )}
          </div>
          <Toggle checked={isActive} onChange={setIsActive} label="启用" />
        </div>

        <div className="grid grid-cols-3 gap-2 mb-4">
          {Object.entries(MODE_LABEL).map(([k, v]) => (
            <button
              key={k}
              onClick={() => setMode(k as ProcessAgent['mode'])}
              className={`rounded-lg border p-3 text-left transition-colors ${
                mode === k
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-medium">{v.label}</div>
              <div className={`text-[10px] mt-0.5 ${mode === k ? 'text-slate-300' : 'text-slate-400'}`}>
                {v.desc}
              </div>
            </button>
          ))}
        </div>

        <button
          onClick={saveMode}
          disabled={busy}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {busy ? '保存中…' : '保存配置'}
        </button>
      </div>

      {/* 授权规则 */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-500">自动审批授权</h2>
          {!showAddForm && (
            <button
              onClick={() => setShowAddForm(true)}
              className="text-xs text-purple-600 hover:text-purple-800 border border-purple-200 rounded px-2 py-1"
            >
              + 添加授权
            </button>
          )}
        </div>

        <div className="space-y-3">
          {(agent?.authorizations ?? []).map(auth => (
            <AuthCard
              key={auth.id}
              auth={auth}
              onUpdated={() => router.refresh()}
            />
          ))}

          {agent && agent.authorizations.length === 0 && !showAddForm && (
            <p className="text-sm text-slate-400 text-center py-4">
              尚未配置任何模板的自动审批授权
            </p>
          )}

          {showAddForm && (
            <AddAuthForm
              templates={availableTemplates}
              onAdded={() => { setShowAddForm(false); router.refresh() }}
              onCancel={() => setShowAddForm(false)}
            />
          )}
        </div>
      </div>

      {/* 审批历史 */}
      <ApprovalHistory items={approvals} />

      {/* 工作原理 */}
      <div className="rounded-xl border border-purple-100 bg-purple-50 p-5">
        <h3 className="text-sm font-semibold text-purple-700 mb-2">Agent 如何工作</h3>
        <ul className="space-y-1.5 text-xs text-purple-600">
          <li>• 当审批节点轮到你时，Agent 先检查是否满足自动审批条件</li>
          <li>• 满足条件：Agent 阅读规则描述，代你自动审批并生成理由，记录 executor_type=AGENT</li>
          <li>• 不满足：正常等待你人工处理，Agent 不介入</li>
          <li>• 所有 Agent 操作都有完整审计记录，你随时可以查阅</li>
          <li>• Agent 的权限不能超过你本人的审批权限</li>
        </ul>
      </div>
    </div>
  )
}
