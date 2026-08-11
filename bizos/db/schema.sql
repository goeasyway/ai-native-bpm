-- ═══════════════════════════════════════════════════════════
-- BizOS Core MVP v2 — AI Native BPM
-- 模板约束 + Agent 审批 + 偏差追踪
-- PostgreSQL 16
-- ═══════════════════════════════════════════════════════════

DROP TABLE IF EXISTS agent_authorizations CASCADE;
DROP TABLE IF EXISTS process_agents CASCADE;
DROP TABLE IF EXISTS process_deviations CASCADE;
DROP TABLE IF EXISTS approval_records CASCADE;
DROP TABLE IF EXISTS decisions CASCADE;
DROP TABLE IF EXISTS process_events CASCADE;
DROP TABLE IF EXISTS process_nodes CASCADE;
DROP TABLE IF EXISTS processes CASCADE;
DROP TABLE IF EXISTS template_versions CASCADE;
DROP TABLE IF EXISTS process_templates CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ═══ 用户 ═══
CREATE TABLE users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  email       TEXT UNIQUE NOT NULL,
  role        TEXT NOT NULL,
  department  TEXT,
  manager_id  UUID REFERENCES users(id),
  on_leave    BOOLEAN NOT NULL DEFAULT FALSE,
  delegate_id UUID REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_dept ON users(department);

-- ═══ 流程模板 ═══
CREATE TABLE process_templates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  description     TEXT,
  category        TEXT NOT NULL,        -- 'leave', 'purchase', etc.
  owner_id        UUID NOT NULL REFERENCES users(id),
  current_version INT NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'draft', -- 'draft', 'pending_review', 'published', 'rejected', 'archived'
  has_pending_version BOOLEAN NOT NULL DEFAULT FALSE, -- 已发布模板是否有待审批的新版本
  review_comment  TEXT,               -- IT Lead 审批意见
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_templates_status ON process_templates(status);
CREATE INDEX idx_templates_owner  ON process_templates(owner_id);

-- ═══ 模板版本快照（发布后不可变）═══
CREATE TABLE template_versions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id  UUID NOT NULL REFERENCES process_templates(id),
  version      INT NOT NULL,
  name         TEXT NOT NULL,
  description  TEXT,
  -- 节点定义：[{seq, kind, title, assignee_role, is_mandatory, condition}]
  nodes        JSONB NOT NULL DEFAULT '[]',
  -- 表单字段定义：[{name, label, type, required, options?}]
  fields       JSONB NOT NULL DEFAULT '[]',
  -- 规则引用：[{rule_id, description, mandatory}]
  rules        JSONB NOT NULL DEFAULT '[]',
  change_note  TEXT,
  published_at TIMESTAMPTZ,
  published_by UUID REFERENCES users(id),
  UNIQUE(template_id, version)
);

-- ═══ 流程实例 ═══
CREATE TABLE processes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  serial_no        TEXT UNIQUE NOT NULL,
  template_id      UUID NOT NULL REFERENCES process_templates(id),
  template_version INT NOT NULL,
  title            TEXT NOT NULL,
  -- 业务数据（表单填写的字段）
  business_data    JSONB NOT NULL DEFAULT '{}',
  status           TEXT NOT NULL DEFAULT 'running',
  -- 'running' | 'waiting' | 'done' | 'rejected' | 'archived' | 'cancelled'
  current_seq      INT NOT NULL DEFAULT 0,
  initiated_by     UUID NOT NULL REFERENCES users(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at     TIMESTAMPTZ
);
CREATE INDEX idx_processes_template  ON processes(template_id, status);
CREATE INDEX idx_processes_initiator ON processes(initiated_by);
CREATE INDEX idx_processes_created   ON processes(created_at DESC);

-- ═══ 流程节点（从模板实例化，可有偏差）═══
CREATE TABLE process_nodes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  process_id       UUID NOT NULL REFERENCES processes(id) ON DELETE CASCADE,
  template_node_seq INT,              -- NULL 表示人工追加（偏差节点）
  seq              INT NOT NULL,
  kind             TEXT NOT NULL,     -- 'auto' | 'approval' | 'notify'
  title            TEXT NOT NULL,
  assignee_role    TEXT,
  assignee_id      UUID REFERENCES users(id),
  is_mandatory     BOOLEAN NOT NULL DEFAULT TRUE,
  is_deviation     BOOLEAN NOT NULL DEFAULT FALSE, -- 未在模板中定义
  deviation_reason TEXT,
  status           TEXT NOT NULL DEFAULT 'pending',
  -- 'pending' | 'active' | 'done' | 'rejected' | 'skipped'
  outcome          TEXT,              -- 'approved' | 'rejected' | 'skipped'
  acted_by         UUID REFERENCES users(id),
  executed_by_agent BOOLEAN NOT NULL DEFAULT FALSE,
  acted_at         TIMESTAMPTZ,
  comment          TEXT,
  skip_reason      TEXT,
  started_at       TIMESTAMPTZ,
  done_at          TIMESTAMPTZ,
  UNIQUE(process_id, seq)
);
CREATE INDEX idx_nodes_process  ON process_nodes(process_id, seq);
CREATE INDEX idx_nodes_assignee ON process_nodes(assignee_id) WHERE status = 'active';
CREATE INDEX idx_nodes_role     ON process_nodes(assignee_role) WHERE status = 'active';

-- ═══ 流程 Agent（每个审批人可配置一个）— 必须在 approval_records 之前 ═══
CREATE TABLE process_agents (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       UUID NOT NULL UNIQUE REFERENCES users(id),
  name           TEXT NOT NULL DEFAULT 'My Agent',
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  mode           TEXT NOT NULL DEFAULT 'suggest', -- 'suggest' | 'auto' | 'disabled'
  config_version INT NOT NULL DEFAULT 1,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══ Agent 授权规则（按模板配置）═══
CREATE TABLE agent_authorizations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id      UUID NOT NULL REFERENCES process_agents(id),
  template_id   UUID NOT NULL REFERENCES process_templates(id),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  can_approve   BOOLEAN NOT NULL DEFAULT TRUE,
  can_reject    BOOLEAN NOT NULL DEFAULT FALSE,
  max_amount    DECIMAL,             -- 金额上限（NULL = 不限）
  amount_field  TEXT,               -- business_data 中的金额字段名
  -- 自然语言规则描述（Markdown），供 Agent LLM 理解
  description   TEXT,
  -- 结构化条件（向下兼容保留）[{field, op, value}]
  conditions    JSONB NOT NULL DEFAULT '[]',
  daily_limit   INT DEFAULT 20,     -- 每日自动审批上限
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(agent_id, template_id)
);

-- ═══ 审批记录（不可变，完整审计）═══
CREATE TABLE approval_records (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  process_id             UUID NOT NULL REFERENCES processes(id),
  node_id                UUID NOT NULL REFERENCES process_nodes(id),
  approver_id            UUID NOT NULL REFERENCES users(id),
  executor_type          TEXT NOT NULL DEFAULT 'HUMAN',
  result                 TEXT NOT NULL,
  reasoning              TEXT NOT NULL,
  comment                TEXT,
  business_data_snapshot JSONB,
  rules_applied          JSONB,
  agent_id               UUID REFERENCES process_agents(id),
  agent_config_version   INT,
  template_version       INT,
  model_id               TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_approval_process ON approval_records(process_id, created_at);

-- ═══ 流程偏差记录 ═══
CREATE TABLE process_deviations (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  process_id       UUID NOT NULL REFERENCES processes(id),
  template_id      UUID NOT NULL REFERENCES process_templates(id),
  template_version INT NOT NULL,
  deviation_type   TEXT NOT NULL,
  description      TEXT NOT NULL,
  node_id          UUID REFERENCES process_nodes(id),
  initiated_by     UUID REFERENCES users(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_deviations_template ON process_deviations(template_id, deviation_type);
CREATE INDEX idx_deviations_process  ON process_deviations(process_id);

-- ═══ 流程事件流（不可变）═══
CREATE TABLE process_events (
  id         BIGSERIAL PRIMARY KEY,
  process_id UUID NOT NULL REFERENCES processes(id),
  event_type TEXT NOT NULL,
  payload    JSONB NOT NULL DEFAULT '{}',
  actor_id   UUID REFERENCES users(id),
  actor_type TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_events_process ON process_events(process_id, id);

CREATE RULE ev_no_update AS ON UPDATE TO process_events DO INSTEAD NOTHING;
CREATE RULE ev_no_delete AS ON DELETE TO process_events DO INSTEAD NOTHING;
CREATE RULE ar_no_update AS ON UPDATE TO approval_records DO INSTEAD NOTHING;
CREATE RULE ar_no_delete AS ON DELETE TO approval_records DO INSTEAD NOTHING;

-- ═══ 自动更新 updated_at ═══
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER processes_touch BEFORE UPDATE ON processes
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER templates_touch BEFORE UPDATE ON process_templates
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER agents_touch BEFORE UPDATE ON process_agents
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ═══ 流水号生成 ═══
DROP SEQUENCE IF EXISTS proc_seq CASCADE;
DROP SEQUENCE IF EXISTS leave_seq CASCADE;
DROP SEQUENCE IF EXISTS purchase_seq CASCADE;
DROP FUNCTION IF EXISTS next_serial(TEXT) CASCADE;
CREATE SEQUENCE proc_seq START 1;

CREATE OR REPLACE FUNCTION next_serial(category TEXT) RETURNS TEXT AS $$
DECLARE prefix TEXT; n BIGINT;
BEGIN
  CASE category
    WHEN 'leave'    THEN prefix := 'LEAVE';
    WHEN 'purchase' THEN prefix := 'PO';
    ELSE                 prefix := 'PROC';
  END CASE;
  n := nextval('proc_seq');
  RETURN prefix || '-' || to_char(NOW(), 'YYYY') || '-' || lpad(n::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;
