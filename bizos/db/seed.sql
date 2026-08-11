-- ═══ 种子数据 ═══
-- BizOS Core MVP v2

-- ─── 用户 ───
INSERT INTO users (id, name, email, role, department, on_leave) VALUES
  ('a0000000-0000-0000-0000-000000000001','张伟',   'zhangwei@corp.com', 'employee',         '研发中心',   false),
  ('a0000000-0000-0000-0000-000000000002','李强',   'liqiang@corp.com',  'manager',          '研发中心',   true),
  ('a0000000-0000-0000-0000-000000000003','王敏',   'wangmin@corp.com',  'manager',          '研发中心',   false),
  ('a0000000-0000-0000-0000-000000000004','赵建国', 'zhaojg@corp.com',   'director',         '研发中心',   false),
  ('a0000000-0000-0000-0000-000000000005','孙丽',   'sunli@corp.com',    'hr',               '人力资源部', false),
  ('a0000000-0000-0000-0000-000000000006','周涛',   'zhoutao@corp.com',  'finance',          '财务中心',   false),
  ('a0000000-0000-0000-0000-000000000007','刘华',   'liuhua@corp.com',   'cfo',              '财务中心',   false),
  ('a0000000-0000-0000-0000-000000000008','陈静',   'chenjing@corp.com', 'employee',         '采购部',     false),
  ('a0000000-0000-0000-0000-000000000009','吴磊',   'wulei@corp.com',    'it_lead',          '研发中心',   false),
  ('a0000000-0000-0000-0000-00000000000a','郑芳',   'zhengfang@corp.com','procurement',      '采购部',     false),
  ('a0000000-0000-0000-0000-00000000000b','马涛',   'matao@corp.com',    'finance_director', '财务中心',   false);

-- 汇报关系
UPDATE users SET manager_id='a0000000-0000-0000-0000-000000000002'
  WHERE id='a0000000-0000-0000-0000-000000000001';
UPDATE users SET manager_id='a0000000-0000-0000-0000-000000000004'
  WHERE id IN ('a0000000-0000-0000-0000-000000000002',
               'a0000000-0000-0000-0000-000000000003',
               'a0000000-0000-0000-0000-000000000009');
UPDATE users SET manager_id='a0000000-0000-0000-0000-00000000000a'
  WHERE id='a0000000-0000-0000-0000-000000000008';

-- 李强休假，代理人王敏
UPDATE users SET delegate_id='a0000000-0000-0000-0000-000000000003'
  WHERE id='a0000000-0000-0000-0000-000000000002';

-- ─── 流程模板：请假申请 ───
INSERT INTO process_templates
  (id, name, description, category, owner_id, current_version, status)
VALUES (
  'b0000000-0000-0000-0000-000000000001',
  '请假申请',
  '适用于年假、病假、事假等各类假期申请。3天以上需 HR 备案。',
  'leave',
  'a0000000-0000-0000-0000-000000000005',  -- 孙丽（HR）
  1,
  'published'
);

INSERT INTO template_versions
  (template_id, version, name, description, nodes, fields, rules, change_note, published_at, published_by)
VALUES (
  'b0000000-0000-0000-0000-000000000001',
  1,
  '请假申请 v1',
  '标准请假流程：系统校验 → 直属上级审批 → HR 备案（3天+）→ 考勤更新',
  -- nodes
  '[
    {"seq":1,"kind":"auto",    "title":"系统校验假期余额",   "assignee_role":null,             "is_mandatory":true,  "condition":null},
    {"seq":2,"kind":"approval","title":"直属上级审批",        "assignee_role":"direct_manager", "is_mandatory":true,  "condition":null},
    {"seq":3,"kind":"approval","title":"HR 备案审批",         "assignee_role":"hr",             "is_mandatory":false, "condition":{"field":"days","op":"gte","value":3}},
    {"seq":4,"kind":"notify",  "title":"系统更新考勤记录",   "assignee_role":null,             "is_mandatory":true,  "condition":null}
  ]'::jsonb,
  -- fields
  '[
    {"name":"leave_type","label":"假期类型","type":"select","required":true,
     "options":["年假","病假","事假","婚假","产假","调休"]},
    {"name":"start_date","label":"开始日期","type":"date","required":true},
    {"name":"end_date",  "label":"结束日期","type":"date","required":true},
    {"name":"days",      "label":"请假天数","type":"number","required":true,"min":0.5},
    {"name":"reason",    "label":"申请原因","type":"textarea","required":false}
  ]'::jsonb,
  -- rules
  '[
    {"rule_id":"LEAVE-001","description":"年假余额不足时系统自动拒绝","mandatory":true},
    {"rule_id":"LEAVE-003","description":"3天以上需HR备案","mandatory":true},
    {"rule_id":"COMMON-002","description":"审批人在岗规则，自动转代理","mandatory":true}
  ]'::jsonb,
  '初始版本',
  NOW(),
  'a0000000-0000-0000-0000-000000000005'
);

-- ─── 流程模板：采购申请 ───
INSERT INTO process_templates
  (id, name, description, category, owner_id, current_version, status)
VALUES (
  'b0000000-0000-0000-0000-000000000002',
  '采购申请',
  '适用于物品、服务采购。5千以上需财务审核，5万以上需 CFO 审批。',
  'purchase',
  'a0000000-0000-0000-0000-00000000000a',  -- 郑芳（采购专员）
  1,
  'published'
);

INSERT INTO template_versions
  (template_id, version, name, description, nodes, fields, rules, change_note, published_at, published_by)
VALUES (
  'b0000000-0000-0000-0000-000000000002',
  1,
  '采购申请 v1',
  '标准采购流程：预算校验 → 直属上级 → 财务（5K+）→ CFO（50K+）→ 采购确认 → 通知',
  -- nodes
  '[
    {"seq":1,"kind":"auto",    "title":"预算充足性校验",       "assignee_role":null,              "is_mandatory":true,  "condition":null},
    {"seq":2,"kind":"approval","title":"直属上级审批",          "assignee_role":"direct_manager",  "is_mandatory":true,  "condition":null},
    {"seq":3,"kind":"approval","title":"财务审核",              "assignee_role":"finance",         "is_mandatory":false, "condition":{"field":"amount","op":"gte","value":5000}},
    {"seq":4,"kind":"approval","title":"CFO 审批",              "assignee_role":"cfo",             "is_mandatory":false, "condition":{"field":"amount","op":"gte","value":50000}},
    {"seq":5,"kind":"approval","title":"采购专员确认",          "assignee_role":"procurement",     "is_mandatory":true,  "condition":null},
    {"seq":6,"kind":"notify",  "title":"发送采购通知给供应商",  "assignee_role":null,              "is_mandatory":true,  "condition":null}
  ]'::jsonb,
  -- fields
  '[
    {"name":"item_name",   "label":"采购物品/服务","type":"text",    "required":true},
    {"name":"quantity",    "label":"数量",         "type":"number",  "required":true,"min":1},
    {"name":"amount",      "label":"金额（元）",   "type":"number",  "required":true,"min":0},
    {"name":"supplier",    "label":"供应商",        "type":"text",    "required":false},
    {"name":"justification","label":"采购理由",     "type":"textarea","required":true}
  ]'::jsonb,
  -- rules
  '[
    {"rule_id":"PO-001","description":"采购必须有预算来源","mandatory":true},
    {"rule_id":"PO-002","description":"5000元以上需财务审核","mandatory":true},
    {"rule_id":"PO-003","description":"50000元以上需CFO审批","mandatory":true}
  ]'::jsonb,
  '初始版本',
  NOW(),
  'a0000000-0000-0000-0000-00000000000a'
);

-- ─── 流程 Agent：王敏（manager）───
INSERT INTO process_agents (id, owner_id, name, is_active, mode, config_version)
VALUES (
  'c0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000003',  -- 王敏
  '王敏的流程助手',
  true,
  'auto',
  1
);

-- 王敏的 Agent 授权：请假申请，2天以内自动通过
INSERT INTO agent_authorizations
  (agent_id, template_id, is_active, can_approve, can_reject, conditions, description)
VALUES (
  'c0000000-0000-0000-0000-000000000001',
  'b0000000-0000-0000-0000-000000000001',
  true, true, false,
  '[{"field":"days","op":"lte","value":2}]'::jsonb,
  '**适用范围**：请假天数 ≤ 2 天的申请可自动批准。

**自动审批条件**：
- 请假天数不超过 2 天（含）
- 申请人为研发中心员工

**说明**：超过 2 天的请假申请须转人工审批，确保合理安排工作交接。'
);

-- ─── 流程 Agent：周涛（finance）───
INSERT INTO process_agents (id, owner_id, name, is_active, mode, config_version)
VALUES (
  'c0000000-0000-0000-0000-000000000002',
  'a0000000-0000-0000-0000-000000000006',  -- 周涛
  '周涛的财务审核助手',
  true,
  'auto',
  1
);

-- 周涛的 Agent 授权：采购申请，8000元以下自动通过
INSERT INTO agent_authorizations
  (agent_id, template_id, is_active, can_approve, can_reject,
   max_amount, amount_field, conditions, description)
VALUES (
  'c0000000-0000-0000-0000-000000000002',
  'b0000000-0000-0000-0000-000000000002',
  true, true, false,
  8000,
  'amount',
  '[{"field":"amount","op":"lte","value":8000}]'::jsonb,
  '**适用范围**：采购金额 ≤ ¥8,000 的申请可自动完成财务审核。

**自动审批条件**：
- 采购金额不超过 8,000 元（含）
- 需有明确的采购理由
- 供应商信息已填写（建议）

**说明**：金额超过 ¥8,000 的采购须转人工财务审核，确保合规性与预算控制。'
);
