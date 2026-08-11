#!/usr/bin/env node
/**
 * 规则自检脚本 —— 不依赖数据库和 LLM，纯验证规则定义是否符合预期
 * 用法: node starter/verify-rules.mjs
 *
 * 每次修改 rules/ 下的文件后运行这个。
 * 它是 CI 里应该跑的第一个测试。
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

// ── 极简 frontmatter 解析（不依赖 gray-matter，方便独立运行）──
function parseFrontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/)
  if (!m) return null
  const obj = {}
  const lines = m[1].split('\n')
  let i = 0
  const parseValue = (v) => {
    v = v.trim()
    if (v === 'true') return true
    if (v === 'false') return false
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v)
    if (v.startsWith('{') || v.startsWith('[')) {
      // YAML flow 风格 → JSON：给裸词加引号（数字/布尔除外）
      const json = v
        .replace(/([{,[]\s*)([A-Za-z_][\w-]*)(\s*:)/g, '$1"$2"$3')   // key
        .replace(/(:\s*|\[\s*|,\s*)([A-Za-z_][\w-]*)(?=\s*[,\]}])/g,
                 (m, pre, word) => ['true','false','null'].includes(word) ? m : `${pre}"${word}"`)
      try { return JSON.parse(json) } catch { return v }
    }
    return v.replace(/^["']|["']$/g, '')
  }
  const parseBlock = (indent) => {
    const result = {}
    while (i < lines.length) {
      const line = lines[i]
      if (!line.trim() || line.trim().startsWith('#')) { i++; continue }
      const curIndent = line.match(/^ */)[0].length
      if (curIndent < indent) break
      if (line.trim().startsWith('- ')) break
      const km = line.trim().match(/^([\w_]+):\s*(.*)$/)
      if (!km) { i++; continue }
      const [, key, rest] = km
      i++
      if (rest) { result[key] = parseValue(rest); continue }
      // 嵌套：可能是列表或对象
      if (i < lines.length && lines[i].trim().startsWith('- ')) {
        const arr = []
        while (i < lines.length && lines[i].trim().startsWith('- ')) {
          const itemIndent = lines[i].match(/^ */)[0].length
          const first = lines[i].trim().slice(2)
          i++
          const item = {}
          const fm = first.match(/^([\w_]+):\s*(.*)$/)
          if (fm) item[fm[1]] = parseValue(fm[2])
          while (i < lines.length) {
            const ind = lines[i].match(/^ */)[0].length
            if (ind <= itemIndent || lines[i].trim().startsWith('- ')) break
            const sm = lines[i].trim().match(/^([\w_]+):\s*(.*)$/)
            if (sm) item[sm[1]] = parseValue(sm[2])
            i++
          }
          arr.push(item)
        }
        result[key] = arr
      } else {
        result[key] = parseBlock(curIndent + 1)
      }
    }
    return result
  }
  return parseBlock(0)
}

function loadRules(scope) {
  const rules = []
  for (const dir of ['_common', scope]) {
    const p = join('rules', dir)
    if (!existsSync(p)) continue
    for (const f of readdirSync(p).filter(x => x.endsWith('.md') && x !== 'README.md').sort()) {
      const fm = parseFrontmatter(readFileSync(join(p, f), 'utf-8'))
      if (!fm) { console.error(`❌ 缺少 frontmatter: ${dir}/${f}`); process.exit(1) }
      if (!fm.id)  { console.error(`❌ 缺少 id: ${dir}/${f}`); process.exit(1) }
      rules.push({ ...fm, file: `${dir}/${f}` })
    }
  }
  return rules
}

function matchOne(c, v) {
  if (c === null || typeof c !== 'object') return v === c
  if ('eq'     in c) return v === c.eq
  if ('gte'    in c) return typeof v === 'number' && v >= c.gte
  if ('lte'    in c) return typeof v === 'number' && v <= c.lte
  if ('in'     in c) return Array.isArray(c.in) && c.in.includes(v)
  if ('exists' in c) return c.exists ? (v != null && v !== '') : (v == null || v === '')
  return false
}
const matches = (cond, facts) =>
  !cond || Object.entries(cond).every(([k, c]) => matchOne(c, facts[k]))

function evaluate(rules, facts) {
  const fired = [], byRole = new Map()
  for (const r of rules) {
    if (!matches(r.applies_when, facts)) continue
    fired.push(r.id)
    for (const req of r.requires ?? []) {
      const prev = byRole.get(req.role)
      if (prev) { prev.reason += '；' + req.reason; prev.rule_id += ',' + r.id }
      else byRole.set(req.role, { ...req, rule_id: r.id })
    }
  }
  return { fired, required: [...byRole.values()] }
}

// ══════════════════════════════════════════
// 测试用例
// ══════════════════════════════════════════
const L = loadRules('leave'), P = loadRules('purchase')

const TESTS = [
  ['年假 5 天（边界，必须触发总监）', L,
   { leave_type:'annual', days:5 }, ['LEAVE-003'], ['direct_manager','department_director']],
  ['年假 4 天（不触发总监）', L,
   { leave_type:'annual', days:4 }, [], ['direct_manager']],
  ['病假 5 天（触发 HR，不触发总监）', L,
   { leave_type:'sick', days:5 }, ['LEAVE-002'], ['direct_manager','hr']],
  ['病假 3 天（不触发 HR）', L,
   { leave_type:'sick', days:3 }, [], ['direct_manager']],
  ['事假 3 天（触发总监）', L,
   { leave_type:'personal', days:3 }, ['LEAVE-004'], ['direct_manager','department_director']],
  ['事假 2 天（不触发）', L,
   { leave_type:'personal', days:2 }, [], ['direct_manager']],
  ['病假 7 天跨月（HR 去重为 1 个）', L,
   { leave_type:'sick', days:7, crosses_month:true },
   ['LEAVE-002','LEAVE-005'], ['direct_manager','hr']],
  ['采购 5 万（边界，触发财务）', P,
   { amount:50000 }, ['PO-002'], ['direct_manager','finance']],
  ['采购 4.9 万（不触发财务）', P,
   { amount:49000 }, [], ['direct_manager']],
  ['采购 50 万（触发 CFO）', P,
   { amount:500000 }, ['PO-002','PO-003'], ['direct_manager','finance','cfo']],
  ['IT 采购 8.5 万', P,
   { amount:85000, category:'it_hardware' },
   ['PO-002','PO-005'], ['direct_manager','finance','it_lead']],
  ['新供应商 60 万预算外 IT（6 规则叠加）', P,
   { amount:600000, category:'it_software', is_new_vendor:true, is_budgeted:false },
   ['PO-002','PO-003','PO-004','PO-005','PO-006'],
   ['direct_manager','finance','cfo','procurement','it_lead','finance_director']],
]

let pass = 0, fail = 0
console.log(`\n加载规则：leave ${L.length} 条，purchase ${P.length} 条\n`)

for (const [name, rules, facts, mustFire, mustRoles] of TESTS) {
  const { fired, required } = evaluate(rules, facts)
  const roles = required.map(r => r.role)
  const ok = mustFire.every(f => fired.includes(f)) &&
             JSON.stringify([...roles].sort()) === JSON.stringify([...mustRoles].sort())
  if (ok) { pass++; console.log(`✅ ${name}`) }
  else {
    fail++
    console.log(`❌ ${name}`)
    console.log(`   实际命中: ${fired.join(', ')}`)
    console.log(`   实际角色: ${roles.join(', ')}`)
    console.log(`   期望角色: ${mustRoles.join(', ')}`)
  }
}

console.log(`\n${pass} 通过, ${fail} 失败\n`)
process.exit(fail > 0 ? 1 : 0)
