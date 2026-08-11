# BizOS Core MVP

极简版 AI Native BPM：用户说一句话 → AI 读规则生成流程 → 流程在 PostgreSQL 状态机中执行 → 完成后归档为案例供下次参考。

技术栈：**PostgreSQL + Next.js 15 + Claude Sonnet 4.6 + Markdown 规则**。

## 运行前必做

`.env.local` 里的 `ANTHROPIC_API_KEY` 目前是空的，**必须填上你的 key**，否则「生成流程」会返回 500（认证失败）。

```bash
# .env.local
DATABASE_URL=postgresql://postgres:password@localhost:5432/db_name
ANTHROPIC_API_KEY=sk-ant-...   # ← 填这里
RULES_DIR=rules
```

## 启动

```bash
pnpm install          # 依赖已装好，重装用
pnpm db:reset         # 建表 + 灌种子数据（用 node pg 执行，无需 psql）
pnpm dev              # 起服务，默认 http://localhost:3000
```

## 自检

```bash
node scripts/verify-rules.mjs   # 12 个规则边界值测试，改规则后必跑
pnpm typecheck                  # tsc --noEmit
```

## 目录

| 路径 | 说明 |
|------|------|
| `rules/**/*.md` | 规则库。frontmatter 给代码求值，正文给 AI 读 |
| `prompts/*.md` | 规划 Prompt |
| `db/schema.sql` `db/seed.sql` | 建表与种子（含「李强休假」测试场景） |
| `db/apply.mjs` | 执行 SQL 的脚本（替代 psql） |
| `lib/rules.ts` | 规则加载 / 求值 / 校验 —— 「规则不可绕过」 |
| `lib/planner.ts` | LLM 规划 + 校验重试闭环 —— 「AI 在边界内规划」 |
| `lib/engine.ts` | 流程推进状态机 —— 替代 Temporal |
| `lib/persist.ts` | 计划落库（processes / nodes / decisions / events 一个事务） |
| `lib/cases.ts` | 历史案例检索 |
| `app/(app)/` | 工作台 / 流程详情 / 规则库 / 案例库 |
| `app/api/` | 创建流程 / 审批 / 追加节点 / 切换用户 |

## 四条不可违反的约束

1. AI 生成的计划必须经 `validatePlan()` 校验，不通过就重生成
2. 规则机器可读（YAML frontmatter），不只依赖 LLM 读 Prompt
3. 决策记录 `reasoning` + `alternatives` 非空
4. 事件不可修改（`process_events` / `decisions` 上的 PostgreSQL RULE）

## 页面用法

1. 顶栏右上角「当前用户」下拉框切换身份（MVP 极简登录，写 cookie）
2. 工作台输入意图 → 生成流程 → 跳转详情页，流程处于 **待确认（draft）** 状态
3. 在待确认面板里可以：
   - **确认执行** —— 流程才真正开始跑（跑完 auto 节点，停在第一个审批）
   - **继续修改** —— 增加 / 删除节点
   - **重新生成** —— 可附一句补充要求让 AI 重规划（plan_version 递增，历史留痕）
   - **废弃** —— 放弃这个流程
4. 执行计划支持 **列表 / 流程图** 两种视图（流程图用 mermaid 渲染，按需加载）：
   审批节点画成判定菱形，通过↓下一步、拒绝→结束，节点按当前状态上色
5. 切到对应审批人 → 在「当前待办」区通过 / 拒绝
6. 流程走完自动归档，进入案例库

> AI 推理过程用 Markdown 渲染（`react-markdown` + `@tailwindcss/typography`），
> 列表、代码、加粗等条理清晰。

### 确认闸门与「规则不可绕过」

生成后不自动执行，多了一道人工确认。即使用户在 draft 阶段手动删掉了规则强制的审批节点，
**确认时会重跑 `validatePlan()`**，缺节点会被 422 拦下、流程停在 draft 不执行——
人工编辑不能绕过硬规则。
