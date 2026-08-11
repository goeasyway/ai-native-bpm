# BizOS — AI Native BPM

**BizOS**（Business Operating System）是一个 AI Native 的业务流程操作系统。

它不是「给传统 BPM 加个 AI 助手」，而是重新定义流程如何**生成、治理与演进**：

- 由流程 Owner 管理**模板**
- 员工在模板约束下发起**实例**
- 人工与**个人 Process Agent** 协同审批
- 根据真实运行**偏差**持续迭代模板
- 全程留下可审计的决策与事件

> **一句话：** 先让流程可治理，再让审批可自动化；先积累可信记录，再逐步扩大 AI 的自主空间。

---

## 当前状态

| 项目 | 说明 |
|------|------|
| 版本 | **v0.1 Core MVP**（已实现于 `bizos/`） |
| 下一阶段 | [v0.2 Hardening](./docs/03-roadmap.md) — 开源包装、Compose、CI、可演示 |
| 技术栈 | Next.js 15 · PostgreSQL 16 · Claude · Markdown 规则 |
| 形态 | 单应用进程，无 Temporal / OPA / Kafka |

```text
v0.1 Core MVP ──▶ v0.2 Hardening ──▶ v0.3 Intelligence ──▶ v0.4 Scale ──▶ v1.0
   ✅ 已实现          下一步              中期               条件触发        目标
```

---

## 为什么做这件事

传统 BPM 假设「流程是设计者预先画好的路径」。现实中：

| 过去 | 现在 |
|------|------|
| 业务变化慢于流程设计 | 业务变化远超改版速度 |
| 例外可以线下消化 | 例外成为常态 |
| 合规靠人盯 | 审计要求可解释、可追溯 |

另一极端——每人用自然语言临时发明一套流程——又无法治理与审计。

BizOS 选择**桥梁路径**：

```text
传统 BPM                     BizOS MVP                        远期 AI Native BPM
────────                     ─────────                        ──────────────────
固定模板强制执行     →        模板约束下的有限动态      →       意图驱动的动态规划
规则硬编码在图里     →        规则与 AI 分离校验        →       策略引擎 + AI 规划闭环
人走完所有审批       →        人 + 个人 Agent 协同      →       多 Agent 协作执行
改模板靠项目上线     →        偏差驱动 Owner 迭代       →       流程谱系与知识闭环
```

完整理念见 [概念设计](./docs/01-concept-design.md)。

---

## 八条设计原则（宪法）

架构与实现冲突时：**改实现，不改原则**。

| # | 原则 | 含义 |
|---|------|------|
| 1 | 业务意图优先 | 用户描述目标，而不是先钻进流程图 |
| 2 | 流程可实时演化 | 运行中可增删节点；变更是版本演化，不是覆盖历史 |
| 3 | 支持 Fork 与方案探索 | 可对比路径，保留未选方案的理由 |
| 4 | 结束后可固化 | 生成可验证的证据包 |
| 5 | **规则不可被 AI 绕过** | 规则由代码求值；AI 只能在边界内规划 |
| 6 | 决策必须可解释 | 推理链、命中规则、备选方案、模型/Prompt 版本 |
| 7 | 事件不可删改 | Append-only 事件流 |
| 8 | 状态与容器解耦 | 流程状态不依赖进程内存 |

---

## 仓库结构

```text
ai-native-bpm/
├── README.md                 # 本文件
├── docs/                     # 公开设计文档
│   ├── 01-concept-design.md  # 概念与原则
│   ├── 02-tech-stack.md      # 技术栈与 ADR
│   └── 03-roadmap.md         # 版本计划与里程碑
└── bizos/                    # 可运行的 Core MVP
    ├── app/                  # Next.js 页面 + API Routes
    ├── components/           # UI（审批区、流程图、偏差标记等）
    ├── lib/                  # 模板 / 状态机 / Agent / 查询
    ├── rules/                # Markdown 业务规则库
    ├── prompts/              # 规划相关 Prompt
    ├── db/                   # schema.sql · seed.sql · apply.mjs
    └── scripts/              # verify-rules 等自检
```

---

## 快速开始

### 前置条件

- Node.js 20+
- [pnpm](https://pnpm.io/)
- PostgreSQL 16
- [Anthropic API Key](https://console.anthropic.com/)（模板 AI 生成 / Agent 理由需要）

### 安装与启动

```bash
cd bizos
pnpm install

# 配置环境变量（可从示例复制）
cp .env.example .env.local
# 编辑 .env.local：
#   DATABASE_URL=postgresql://user:pass@localhost:5432/bizos
#   ANTHROPIC_API_KEY=sk-ant-...

pnpm db:reset    # 建表 + 演示种子数据
pnpm dev         # http://localhost:3000
```

### 自检

```bash
cd bizos
pnpm verify:rules   # 规则边界值测试（改规则后必跑）
pnpm typecheck      # TypeScript 检查
```

更细的运行说明见 [`bizos/README.md`](./bizos/README.md)。

---

## Core MVP 能做什么

| 能力 | 说明 |
|------|------|
| **流程模板生命周期** | 草稿 → 审核 → 发布 → 版本快照 |
| **基于模板发起实例** | 表单字段、条件节点、强制规则 |
| **角色解析审批人** | 含不在岗代理、职责分离上移 |
| **状态机推进** | 通过 / 拒绝 / 取消 / 追加节点 |
| **个人 Process Agent** | `suggest` / `auto` / `disabled` 三种模式 |
| **Agent 授权** | 条件求值 + 可审计理由（超权禁止自动批） |
| **偏差记录** | 模板路径 vs 实际路径，驱动 Owner 迭代 |
| **Markdown 规则库** | YAML frontmatter 给代码，正文给 LLM |
| **AI 辅助模板** | 生成 / 修改 / 演进分析（发布仍需人审） |
| **演示多用户** | 顶栏切换身份（Cookie，非生产鉴权） |

### 演示场景

种子数据包含组织与两条主模板：

- **请假申请**（年假 / 病假 / 事假，含总监与 HR 规则）
- **采购申请**（金额阈值、供应商、IT 类目、预算外）

内置「李强休假 → 代理人王敏」等角色解析场景。规则清单见 [`bizos/rules/README.md`](./bizos/rules/README.md)。

### 建议走查路径

1. 打开 http://localhost:3000，顶栏切换当前用户  
2. **工作台** → 选已发布模板 → 填写业务数据发起流程  
3. 切到审批人 → **待办** 中通过 / 拒绝；观察 Agent 自动批（若已授权）  
4. **模板** 页查看生命周期；Owner 可 AI 辅助创建 / 演进分析  
5. **Agent** 页配置模式与按模板授权  
6. 流程详情查看事件流、审批记录、偏差标记与 Mermaid 流程图  

---

## 架构一览（MVP）

```text
Browser
   │
   ▼
Next.js 15  ── 页面(RSC) + API Routes + 全部业务逻辑
   │
   ├──▶ Claude API（模板辅助生成 · Agent 审批文案）
   ├──▶ rules/**/*.md（Markdown 规则库）
   └──▶ PostgreSQL 16（状态 · 事件 · 决策 · 模板 · Agent）

进程数：1    中间件：1    外部依赖：Claude API
```

### 规则与 AI 的分界（最重要）

```text
1. 规则求值        → 硬约束（代码算，LLM 影响不了）
2. AI 在约束内工作 → 生成计划 / 审批理由
3. 再次校验        → 不通过则拒绝或重试
4. 落库与记账      → 事件、决策、审批记录可审计
```

> AI 可以建议路径，但不能定义合规边界。

### 关键模块

| 路径 | 职责 |
|------|------|
| `lib/template-engine.ts` | 模板 CRUD、发布、实例化 |
| `lib/template-planner.ts` | AI 辅助生成 / 修改 / 分析 |
| `lib/engine.ts` | 流程状态机、事件、偏差 |
| `lib/agent-engine.ts` | Agent 授权求值与自动审批 |
| `lib/queries.ts` | RSC 读模型 |
| `lib/auth.ts` | MVP 用户切换（Cookie） |

技术细节与升级路径见 [技术栈说明](./docs/02-tech-stack.md)。

---

## 已知限制（诚实清单）

| 限制 | 说明 |
|------|------|
| 非生产鉴权 | Cookie 用户切换，无 SSO |
| 通知 | 无真实邮件 / IM |
| 并行节点 | 以串行为主 |
| 规则表达力 | 轻量条件算子，非完整 Rego |
| 自由意图入口 | 不开放「无模板纯自然语言建流程」 |
| 多租户 | 无 |
| 测试 | 规则自检 + 手工验收为主，E2E 待补 |

这些是**有意收敛**，不是遗忘。扩展节奏见路线图。

---

## 文档导航

| 你想了解 | 文档 |
|----------|------|
| 我们相信什么、对象模型、Agent 与偏差 | [概念设计](./docs/01-concept-design.md) |
| 当前技术栈、ADR、何时引入重型组件 | [技术栈说明](./docs/02-tech-stack.md) |
| 做到哪、下一步、明确不做 | [版本开发计划](./docs/03-roadmap.md) |
| 如何本地跑起来 | [`bizos/README.md`](./bizos/README.md) |
| 规则格式与清单 | [`bizos/rules/README.md`](./bizos/rules/README.md) |

---

## 路线图摘要

| 版本 | 主题 | 状态 |
|------|------|------|
| **v0.1** | Core MVP：治理闭环可运行 | ✅ |
| **v0.2** | Hardening：README / License / Compose / CI / 冒烟测试 | 下一步 |
| **v0.3** | Intelligence：案例回流、通知、登录、LLM 可观测 | 中期 |
| **v0.4** | Scale Runtime：Temporal / OPA / 事件总线（信号触发） | 条件触发 |
| **v1.0** | 可自托管试点的开源发行版 | 目标 |

**明确不做：** 拖拽流程图编辑器作为主形态、大而全低代码、自研 LLM / 通用工作流引擎、让 AI 无人审改生产规则。

---

## 贡献与协作

项目按 **Build in Public** 推进：每个阶段有进入条件与完成定义（DoD），条件未满足不提前引入重型基础设施。

当前优先欢迎：

- 文档与 walkthrough 改进  
- 规则样例与边界测试  
- 冒烟 / 集成测试  
- 无障碍与体验小修  

原则级变更请先开 Issue 讨论，再改代码。开源协作文件（`LICENSE`、`CONTRIBUTING`、`SECURITY` 等）计划在 v0.2 补齐。

---

## License

待定（v0.2 开源包装阶段确定）。在此之前请将本仓库视为**内部 / 预览**用途。
