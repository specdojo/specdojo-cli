---
specdojo:
  id: specdojo:directory-layout-reference
  type: reference
  status: draft
  based_on:
    - specdojo:docs-structure-guide
  translated_from:
    locale: ja
    source_hash: cc31f70e667e5be63f3d036b740bfd1f88256b2a46d553a8b9501ce7de3853a3
    date: "2026-12-30"
---

# Directory Layout Reference

This reference lists, file by file, the standard directory structure of the project documents and kata in the project repository and of the product documents in the product repository.

**Scope**

- The structure of project documents under `docs/ja/projects/<project-id>/`
- The structure of product documents under `docs/ja/product/`
- The kata directories under `docs/ja/specdojo/` shared by both

**What you can look up here**

- The directories of each domain and cross-cutting area, and where representative files are placed in them

**Where to find details**

- The [[specdojo:docs-structure-guide|Documentation Structure Guide]] is the authoritative source for classification, life cycle, naming conventions, and structural policy (why things are placed this way). See the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the location of execution records. This reference limits itself to listing locations.
- See “Naming rules for directories and files” and “Structure of project documents” in the Documentation Structure Guide for the prefix numbers of directory names and the handling of cross-cutting directories.
- See the [Deliverables Reference](deliverables-reference.md) for the purpose and recommended filename of each deliverable, and the [[specdojo:waza-guide|Waza Guide]] for the repository structure from the CLI's point of view.

The trees in this reference are representative examples. The actual paths can be changed with the project settings in `.specdojo/specdojo.config.json`.

## 1. Default repository structure

This is an example layout of the separate-repository setup (the default). See “Choosing a setup” and “Separate-repository setup” in the Documentation Structure Guide for how to choose a setup and for the definition of the project repository.

```text
app1-workspace/
├── app1/                            # Product repository
│   ├── src/
│   └── docs/ja/product/             # Product documents
├── app1-specdojo/                   # Project repository
│   ├── .specdojo/
│   │   ├── specdojo.config.json
│   │   ├── agent-members.yaml       # Protected agent definitions shared across the repository
│   │   └── exec-defaults.yaml       # Provider startup and execution policy
│   └── docs/ja/
│       ├── specdojo/                # Kata
│       └── projects/<project-id>/   # Project documents and execution records
└── app1-specdojo-worktrees/         # Location of per-task worktrees (config init sets it from the repository name)
```

The following trees show the layout inside each repository separately. In a single-repository setup, put both trees under `docs/ja/` of one repository.

## 2. Structure of project documents

### 2.1. Kata

```text
docs/
├── ja/                                           # Japanese documents (multilingual support)
│   └── specdojo/
│       ├── philosophy/                           # Policies and concepts underlying the conventions
│       ├── guides/                               # Guides for creating documents
│       ├── references/                           # References for lookup and comparison
│       ├── standards/                            # Common standards and meta-conventions
│       ├── rulebooks/                            # Document writing conventions
│       ├── recipes/                              # Creation procedure for each deliverable
│       ├── samples/                              # Completed examples of deliverables
│       ├── templates/                            # Deliverable templates declared by rulebooks
│       ├── exec-templates/                       # Internal templates for generating plans/results
│       ├── defaults/                             # Default definitions read by the CLI (review viewpoints)
│       ├── schemas/                              # Language-specific document structure schemas
│       └── trash/                                # Storage of old documents that are not published
└── en/                                           # English documents (when an English version is placed)
```

### 2.2. Deliverable domains

```text
docs/ja/projects/
├── prj-0001/                                 # Project (ID)
│   ├── 010-deliverables-catalog/             # Deliverable catalog
│   │   ├── dct-index.yaml                    # Declaration of the deliverable catalog index (authoritative source)
│   │   ├── dct-project-definition.yaml       # Deliverable catalog for project definition (authoritative source)
│   │   ├── dct-project-management.yaml       # Deliverable catalog for project management (authoritative source)
│   │   ├── plans/                            # Agent decision results (authoritative source; input for catalog generation)
│   │   │   └── dct-plan-data-flow.yaml
│   │   └── generated/                        # Supplementary lists generated from the authoritative sources
│   │       ├── dct-index.md
│   │       ├── dct-project-definition.md
│   │       └── dct-project-management.md
│   │
│   ├── 020-project-definition/               # Project definition
│   │   ├── prj-fact-ledger.md                # Fact ledger (when creating a set of documents)
│   │   ├── prj-overview.md                   # Project overview
│   │   ├── prj-stakeholder-register.md       # Stakeholder register
│   │   ├── prj-charter.md                    # Project charter
│   │   ├── prj-scope.md                      # Project scope
│   │   ├── prj-success-criteria-and-acceptance-criteria.md # Success criteria and acceptance criteria
│   │   ├── prj-issues-and-approach.md        # Project issues and approach
│   │   ├── prj-assumptions-constraints-dependencies.md # Assumptions, constraints and dependencies
│   │   └── prj-comparison-of-alternatives.md # Comparison of alternatives
│   │
│   ├── 030-project-management/               # Project management
│   │   ├── pm-plan.md                        # Project management plan
│   │   ├── pm-communication-plan.md          # Communication plan
│   │   ├── pm-quality-management-plan.md     # Quality management plan
│   │   ├── pm-review-viewpoints.yaml         # Review viewpoints
│   │   ├── pm-organization.md                # Organization and role definition
│   │   ├── pm-roles.yaml                     # Role definition
│   │   ├── pm-members.yaml                   # Definition of human members
│   │   └── pm-raci.md                        # Team structure and RACI
│   │
│   ├── 040-current-state/                    # Current state (place only the deliverables needed)
│   │   └── 010-business-specs/               # Current business specifications (example)
│   │
│   ├── 050-impact-analysis/                  # Impact analysis
│   │   ├── imp-business.md                   # Business impact (the 4 files directly here cover introduction or change of the whole project)
│   │   ├── imp-data.md                       # Data impact
│   │   ├── imp-interface.md                  # Interface impact
│   │   ├── imp-operations.md                 # Operations impact
│   │   └── pjr-xxxx-<topic>/                 # Impact analysis of an individual change request (place only what is needed)
│   │       └── imp-business-pjr-xxxx.md      # Business impact (example)
│   │
│   ├── 060-migration-planning/               # Migration plan
│   │   ├── mip-index.md                      # Migration plan
│   │   ├── dmd-index.md                      # Data migration design
│   │   ├── mtp-index.md                      # Migration test plan (rehearsal plan)
│   │   ├── cop-index.md                      # Cutover plan (production switchover procedure)
│   │   └── otp-index.md                      # Operations transition plan (including hypercare)
│   │
│   ├── ...                                   # Deliverable domains from 070- onward
│   │
│   └── trash/                                # Storage of old documents that are not published
│
└── prj-0002/ ...                             # Other projects
```

### 2.3. Ledgers and management views

```text
docs/ja/projects/<project-id>/
└── controls/                             # Ledgers and management views (across all domains)
    ├── project-register/                 # Integrated management ledger (authoritative source)
    │   ├── pjr-0001-auth.md              # Register item (authentication)
    │   ├── pjr-0002-payment.md           # Register item (payment)
    │   ├── events/                       # Audit event log per item
    │   │   ├── pjr-0001.yaml             # Event array of PJR-0001
    │   │   └── pjr-0002.yaml             # Event array of PJR-0002
    │   └── generated/                    # Supplementary lists generated from the authoritative sources
    │       ├── pjr-index.md              # Project register ledger; where document IDs are resolved
    │       ├── pjr-views-by-status.md    # Ledger view (by status)
    │       ├── pjr-views-by-priority.md  # Ledger view (by priority)
    │       └── pjr-views-by-owner.md     # Ledger view (by owner)
    │
    ├── reviews/                          # Review results; not managed by the deliverable catalog
    │
    └── generated/                        # Derived management views by type
        ├── pm-risk-register.md           # Extracted view of type=risk
        ├── pm-issue-log.md               # Extracted view of type=issue
        ├── pm-change-request-log.md      # Extracted view of type=change-request
        ├── pm-decision-log.md            # Extracted view of type=decision
        └── traceability/                 # Optional trace views generated from ID references
```

### 2.4. Definitions of the Schedule, routines, and Jobs

```text
docs/ja/projects/<project-id>/
├── schedule/                             # Schedule
│   ├── sch-milestones.yaml               # Milestones definition
│   ├── sch-defaults.yaml                 # Common default settings
│   ├── sch-track-<track>.yaml            # Schedule definition per track
│   └── sch-strategy-<track>.yaml         # Task generation strategy per intent and track
│
├── routines/                             # Periodic routines; not managed by the deliverable catalog
│   └── rtn-<name>.yaml                   # Routine definition
│
└── jobs/                                 # Reusable Job Definitions; not managed by the deliverable catalog
    └── job-<name>.yaml                   # Job definition
```

### 2.5. Execution management

```text
docs/ja/projects/<project-id>/
└── execution/                            # Execution management; not managed by the deliverable catalog
    ├── runs/                             # Execution records (1 run = 1 directory)
    │   └── <origin>/<item ID>/<run ID>/  # The origin is register / schedule / job. The <run ID> level is <UTC>-<rand>
    │       ├── plan.md                   # Execution plan
    │       ├── result.md                 # Execution result
    │       ├── evidence.json             # Evidence of verification
    │       ├── pipeline-state.json       # Pipeline resume state
    │       ├── job-run.json              # State of the Job run (for runs whose origin is job)
    │       └── executor.log              # Log per stage (reporter.log and so on; kept locally, not committed)
    ├── conventions/                      # Versions of the common conventions expanded into plans
    ├── exec/                             # Task execution workspace
    │   ├── events/                       # Event log
    │   └── .locks/                       # Execution locks
    ├── jobs/                             # Records of Job checkpoints and derived state
    │   ├── seeds/                        # Checkpoints recorded by people
    │   └── generated/                    # Views derived from checkpoints
    ├── grade/                            # Continuous quality evaluation (latest state)
    │   ├── results/                      # Grade result sidecars per document
    │   ├── criteria/                     # Details of done_criteria judgment per deliverable
    │   ├── pipeline/                     # Pipeline resume state per document
    │   └── generated/                    # Regenerable derived files (not under Git)
    │       └── plans/                    # Evaluation plans, one per document
    │           ├── kata/                 # Kata evaluation plans
    │           └── deliverable/          # Deliverable evaluation plans
    ├── kata/                             # Records of kata management
    │   └── confirmations/                # Records of kata confirmation (1 kata confirm = 1 file)
    └── generated/                        # Generated artifacts
```

### 2.6. Reports

```text
docs/ja/projects/<project-id>/
└── reporting/                            # Reports
    ├── progress-reports/                 # Progress reports
    │   ├── pr-2026-03-01-01.md           # Progress report
    │   └── pr-2026-03-08-01.md           # Progress report
    └── meeting-minutes/                  # Meeting minutes
        ├── mm-2026-03-01-01.md           # Meeting minutes
        └── mm-2026-03-08-01.md           # Meeting minutes
```

## 3. Structure of product documents

```text
docs/
├── ja/                                           # Japanese documents (multilingual support)
│   └── product/
│       ├── 010-business-specs/                   # Business specifications
│       │   ├── 010-data-flow/                    # Data flow
│       │   │   └── cdfd-sales.md                 # Conceptual data flow diagram (example by process group: sales)
│       │   ├── 020-data-model/                   # Data model
│       │   │   ├── bdd-sales-management.yaml     # Business data dictionary (example: sales management)
│       │   │   ├── cdsd-sales-management.md      # Conceptual data store definition (example: sales management)
│       │   │   ├── sld-sales-management.md       # Storage location definition (example: warehouse and shop)
│       │   │   ├── stsd-product-lifecycle.md     # Status definition (example of status list and status transition diagram: product life cycle)
│       │   │   ├── cdt-product-category.md       # Code table (example: product category)
│       │   │   └── ccd-sales-management.md       # Conceptual class diagram (example: sales management)
│       │   ├── 030-business-model/               # Business model
│       │   │   ├── bps-sales-order-flow.md       # Business process specification (example: order flow)
│       │   │   ├── br-reorder-point.md           # Business rule (example: reorder point decision)
│       │   │   ├── bes-index.md                  # Business event specification (overall structure) (example: sales management)
│       │   │   └── bes-order-approved.md         # Business event specification (individual) (example: order approval)
│       │   ├── 040-user-interface-model/         # User interface model
│       │   │   ├── uis-order-entry.md            # UI specification (example: order entry)
│       │   │   └── bds-order-summary.md          # Business document specification (example: order details)
│       │   ├── 050-system-functions/             # System functions
│       │   │   ├── sf-index.md                   # System functions index (overall structure)
│       │   │   └── sf-order-entry.md             # System function (individual) (example: order entry)
│       │   └── 060-glossary/                     # Glossary
│       │       └── gl-sales-management.yaml      # Glossary (example: sales management)
│       │
│       ├── 020-external-interface-specs/         # External interface specifications
│       │   ├── ifx-index.yaml                    # External system interface list
│       │   ├── ifx-api-supplier-system.yaml      # External API specification (example: supplier system)
│       │   ├── ifx-file-inventory-sync.yaml      # External file exchange specification (example: inventory sync)
│       │   └── ifx-msg-stock-changed.yaml        # External message specification (example: inventory change notification)
│       │
│       ├── 030-architecture/                     # Architecture
│       │   ├── 010-c4/                           # C4 (structure and dependencies)
│       │   │   ├── cxd-sales-management.md       # C4 context diagram (example: sales management)
│       │   │   ├── cnd-sales-management.md       # C4 container diagram (example: sales management)
│       │   │   └── cpd-sales-management.md       # C4 component diagram (example: sales management)
│       │   └── 020-infrastructure/               # Infrastructure and technology selection
│       │       ├── ifd-production-environment.md # Infrastructure diagram (example: production environment)
│       │       └── tsd-sales-management.md       # Technology stack index (example: sales management)
│       │
│       ├── 040-system-design/                    # System design
│       │   ├── sysd-index.md                     # Overall structure (link collection)
│       │   ├── sysd-critical-flows.md            # Critical flows
│       │   ├── sysd-cross-cutting-policy.md      # Cross-cutting policy
│       │   └── dss-common.md                     # GUI design system
│       │
│       ├── 050-business-acceptance-criteria/     # Business acceptance criteria
│       │   └── bac-sales-order.md                # Business acceptance criteria (example: orders)
│       │
│       ├── 060-non-functional-requirements/      # Non-functional requirements
│       │   ├── nfr-index.md                      # Non-functional requirements
│       │   ├── nfr-reliability.md                # Non-functional requirements / Reliability
│       │   ├── nfr-availability.md               # Non-functional requirements / Availability
│       │   ├── nfr-maintainability.md            # Non-functional requirements / Maintainability
│       │   ├── nfr-integrity.md                  # Non-functional requirements / Integrity
│       │   ├── nfr-security-safety.md            # Non-functional requirements / Security and safety
│       │   ├── nfr-performance.md                # Non-functional requirements / Performance
│       │   ├── nfr-operations.md                 # Non-functional requirements / Operations
│       │   └── nfr-usability.md                  # Non-functional requirements / Usability
│       │
│       ├── 070-system-acceptance-criteria/       # System acceptance criteria
│       │   └── sac-sales-management.md           # System acceptance criteria (example: sales management)
│       │
│       ├── 080-test-specs/                       # Tests (Contract-Based Testing)
│       │   ├── cbt-policy.md                     # Testing policy
│       │   ├── cbt-contracts.md                  # Contract list
│       │   ├── cbt-consistency.md                # Contract consistency check
│       │   ├── cbt-smoke.md                      # Smoke test
│       │   └── cbt-test-code.md                  # Test implementation
│       │
│       ├── 090-operations/                       # Operations
│       │   ├── opd-index.md                      # Operations policy and design
│       │   ├── opd-monitoring.md                 # Operations policy and design (monitoring) (example: alert operation)
│       │   ├── opr-index.md                      # Operations procedure (example: overall procedure)
│       │   ├── opr-incident.md                   # Operations procedure (incident response) (example: P1 response)
│       │   └── opr-backup-restore.md             # Operations procedure (backup and restore) (example: recovery drill)
│       │
│       └── trash/                                # Storage of old documents that are not published
│
└── en/                                           # English documents (when an English version is placed)
```
