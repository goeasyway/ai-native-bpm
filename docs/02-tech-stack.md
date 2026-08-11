# BizOS — 技术栈说明

> 本文描述**当前可运行的 Core MVP（`bizos/`）**实际使用的技术栈，以及完整愿景中的演进选型。  
> 原则：**能用更少组件验证原则，就不上重型中间件。**

---

## 1. 选型原则

做每个技术决策时，按顺序问：

1. **是否服务「原则级」问题？**  
   例如：规则不可绕过、事件不可删改、状态与进程解耦。
2. **不用它会怎样？**  
   多写 200 行能扛住 → 自己写；多写 3000 行且易错 → 用成熟组件。
3. **运维成本？**  
   MVP 团队 1–3 人、无专职 DevOps，需要专人盯的组件默认不做。
4. **是否锁死供应商？**  
   企业客户常要私有化；核心链路优先可自建方案。

---

## 2. 一图看懂：当前 MVP vs 完整愿景

```text
┌────────────────────────────────────────────────────────────┐
│  Core MVP（现在）                                           │
│                                                            │
│   Browser                                                  │
│      │                                                     │
│      ▼                                                     │
│   Next.js 15  ── 页面(RSC) + API Routes + 全部业务逻辑      │
│      │                                                     │
│      ├──▶ Claude API（规划模板 / Agent 审批理由）            │
│      ├──▶ rules/**/*.md（Markdown 规则库）                  │
│      └──▶ PostgreSQL 16（状态 · 事件 · 决策 · 模板 · Agent） │
│                                                            │
│   进程数：1    中间件：1    外部依赖：Claude API             │
└────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────┐
│  Full Vision（演进目标）                                     │
│                                                            │
│  Access → Intent → Planner → Runtime → Execution           │
│            │          │         │                          │
│         LLM        OPA      Temporal                       │
│                     │         │                            │
│              EventStore · PG · Redis · S3 · Vector · CH    │
│              OpenTelemetry · 私有化 K8s …                  │
└────────────────────────────────────────────────────────────┘
```

| 维度 | Core MVP | 完整愿景（目标态） |
|------|----------|-------------------|
| 服务进程 | 1（Next.js） | 多服务（intent / planner / workflow / audit…） |
| 工作流 | PostgreSQL 状态机 | Temporal |
| 规则 | Markdown + TS 求值 | OPA + Rego Bundle |
| 事件 | `process_events` 表 + DB RULE | EventStoreDB + 投影 |
| 案例检索 | SQL + JSONB 过滤 | pgvector → 必要时独立向量库 |
| AI 服务 | 同进程 Anthropic SDK | 独立服务 + Langfuse 等 |
| 部署 | 本地 PG + `pnpm dev` | Docker Compose → K8s |
| 月成本量级 | 约 $25–50 起 | $150 → $2,000+ |

---

## 3. Core MVP 技术栈（已实现）

### 3.1 总览

| 层级 | 选型 | 版本意向 | 职责 |
|------|------|----------|------|
| 语言 | TypeScript | 5.x | 全栈统一 |
| Web 框架 | Next.js App Router | 15.x | UI + BFF + 业务逻辑 |
| UI | React 19 + Tailwind CSS 3 | — | 界面与样式 |
| Markdown 渲染 | react-markdown + remark-gfm + @tailwindcss/typography | — | 决策理由、规则正文 |
| 流程图 | mermaid | 11.x | 执行计划可视化 |
| LLM | Claude（Anthropic SDK） | Sonnet 系列 | 模板辅助生成、Agent 推理文案 |
| 规则 | Markdown + gray-matter | — | 人机双读规则 |
| 校验 | Zod | 3.x | 结构化输出校验 |
| 数据库 | PostgreSQL | 16 | 单一事实存储 |
| 驱动 | `pg` | 8.x | 直连 SQL，无 ORM |
| 包管理 | pnpm | — | 依赖安装 |

**刻意不用的东西（MVP）：**  
ORM、Redux/Zustand、组件库全家桶、LangChain、Temporal、OPA、Redis、Kafka、独立向量库、Python 微服务。

### 3.2 为什么是「单进程 + 单库」

| 完整版拆分理由 | MVP 为什么合并 |
|----------------|----------------|
| AI 服务独立扩容 | 并发低，瓶颈在 LLM 延迟不在 CPU |
| OPA 物理隔离 | 规则求值纯函数、体积小，用代码路径隔离 + 单测兜底 |
| Temporal 长时可靠执行 | 审批流「人推一步走一步」，无长时定时/复杂补偿 |
| 多存储各司其职 | 一张 PG 用 JSONB + RULE + 事务覆盖当前需求 |

**推翻信号：** 见下文「升级路径」。

### 3.3 模块映射（仓库内）

```text
bizos/
├── app/                  # 页面与 API Routes
│   ├── (app)/            # 工作台 · 模板 · 流程 · Agent 配置
│   └── api/              # REST：templates / processes / agents
├── components/           # UI 组件（审批区、流程图、偏差标记等）
├── lib/
│   ├── template-engine.ts   # 模板 CRUD、发布、实例化
│   ├── template-planner.ts  # AI 辅助生成/修改模板
│   ├── engine.ts            # 流程状态机、事件、偏差
│   ├── agent-engine.ts      # Agent 授权求值与自动审批
│   ├── queries.ts           # RSC 读模型查询
│   ├── auth.ts              # MVP 用户切换（cookie）
│   ├── db.ts                # 连接池
│   └── types.ts             # 共享类型
├── rules/                # 业务规则 Markdown 库
├── prompts/              # 规划相关 Prompt
├── db/
│   ├── schema.sql        # 表结构（含不可变约束）
│   ├── seed.sql          # 演示数据
│   └── apply.mjs         # 一键建库灌数
└── scripts/verify-rules.mjs
```

### 3.4 数据层设计要点

核心表（概念级）：

| 表 | 作用 |
|----|------|
| `users` | 用户、角色、汇报线、代理（不在岗） |
| `process_templates` / `template_versions` | 模板与不可变版本快照 |
| `processes` / `process_nodes` | 实例与节点（含偏差标记） |
| `process_events` | Append-only 事件流 |
| `decisions` | 决策/推理账本 |
| `approval_records` | 人工/Agent 审批记录 |
| `process_deviations` | 模板 vs 实际路径偏差 |
| `process_agents` / `agent_authorizations` | Agent 与按模板授权 |

**不可变保证（数据库层）：** 对 `process_events`、`decisions` 等使用 PostgreSQL `RULE` 禁止 `UPDATE`/`DELETE`，避免应用层漏写审计。

**事务边界：** 推进节点、写事件、写审批记录在同一事务内完成，保证「状态」与「账本」一致。

### 3.5 规则系统

```text
rules/
├── _common/     # 职责分离、代理与在岗等
├── leave/       # 请假
└── purchase/    # 采购
```

单文件形态示意：

```markdown
---
id: LEAVE-003
title: 连续 5 天以上年假需部门总监审批
applies_when:
  leave_type: annual
  days: { gte: 5 }
requires:
  - role: department_director
    reason: 连续 5 天以上年假
---

## 规则说明

年假连续 5 天及以上会对团队排期产生实质影响……
（自然语言给 LLM；frontmatter 给代码）
```

校验闭环：

```text
求值 applies_when → 得到必需节点
    → AI / 人工编辑计划
    → validatePlan() 检查必需节点是否齐全
    → 失败则拒绝落库或要求重生成
```

自检：`node scripts/verify-rules.mjs`（边界值单测，改规则必跑）。

### 3.6 LLM 使用方式

| 场景 | 是否调用 LLM | 说明 |
|------|--------------|------|
| Agent 能否自动批 | **否** | 纯条件求值（金额、字段、授权范围） |
| Agent 审批理由 | 是 | 在已判定可自动批之后生成可审计文案 |
| 模板生成 / 演进建议 | 是 | 辅助 Owner，**发布仍需人审** |
| 硬规则放行 | **否** | 永远不靠 Prompt「自觉」 |

调用约定（实践要求）：

- `temperature = 0`（或极低）降低漂移  
- 结构化输出（工具调用 / Zod）  
- 记录 `model_id` + prompt 版本，写入审批/决策记录  

### 3.7 前端与交互（MVP）

| 能力 | 实现 |
|------|------|
| 身份 | 顶栏切换用户写 cookie（演示用，非生产鉴权） |
| 模板 | 列表 / 创建 / 编辑 / 提交审核 / 发布 / 演进分析 |
| 流程 | 从模板发起、待办审批、追加节点、取消、事件时间线 |
| Agent | 模式与按模板授权配置 |
| 可视化 | 列表 + Mermaid 流程图双视图 |

### 3.8 本地运行（摘要）

```bash
cd bizos
pnpm install
# 配置 .env.local：DATABASE_URL、ANTHROPIC_API_KEY
pnpm db:reset    # 建表 + 种子
pnpm dev         # http://localhost:3000
pnpm verify:rules
pnpm typecheck
```

依赖清单以 `bizos/package.json` 为准；保持**少依赖、可读 SQL、可跑规则单测**是当前工程文化。

---

## 4. 关键取舍（ADR 摘要）

| ID | 决策 | 放弃 | 何时推翻 |
|----|------|------|----------|
| A1 | PG 状态机推进流程 | Temporal | 需要长时定时、并行汇聚、跨系统补偿 |
| A2 | Markdown 规则 + TS 校验 | OPA | 规则 >50、复杂组合、强治理配置台 |
| A3 | 事件表 + RULE | EventStoreDB | 事件量级与多消费者回放成为刚需 |
| A4 | SQL 案例检索 | 向量库 | 类型多、需跨类型语义借鉴 |
| A5 | 无 ORM 直写 SQL | Prisma 等 | 表规模与协作成本明显上升 |
| A6 | 同进程调 Claude | 独立 AI 服务 | 多语言生态、独立扩容、多产品复用 |
| A7 | 模板约束入口 | 完全自由意图入口 | 治理闭环与审计已被业务验证 |

完整愿景中的 ADR（Temporal、OPA 物理隔离等）仍然有效，作为**升级方向**而非当前必装件。内部详细讨论见 `docs/02-架构设计/04-关键设计决策.md`。

---

## 5. 完整愿景技术栈地图

> 下列组件是**目标架构**，按版本计划引入，不是当前仓库默认依赖。

### 5.1 分层

| 层 | 候选技术 | 职责 |
|----|----------|------|
| 接入 | Next.js、REST、SSE/WebSocket、Webhook | 入口与实时 |
| 意图 | LLM + 结构化解析 | 自然语言 → Intent/Facts |
| 规划 | LLM Planner + OPA + 风险评分 | 约束内生成计划 |
| 运行时 | Temporal | 持久化工作流、Signal、重试 |
| 执行 | Workers、工具调用、后续 RPA/沙箱 | 真正干活 |
| 存储 | PG、EventStore、Redis、对象存储、向量、分析库 | 各存其职 |
| 观测 | OpenTelemetry、Prometheus、Langfuse | 链路、成本、审计 |

### 5.2 与原则的绑定

| 原则 | 技术抓手 |
|------|----------|
| 规则不可绕过 | 独立规则引擎 / 确定性校验路径 |
| 事件不可删改 | Append-only 存储 + 权限与 RULE |
| 状态与容器解耦 | 状态只在 DB / Workflow 服务，Worker 无状态 |
| 决策可解释 | 决策账本字段强制 + 模型/Prompt 版本 |
| 可固化 | 证据包生成与内容哈希 |

### 5.3 成本量级（粗估，随用量变）

| 阶段 | 量级 | 主要成本项 |
|------|------|------------|
| Core MVP | ~$25–50/月 | Claude + 托管 PG/应用 |
| 增强期 | ~$100–400/月 | LLM 增长 + 观测 + 通知 |
| 规模化 | $2,000+/月 | 集群、分析、自动化执行、多环境 |

控制手段：按流程成本告警、规则文本按类型裁剪注入、缓存重复意图解析、配额硬限制。

---

## 6. 升级路径（组件级）

按「出现信号再引入」，避免过早平台化：

```text
现在
  Next.js + PostgreSQL + Markdown Rules + Claude
    │
    ├─ 规则复杂化 ──────────────▶ OPA + Git Bundle
    ├─ 长时/并行/补偿 ──────────▶ Temporal
    ├─ 多服务事件风暴 ──────────▶ Kafka / NATS
    ├─ 案例语义检索 ────────────▶ pgvector → Qdrant
    ├─ LLM 可观测 / 成本归因 ───▶ Langfuse
    ├─ 分析报表 ────────────────▶ DuckDB / ClickHouse
    ├─ 附件与 OCR ──────────────▶ S3/MinIO + 文档管道
    └─ 生产隔离与弹性 ──────────▶ Docker Compose → K8s
```

每条升级的**触发条件**写在 [版本开发计划](./03-roadmap.md)，避免「因为流行而引入」。

---

## 7. 安全与合规基线（公开承诺方向）

| 主题 | MVP 现状 | 目标 |
|------|----------|------|
| 认证 | 演示用用户切换 | SSO / OIDC |
| 授权 | 角色字段 + 接口校验 | 细粒度 ACL / 多租户 RLS |
| 密钥 | 本地 env | 密钥管理与轮转 |
| 审计 | 事件 + 审批记录 + 决策 | 证据包导出、保留策略 |
| 数据驻留 | 依赖云厂商 LLM | 可选私有化模型 |
| 供应链 | lockfile | CI 扫描与依赖策略 |

开源发布时会补充 `SECURITY.md` 与漏洞披露方式（随仓库首发完善）。

---

## 8. 参考

| 文档 | 内容 |
|------|------|
| [概念设计](./01-concept-design.md) | 为什么这样设计 |
| [版本计划](./03-roadmap.md) | 何时引入何组件 |