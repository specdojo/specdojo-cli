// 表示ページの章・列・ラベルをひととおり通す YAML。英語の出力に日本語が残らないことを
// 確かめるため、データはすべて ASCII にする。鍵は docs/ja/ からの相対パス。
export const YAML_PAGES_LOCALE_FIXTURE: Readonly<Record<string, string>> = {
  "gl-shop.yaml": `id: gl-shop
type: glossary
title: Shop glossary
status: draft
rulebook: none
locale: en
terms:
  - id: tm-money
    term: Money
    definition: Terms about money
  - id: tm-cash
    term: Cash
    category: tm-money
    englishName: cash
    aliases: [notes, coins]
    definition: Notes and coins
    notes: Counted at closing
    example: Pay in cash
    source: https://example.com/cash
    relatedTerms: [tm-credit, tm-unknown]
  - id: tm-credit
    term: Credit
    category: tm-money
    aliases: [tab]
    definition: Payment on a later day
  - id: tm-shelf
    term: Shelf
    definition: Where goods are placed
`,
  "ifx-index.yaml": `# yaml-language-server: $schema=../schema.yaml
id: ifx-index
type: api
title: Interfaces
status: draft
rulebook: specdojo:ifx-index-rulebook
# Scope of the list
interfaces:
  # Purpose of the first interface
  - name: Order
    source: register
    target: head office
    direction: source_to_target
    kind: API
    format: JSON
    timing: on order
    error_handling: retry
    spec_ref: ifx-api-order
    # _UNDECIDED_: authentication
    # _TODO_: rate limit
  # One note
  - name: Print
    source: register
    target: printer
    direction: target_to_source
    kind: API
    format: TBD
    timing: on payment
    spec_ref: TBD
  - name: Stock
    source: register
    target: warehouse
    direction: bidirectional
    kind: API
    format: CSV
    timing: daily
  - name: Other
    source: register
    target: elsewhere
    direction: unknown
    kind: API
    format: CSV
    timing: daily
`,
  "templates/dct-shop-template.yaml": `id: specdojo:dct-shop-template
type: template
status: draft
title: Shop catalog
rulebook: specdojo:dct-rulebook
domain: shop
base_path: /docs/ja/shop
groups:
  - name: Sales
    base_path: 010-sales
    note: Sales documents
    deliverables:
      - local_id: br-_TERM_
        instance_id_pattern: br-*
        name: Rules
        kind: work
        depends_on: [prj-overview]
        overview: Sales rules
        done_criteria:
          - text: Rules are complete
            roles: [BA]
            viewpoint: vp-ba
      - local_id: br-index
        name: Rule index
        kind: generated
        overview: Rule list
  - base_path: 020-stock
    deliverables:
      - local_id: bes-stock
        name: Stock
        kind: work
        overview: Stock events
`,
  "templates/pm-roles-template.yaml": `id: specdojo:pm-roles-template
type: template
status: draft
roles: []
`,
  "bdd-order.yaml": `id: bdd-order
type: data
title: Order data
status: draft
entities:
  - logical_name: Order
    physical_name: order
    description: One order
    key_fields: [order_id]
    schema_ref: order.schema.yaml
    type_ref: Order
    glossary_term_id: tm-order
    related_terms: [tm-cash]
    fields:
      - logical_name: Order ID
        physical_name: order_id
        description: Identifier
        type: string
        unit: none
        constraints: unique
        allowed_values: [a, b]
        allowed_values_detailed: [{ value: a, label: A }]
        example: a
        glossary_term_id: tm-order
`,
  "pm-roles.yaml": `id: pm-roles
type: project
title: Roles
status: draft
roles:
  - { code: DEV, name: Developer, project_note: Builds the shop }
`,
  "pm-members.yaml": `id: pm-members
type: project
title: Members
status: draft
members:
  - nickname: alex
    display_name: Alex
    roles: [DEV]
    type: human
    focus: sales
    note: part time
rules: [Ask before a release]
`,
  "tml-index.yaml": `id: tml-index
type: project
title: Timeline
status: draft
planned_start_date: "2026-01-05"
notes: First release
tracks:
  - track: launch
    domains: [shop]
    catalog_status: ready
    catalog_duration_estimate_days: 2
    order: 1
    parallel_group: a
    depends_on: []
    note: first
`,
  "sch-milestones.yaml": `id: sch-milestones
type: project
kind: milestones
title: Milestones
status: draft
milestones:
  - id: M-1
    name: Launch
    artifact_name: prj-overview
    depends_on: [T-1]
    owner: PM
    date_hint: "2026-02-01"
    tags: [release]
    notes: first
tasks:
  - { id: T-1, name: Plan, owner: PM, depends_on: [] }
`,
  "pm-review-viewpoints.yaml": `id: pm-review-viewpoints
type: project
title: Viewpoints
status: draft
extends: specdojo:pm-review-viewpoints
categories: [{ id: quality, name: Quality }]
coverage_types: [{ id: rule, name: Rule, description: A rule, applies_to: [br] }]
severity_levels: [{ id: major, description: Must be fixed }]
verdict_definitions: [{ id: pass, description: Continue }]
viewpoints:
  - id: vp-ba
    role: BA
    category: quality
    title: Complete
    check: Are the rules complete
    evidence: rules
    default_severity: major
    evaluation: judgment
    document_kinds: { include: [br] }
    grade_targets: [deliverable]
    comparison_sources: [depends_on]
    coverage_types: [rule]
role_viewpoint_sets: [{ role: BA, viewpoints: [vp-ba] }]
disabled: { viewpoints: [vp-old] }
grade_rubric: { pass_score: 80 }
`,
  "dct-index.yaml": `id: dct-index
type: project
title: Catalog index
status: draft
project_id: prj-0009
size: small
groups:
  - name: Business
    domains: [{ domain: shop, name: Shop, overview: Shop documents }]
`,
  "dct-shop.yaml": `id: dct-shop
type: project
title: Shop catalog
status: draft
project_id: prj-0009
domain: shop
base_path: /docs/ja/shop
groups:
  - base_path: 010-sales
    note: Sales documents
    deliverables:
      - local_id: br-sales
        name: Sales rules
        kind: work
        depends_on: [prj-overview]
        overview: Sales rules
        path: br-sales.md
        rulebook: specdojo:br-rulebook
        brief: Write the rules
        note: Keep it short
        done_criteria:
          - { text: Rules are complete, roles: [BA], viewpoint: vp-ba }
`,
  "ifx-cmd-pay.yaml": `id: ifx-cmd-pay
type: api
title: Payment command
status: draft
command:
  executable: pay
  subcommands: [charge]
  purpose: Charge a card
  reference: https://example.com/pay
  version_constraint: ">=1"
  shell: false
arguments:
  - name: --amount
    kind: option
    position: 1
    required: true
    value_type: integer
    value_source: order
    description: Amount
    example: 100
streams:
  stdin: { mode: none, format: none, encoding: utf-8, description: Not used }
files:
  inputs: [{ path: in.json, format: JSON, encoding: utf-8, description: Request }]
  outputs: [{ path: out.json, format: JSON, encoding: utf-8, description: Receipt }]
exit_codes: [{ code: 0, meaning: Charged, category: success, retryable: false }]
authentication: { method: token }
execution: { timeout_seconds: 10 }
error_handling: { retry: once }
side_effects: [Charges the card]
`,
  "ifx-file-sales.yaml": `id: ifx-file-sales
type: api
title: Sales file
status: draft
source: register
target: head office
direction: source_to_target
format: CSV
timing: daily
files:
  - name: sales.csv
    location: out/
    description: Daily sales
    writer: register
    reader: head office
    format: CSV
    naming_rule: sales-date
    encoding: utf-8
    schema_ref: sales.schema.yaml
    required_fields: [date]
transport: { method: copy }
schema: { version: 1 }
error_handling: { retry: once }
verification:
  procedure: Compare totals
  file_checks: [row count]
  cases: [{ id: C-1, viewpoint: totals, expected: equal }]
open_decisions:
  - { id: D-1, topic: Retention, impact: storage, owner: PM, next_action: Ask }
`,
  "job-close.yaml": "id: job-close\nname: Close the shop\n",
};
