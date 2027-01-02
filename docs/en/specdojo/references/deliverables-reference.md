---
specdojo:
  id: specdojo:deliverables-reference
  type: reference
  status: draft
  supersedes:
    - docs-contents-guide
  translated_from:
    locale: ja
    source_hash: 482860a218e08d35825f45b731c62e2dab86d632fa1a06dc43114fca39211887
    date: "2027-01-02"
---

# Deliverables Reference

This reference lists the kinds of deliverables handled in SpecDojo, with their purposes, recommended filenames, and main contents.

**Scope**

- All kinds of project deliverables and product deliverables handled in SpecDojo

**What you can look up here**

- The name, English name, recommended filename, purpose, and main contents of each deliverable, and the navigation link to the rulebook that is the authoritative source for its writing rules
- The document name links to the rulebook. The `Kata` column is generated from the declarations in the rulebook frontmatter, and shows the kata that are in place as links to the documents. The legend is ru = rulebook, sa = sample, te = template, re = recipe. When there are several kata of one kind, they are shown separately as `sa:<name>`; a kata that is not yet in place is shown with its kind, such as `te:—`; and a kata declared as unnecessary is not shown. A row with only `—` has no rulebook. See `index` in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for updating the `Kata` column (`specdojo build --only index`) and checking its freshness (`specdojo index kata-column --check`).
- A recommended filename without an extension is a Markdown (`.md`) document.

**Where to find details**

- See the [Track Design Guide](../guides/track-design-guide.md) for which track handles each deliverable, and the [[specdojo:kata-guide|Kata Guide]] for choosing among rulebooks, recipes, samples, and templates.
- See the [Needs to Implementation Philosophy](../philosophy/needs-to-implementation-philosophy.md) for which concept (need / requirement / specification / design / implementation) each deliverable corresponds to.
- The sections of this document are organized in units that make individual deliverables easy to look up (per rulebook), and their granularity differs from the groups of the deliverable catalog (`dct-index.yaml`). The [Documentation Structure Guide](../guides/docs-structure-guide.md) is the authoritative source for the classification of documents.

## 1. Project deliverables

When building or modifying a product, project deliverables share among the people involved what is to be achieved, what scope is covered, and which deliverables are managed and how.
The purposes and main contents of the main project deliverables handled under `docs/ja/projects/<project-id>` are as follows.

### 1.1. Deliverable catalog

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Deliverable catalog index](../rulebooks/dct-index-rulebook.md) | Deliverables Catalog Index | `dct-index.yaml` | Shows the entry point to the deliverable catalogs managed in the project | List of deliverable catalogs, scope, navigation links to generated views | [ru](../rulebooks/dct-index-rulebook.md) [sa](../samples/dct-index-sample.yaml) [te](../templates/dct-index-template.md) |
| [Deliverable catalog](../rulebooks/dct-rulebook.md) | Deliverables Catalog | `dct-<domain>.yaml` | Manages the list of project deliverables and their locations and derivation relationships as a YAML authoritative source | List of deliverables, purpose, location, generation source, dependencies, done criteria | [ru](../rulebooks/dct-rulebook.md) [sa](../samples/dct-sample.yaml) |
| Generated deliverable catalog view | Generated Deliverables Catalog View | `generated/dct-<domain>` | Generates readable lists and views for checking from the YAML authoritative source | List of deliverables, status, owner, related tasks, reference links | — |

The deliverable catalog templates exist per domain (`dct-<domain>-template.yaml`), and `specdojo catalog scaffold` chooses one from `domain`. The rulebook cannot declare just one of them and declares `not-needed`, so the `Kata` column does not show a template.

### 1.2. Initiation

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Fact ledger](../rulebooks/prj-fact-ledger-rulebook.md) | Fact Ledger | `prj-fact-ledger` | Writes out the facts of the subject and the missing facts, together with their sources, before a set of documents is created | Scope of the subject, business facts, neighboring systems and parties, kinds and statuses, classification of work, conditions and exceptions, missing facts, sources | [ru](../rulebooks/prj-fact-ledger-rulebook.md) [sa](../samples/kinuya-accounting-prj-fact-ledger-sample.md) [te](../templates/prj-fact-ledger-template.md) [re](../recipes/prj-fact-ledger-recipe.md) |
| [Project overview](../rulebooks/prj-overview-rulebook.md) | Project Overview | `prj-overview` | Shares the background, purpose, and goals of the project | Background, purpose, necessity, expected benefits, premises | [ru](../rulebooks/prj-overview-rulebook.md) [sa:prj-overview](../samples/prj-overview-sample.md) [sa:kinuya-accounting-prj-overview](../samples/kinuya-accounting-prj-overview-sample.md) [te](../templates/prj-overview-template.md) [re](../recipes/prj-overview-recipe.md) |
| [Project charter](../rulebooks/prj-charter-rulebook.md) | Project Charter | `prj-charter` | Documents the formal authorization of the project and the delegation of authority | Project purpose, sponsor, authority, success conditions, matters for approval | [ru](../rulebooks/prj-charter-rulebook.md) [sa](../samples/prj-charter-sample.md) [te](../templates/prj-charter-template.md) [re](../recipes/prj-charter-recipe.md) |
| [Stakeholder register](../rulebooks/prj-stakeholder-register-rulebook.md) | Stakeholder Register | `prj-stakeholder-register` | Organizes the roles, interests, and influence of stakeholders | Stakeholder list, roles, expectations, influence, points to note in communication | [ru](../rulebooks/prj-stakeholder-register-rulebook.md) [sa](../samples/prj-stakeholder-register-sample.md) [te](../templates/prj-stakeholder-register-template.md) [re](../recipes/prj-stakeholder-register-recipe.md) |

### 1.3. Project definition

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Project scope](../rulebooks/prj-scope-rulebook.md) | Project Scope | `prj-scope` | Makes clear what is in scope and what is out of scope | Target business operations, target systems, target period, out of scope | [ru](../rulebooks/prj-scope-rulebook.md) [sa:prj-scope](../samples/prj-scope-sample.md) [sa:kinuya-accounting-prj-scope](../samples/kinuya-accounting-prj-scope-sample.md) [te](../templates/prj-scope-template.md) [re](../recipes/prj-scope-recipe.md) |
| [Success criteria and acceptance criteria](../rulebooks/prj-success-criteria-and-acceptance-criteria-rulebook.md) | Success Criteria and Acceptance Criteria | `prj-success-criteria-and-acceptance-criteria` | Makes clear the criteria for judging project success and the acceptance criteria | Success indicators, definition of done, acceptance criteria, assessment methods, approvers | [ru](../rulebooks/prj-success-criteria-and-acceptance-criteria-rulebook.md) [sa:prj-success-criteria-and-acceptance-criteria](../samples/prj-success-criteria-and-acceptance-criteria-sample.md) [sa:kinuya-accounting-prj-success-criteria-and-acceptance-criteria](../samples/kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample.md) [te](../templates/prj-success-criteria-and-acceptance-criteria-template.md) [re](../recipes/prj-success-criteria-and-acceptance-criteria-recipe.md) |
| [Assumptions, constraints and dependencies](../rulebooks/prj-assumptions-constraints-dependencies-rulebook.md) | Assumptions, Constraints and Dependencies | `prj-assumptions-constraints-dependencies` | States explicitly the premises, constraints, and external dependencies for execution | Premises, constraints, dependencies, impact, response | [ru](../rulebooks/prj-assumptions-constraints-dependencies-rulebook.md) [sa](../samples/prj-assumptions-constraints-dependencies-sample.md) [te](../templates/prj-assumptions-constraints-dependencies-template.md) [re](../recipes/prj-assumptions-constraints-dependencies-recipe.md) |
| [Project issues and approach](../rulebooks/prj-issues-and-approach-rulebook.md) | Project Issues and Approach | `prj-issues-and-approach` | Organizes the main issues and the approach to solving them | List of issues, causes, candidate approaches, the chosen approach and its rationale | [ru](../rulebooks/prj-issues-and-approach-rulebook.md) [sa](../samples/prj-issues-and-approach-sample.md) [te](../templates/prj-issues-and-approach-template.md) [re](../recipes/prj-issues-and-approach-recipe.md) |
| [Comparison of alternatives](../rulebooks/prj-comparison-of-alternatives-rulebook.md) | Comparison of Alternatives | `prj-comparison-of-alternatives` | Compares several alternatives and records the rationale for adoption | Alternatives compared, evaluation viewpoints, advantages and disadvantages, adopted alternative, rationale for adoption | [ru](../rulebooks/prj-comparison-of-alternatives-rulebook.md) [sa](../samples/prj-comparison-of-alternatives-sample.md) [te](../templates/prj-comparison-of-alternatives-template.md) [re](../recipes/prj-comparison-of-alternatives-recipe.md) |

### 1.4. Current state

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| Current state definition | Current State Definition | `040-current-state/` | Defines the state before introduction or change, and fixes the baseline for comparison | Scope, premises, references, and freeze point of the current business, systems, and operations | — |

For the current state definition, it is recommended to create child directories such as `010-business-specs` and manage them with the same structure as product documents. Even in initial development with no existing product, the current business, manual work, external systems, and actual operations can be recorded to the extent needed. Create only the deliverables needed for the current state, and do not mix them into the product documents. The targets differ by project, so a fixed `dct-current-state-template.yaml` is not provided; define `dct-current-state.yaml` by selecting the catalog entries of the product deliverables you need.

### 1.5. Impact analysis

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Impact analysis (business)](../rulebooks/imp-business-rulebook.md) | Impact Analysis (Business) | `imp-business` | Organizes the impact of a change request on the business | Affected business operations, whether change is needed, degree of impact, response, unresolved matters | [ru](../rulebooks/imp-business-rulebook.md) [sa](../samples/imp-business-sample.md) [te](../templates/imp-business-template.md) |
| [Impact analysis (data)](../rulebooks/imp-data-rulebook.md) | Impact Analysis (Data) | `imp-data` | Organizes the impact of a change request on data | Affected data, whether change is needed, degree of impact, response, unresolved matters | [ru](../rulebooks/imp-data-rulebook.md) [sa](../samples/imp-data-sample.md) [te](../templates/imp-data-template.md) |
| [Impact analysis (interface)](../rulebooks/imp-interface-rulebook.md) | Impact Analysis (Interface) | `imp-interface` | Organizes the impact of a change request on interfaces | Affected interfaces, whether change is needed, degree of impact, response, unresolved matters | [ru](../rulebooks/imp-interface-rulebook.md) [sa](../samples/imp-interface-sample.md) [te](../templates/imp-interface-template.md) |
| [Impact analysis (operations)](../rulebooks/imp-operations-rulebook.md) | Impact Analysis (Operations) | `imp-operations` | Organizes the impact of a change request on operations | Affected operations, whether change is needed, degree of impact, response, unresolved matters | [ru](../rulebooks/imp-operations-rulebook.md) [sa](../samples/imp-operations-sample.md) |

The recommended filenames in the table are for analyzing the introduction or change of the whole project. For an individual change request, place them in `050-impact-analysis/pjr-xxxx-<topic>/` in the form `imp-business-pjr-xxxx`, and create only those of the 4 kinds that are needed. Follow the [ID and File Naming Standard](../standards/id-and-file-naming-standard.md) for the naming rules, and `Change requests and impact analysis` in the [Project Register Rulebook](../rulebooks/pjr-rulebook.md) for the guideline on splitting documents.

The impact on tests is not made a deliverable of impact analysis; it is handled as rows of the contract list (`cbt-contracts`) and a revision of the tests.

Traceability is not an independent deliverable category. The mapping from needs to specifications and tests is not a deliverable written by hand but a derived view generated from the IDs and typed references of each deliverable and the tags in the test code as the authoritative sources. Only projects that need it generate it, and the recommended location is `controls/generated/traceability/` directly under the project.

- Need → specification: `specdojo trace specs` generates the mapping table and the unmet items. Follow `trace specs` in the [CLI Command Reference (Deliverables and Planning)](command-reference-deliverables.md) for how to write the settings, and the [Traceability (Needs to Specifications) Rulebook](../rulebooks/trc-requirements-to-specs-rulebook.md) for how to write the mapping and the document IDs.
- Need → test: handled with the Contract-Based Testing kata. Follow [Test implementation](../rulebooks/cbt-test-code-rulebook.md) for how to write the tags of needs, and [Contract consistency check](../rulebooks/cbt-consistency-rulebook.md) for how to check the mapping. A derived report that matches contracts and needs against test results is created for each CI run with `specdojo test-docs generate` using a setting with `kind: cbt-report` (`test-docs` in the [CLI Command Reference (Deliverables and Planning)](command-reference-deliverables.md)). Documents generated with a setting without `kind` follow a deprecated kata, so do not use them for new mapping tables.

### 1.6. Migration plan

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Migration plan](../rulebooks/mip-index-rulebook.md) | Migration Plan | `mip-index` | Defines the migration policy and overall plan for the change target, and manages switchover risks | Migration scope, migration method, team structure, schedule, risks and countermeasures | [ru](../rulebooks/mip-index-rulebook.md) [sa:mip-index](../samples/mip-index-sample.md) [sa:kinuya-accounting-mip-index](../samples/kinuya-accounting-mip-index-sample.md) [te](../templates/mip-index-template.md) [re](../recipes/mip-index-recipe.md) |
| [[specdojo:dmd-index-rulebook\|Data migration design (overall structure)]] | Data Migration Design Index | `dmd-index` | Defines the common policy of data migration, the `run_id` conventions, and the verification policy, and leads to the per-target designs | Migration scope, extraction method, `run_id` and idempotency conventions, common verification policy, links to per-target designs | [ru](../rulebooks/dmd-index-rulebook.md) [sa](../samples/dmd-index-sample.md) [te](../templates/dmd-index-template.md) re:— |
| [[specdojo:dmd-rulebook\|Data migration design (per target)]] | Data Migration Design | `dmd-<term>` | Defines the old → new migration and consistency verification for each data area or dataset | Data to migrate, extraction and exclusion conditions, conversion and mapping, verification criteria, rollback policy | [ru](../rulebooks/dmd-rulebook.md) [sa:dmd](../samples/dmd-sample.md) [sa:kinuya-accounting-dmd-opening-balance](../samples/kinuya-accounting-dmd-opening-balance-sample.md) [te](../templates/dmd-template.md) [re](../recipes/dmd-recipe.md) |
| [Migration test plan (rehearsal plan)](../rulebooks/mtp-rulebook.md) | Migration Test Plan | `mtp-index`, `mtp-<term>` | Defines the plan for migration rehearsals and verifies validity before the switchover | Test scope, scenarios, environment, assessment criteria, corrective plan | [ru](../rulebooks/mtp-rulebook.md) [sa](../samples/mtp-sample.md) [te](../templates/mtp-template.md) [re](../recipes/mtp-recipe.md) |
| [[specdojo:cop-index-rulebook\|Cutover plan (overall structure)]] | Cutover Plan Index | `cop-index` | Defines the overall premises, decision framework, and rollback policy of the production switchover, and minimizes downtime and failure risk | Switchover scope and premises, overall timeline, GO/NO-GO decision framework, escalation, rollback policy | [ru](../rulebooks/cop-index-rulebook.md) [sa](../samples/cop-index-sample.md) [te](../templates/cop-index-template.md) re:— |
| [[specdojo:cop-rulebook\|Cutover plan (per target)]] | Cutover Plan | `cop-<term>` | Defines, to the minute, the switchover procedure on the day for each wave, area, or group of systems | Timeline of the day, work procedure, target-specific GO/NO-GO decisions, rollback procedure, contact and announcement | [ru](../rulebooks/cop-rulebook.md) [sa](../samples/cop-sample.md) [te](../templates/cop-template.md) re:— |
| [[specdojo:otp-index-rulebook\|Operations transition plan (overall structure, including hypercare)]] | Operations Transition Plan Index | `otp-index` | Defines the common policy and basis for decisions until operations stabilize after the switchover | Hypercare period and initial reinforced staffing, common response targets and priority classification, monitoring and contact policy, conditions for completing stabilization | [ru](../rulebooks/otp-index-rulebook.md) [sa](../samples/otp-index-sample.md) [te](../templates/otp-index-template.md) re:— |
| [[specdojo:otp-rulebook\|Operations transition plan (per target)]] | Operations Transition Plan | `otp-<term>` | Defines the transfer of operations and the differences in the initial staffing for each operations area, site, or group of systems | Monitoring targets per target, contacts and on-call duty, procedure differences, conditions for overriding the common policy | [ru](../rulebooks/otp-rulebook.md) [sa](../samples/otp-sample.md) [te](../templates/otp-template.md) re:— |

### 1.7. Project management

Documents on the planning, management, and execution of the project.

#### 1.7.1. Management plans

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Project management plan](../rulebooks/pm-plan-rulebook.md) | Project Management Plan | `pm-plan` | Defines the management policy and processes of the whole project | Policies for scope management, schedule management, cost management, quality management, risk management, and communication management | [ru](../rulebooks/pm-plan-rulebook.md) [sa](../samples/pm-plan-sample.md) [te](../templates/pm-plan-template.md) [re](../recipes/pm-plan-recipe.md) |
| [Communication plan](../rulebooks/pm-communication-plan-rulebook.md) | Communication Plan | `pm-communication-plan` | Defines the plan for reporting, contact, and meetings | Reporting frequency, list of meetings, lines of contact, escalation rules | [ru](../rulebooks/pm-communication-plan-rulebook.md) [sa](../samples/pm-communication-plan-sample.md) [te](../templates/pm-communication-plan-template.md) [re](../recipes/pm-communication-plan-recipe.md) |
| [Quality management plan](../rulebooks/pm-quality-management-plan-rulebook.md) | Quality Management Plan | `pm-quality-management-plan` | Defines quality goals, review policy, and quality criteria | Quality goals, review process, quality metrics, inspection criteria | [ru](../rulebooks/pm-quality-management-plan-rulebook.md) [sa](../samples/pm-quality-management-plan-sample.md) [te](../templates/pm-quality-management-plan-template.md) [re](../recipes/pm-quality-management-plan-recipe.md) |
| [[specdojo:pm-orchestrator-playbook-rulebook\|Orchestrator playbook]] | Orchestrator Playbook | `pm-orchestrator-playbook` | Lets the interactive orchestrator carry over project-specific operating procedures and decision know-how | Purpose and scope of application, how to choose among agents and their quirks, how to carry out execution, resuming when stopped, how to check before close, handling of protected settings, release procedure | [ru](../rulebooks/pm-orchestrator-playbook-rulebook.md) [sa](../samples/pm-orchestrator-playbook-sample.md) [te](../templates/pm-orchestrator-playbook-template.md) |
| Review viewpoints | Review Viewpoints | `pm-review-viewpoints.yaml` | Defines the differences from the bundled common viewpoints for the viewpoints used to review and evaluate deliverables | Viewpoints to add or override, sets of viewpoints per role, viewpoints to disable | — |

#### 1.7.2. Organization

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Organization and role definition](../rulebooks/pm-organization-rulebook.md) | Organization and Role Definition | `pm-organization` | Makes clear the project's team structure, stakeholder structure, and decision-making structure | Team structure diagram of the whole project, team composition, role composition | [ru](../rulebooks/pm-organization-rulebook.md) [sa](../samples/pm-organization-sample.md) [te](../templates/pm-organization-template.md) [re](../recipes/pm-organization-recipe.md) |
| [Role definition](../rulebooks/pm-roles-rulebook.md) | Role Definition | `pm-roles.yaml` | Defines the roles used in the project in a form that is easy to process by machine | Role code, role name, responsibilities, authority | [ru](../rulebooks/pm-roles-rulebook.md) [sa](../samples/pm-roles-sample.yaml) [te](../templates/pm-roles-template.yaml) [re](../recipes/pm-roles-recipe.md) |
| [Member definition](../rulebooks/pm-members-rulebook.md) | Member Definition | `pm-members.yaml` | Manages the mapping between human members and roles | Human members, affiliation, assigned roles, contact information, working conditions | [ru](../rulebooks/pm-members-rulebook.md) [sa](../samples/pm-members-sample.yaml) [te](../templates/pm-members-template.yaml) [re](../recipes/pm-members-recipe.md) |
| [RACI](../rulebooks/pm-raci-rulebook.md) | RACI | `pm-raci` | Defines the responsibility assignment matrix for work and deliverables | RACI matrix per deliverable | [ru](../rulebooks/pm-raci-rulebook.md) [sa](../samples/pm-raci-sample.md) [te](../templates/pm-raci-template.md) [re](../recipes/pm-raci-recipe.md) |

#### 1.7.3. Ledgers and management views

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Project register](../rulebooks/pjr-rulebook.md) | Project Register | `pjr-index`, `pjr-xxxx-<topic>` | Manages, as the authoritative source, the integrated management ledger of risks, issues, change requests, decisions, and so on | Register item ID, type, title, priority, owner, due date, status, related deliverables | [ru](../rulebooks/pjr-rulebook.md) |
| Ledger view | Project Register View | `pjr-views` | Generates supplementary views by status, priority, and owner from the project register | Open items, list by status, list by priority, list by owner | — |
| [Risk register](../../../ja/specdojo/rulebooks/pm-risk-register-rulebook.md) | Risk Register | `pm-risk-register` | Extracts the register items with `type=risk` and provides a risk management view | Risk ID, probability, impact, countermeasures, owner, status | [ru](../../../ja/specdojo/rulebooks/pm-risk-register-rulebook.md) [sa](../../../ja/specdojo/samples/pm-risk-register-sample.md) [te](../templates/pm-risk-register-template.md) re:— |
| [Issue log](../../../ja/specdojo/rulebooks/pm-issue-log-rulebook.md) | Issue Log | `pm-issue-log` | Extracts the register items with `type=issue` and provides an issue management view | Issue ID, date of occurrence, content, priority, countermeasures, owner, due date, status | [ru](../../../ja/specdojo/rulebooks/pm-issue-log-rulebook.md) [sa](../../../ja/specdojo/samples/pm-issue-log-sample.md) [te](../templates/pm-issue-log-template.md) re:— |
| [Change request log](../../../ja/specdojo/rulebooks/pm-change-request-log-rulebook.md) | Change Request Log | `pm-change-request-log` | Extracts the register items with `type=change-request` and provides a change request view | Change ID, requested content, scope of impact, review result, decision date | [ru](../../../ja/specdojo/rulebooks/pm-change-request-log-rulebook.md) [sa](../../../ja/specdojo/samples/pm-change-request-log-sample.md) [te](../templates/pm-change-request-log-template.md) re:— |
| Decision log | Decision Log | `pm-decision-log` | Extracts the register items with `type=decision` and provides a decision-making view | Background, what was decided, options considered, rationale for adoption, scope of impact | — |

The risk register, issue log, change request log, and decision log are not written by hand as standalone ledgers; they are generated views that `specdojo register build` outputs to `controls/generated/` from the tickets of the project register (the rulebooks for standalone ledgers of the risk register, issue log, and change request log are deprecated). See the [[specdojo:register-operation-guide|Register Operation Guide]] for the operating steps of the register.

#### 1.7.4. Reports

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Progress report](../rulebooks/pr-rulebook.md) | Progress Report | `pr-<yyyy-mm-dd>-<nn>` | Reports progress periodically | Reporting period, completed tasks, delays and risks, plans for the next period, issues and requests | [ru](../rulebooks/pr-rulebook.md) [sa](../samples/pr-sample.md) [te](../templates/pr-template.md) |
| [Meeting minutes](../rulebooks/mm-rulebook.md) | Meeting Minutes | `mm-<yyyy-mm-dd>-<nn>` | Records the decisions and actions of a meeting | Meeting name, date and time, participants, agenda, decisions, action items | [ru](../rulebooks/mm-rulebook.md) [sa](../samples/mm-sample.md) [te](../templates/mm-template.md) |

#### 1.7.5. Schedule

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| Milestones definition | Milestones Definition | `sch-milestones.yaml` | Defines the milestones of the whole project | Milestone name, due date, assessment criteria (YAML format) | — |
| Common default settings | Schedule Defaults | `sch-defaults.yaml` | Defines the calendar, start date, and so on common to the Schedule | Calendar, time zone, start date, default settings | — |
| Schedule definition per track | Schedule Track Definition | `sch-track-<track>.yaml` | Defines the tasks and milestones for each track | Tasks, start date, end date, dependencies, owner, execution form | — |
| Task generation strategy per track | Schedule Strategy Definition | `sch-strategy-<track>.yaml` | Defines the task generation strategy for each track | Target catalog, phases to generate, owner rules, dependency completion | — |

See the [Schedule Rulebook](../rulebooks/sch-rulebook.md) for the writing rules of the Schedule definitions as a whole, and the [Schedule Design Guide](../guides/schedule-design-guide.md) for the design approach.

#### 1.7.6. Execution management

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| Execution record | Execution Run Records | `execution/runs/<origin>/<item ID>/<run ID>/` | Records the instructions, results, and verification evidence of each task execution | Execution plan (`plan.md`), execution result (`result.md`), verification evidence (`evidence.json`), resume state, execution logs | — |
| Task execution workspace | Task Execution Workspace | `execution/exec/` | Manages the event history and exclusive locks of task execution by `specdojo` commands | Event log (`events/`), execution locks (`.locks/`) | — |
| Generated artifacts | Generated Artifacts | `execution/generated/` | Outputs artifacts generated automatically from task execution results | Generated documents, reports, briefs, execution state | — |

## 2. Product deliverables

The purposes and main contents of the product deliverables handled in SpecDojo (under `docs/ja/product/`, or the product documents that each project targets for change) are as follows.

### 2.1. Business specifications

The business specifications are structured based on the [three-element analysis method](https://dbc.in.coocan.jp/methodology.html) (a methodology that analyzes and designs business and systems with three elements, the data model, the business model, and the function model, with the data flow diagram at the top). They organize and visualize the current business or the desired business as conceptual models, and the relationship between each element and the documents is as follows.

The function model of the three-element analysis method shows the input and output images of functions and their call relationships. This framework takes out only the part of it that people use, the screens and business documents, as the “user interface model”, and organizes the part for interfaces between systems separately as the “external interface specifications”.

```mermaid
flowchart
  %% The direction of a subgraph is the direction of arrows. The nodes inside are not connected by arrows, so with LR they are stacked vertically
  subgraph dataFlowGroup[Data flow]
    conceptualDataFlowDiagram[Conceptual data flow diagram]
  end

  subgraph dataModelGroup[Data model]
    direction LR
    businessDataDictionary[Business data dictionary]
    conceptualClassDiagram[Conceptual class diagram]
    statusDefinition[Status definition<br>Status list and status transition diagram]
  end

  subgraph businessModelGroup[Business model]
    direction LR
    businessProcessSpecification[Business process specification]
    businessRule[Business rule]
    businessEventList[Business event list]
  end

  subgraph userInterfaceModelGroup[User interface model]
    direction LR
    uiSpecification[UI specification]
    businessDocumentSpecification[Business document specification]
  end

  subgraph supportingDeliverables[System functions and glossary]
    direction LR
    systemFunctionsIndex[System functions index]
    glossaryDefinition[Glossary]
  end

  dataFlowGroup --> dataModelGroup
  dataFlowGroup --> businessModelGroup
  dataFlowGroup --> userInterfaceModelGroup
  businessModelGroup --> supportingDeliverables
  dataModelGroup --> supportingDeliverables
  userInterfaceModelGroup --> supportingDeliverables
```

The system functions and the glossary are shown in the same frame for the readability of the diagram, but in the deliverable catalog each is managed as an independent domain.

#### 2.1.1. Data flow

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [[specdojo:cdfd-overview-rulebook\|Conceptual data flow diagram (overview)]] | Conceptual Data Flow Diagram (Overview) | `cdfd-overview` | Defines the overall picture of the business or operations as the relationships between groups of process areas and data stores, and shows the responsibility boundaries with the detailed CDFDs | Purpose and scope of application, list of process areas, list of data stores, conceptual data flow (overview diagram), list of detailed CDFDs, common legend | [ru](../rulebooks/cdfd-overview-rulebook.md) [sa:cdfd-overview](../samples/cdfd-overview-sample.md) [sa:kinuya-accounting-cdfd-overview](../samples/kinuya-accounting-cdfd-overview-sample.md) [te](../templates/cdfd-overview-template.md) [re](../recipes/cdfd-overview-recipe.md) |
| [Conceptual data flow diagram](../rulebooks/cdfd-rulebook.md) | Conceptual Data Flow Diagram | `cdfd-<group>` | Visualizes the flows inside and between the areas that belong to one process group, and defines the responsibility boundary with what is outside the group | Target process areas, internal processes, flows of information and goods, starting events, data stores, key exceptions, STSD references, delegation outside the group | [ru](../rulebooks/cdfd-rulebook.md) [sa:cdfd](../samples/cdfd-sample.md) [sa:kinuya-accounting-cdfd-bridge](../samples/kinuya-accounting-cdfd-bridge-sample.md) [te](../templates/cdfd-template.md) [re](../recipes/cdfd-recipe.md) |
| [Conceptual data flow diagram (by use case)](../rulebooks/cdfd-uc-rulebook.md) | Conceptual Data Flow Diagram (Use Case) | `cdfd-uc-<topic>` | For one business operation that spans several process groups, defines the order between groups and the handover conditions | Case ID, start and end conditions, participating groups, information handed over and conditions, related data stores, where to return on exceptions, references to CDFDs by process group | [ru](../rulebooks/cdfd-uc-rulebook.md) [sa](../samples/cdfd-uc-sample.md) [te](../templates/cdfd-uc-template.md) [re](../recipes/cdfd-uc-recipe.md) |

#### 2.1.2. Data model

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [[specdojo:bdd-rulebook\|Business data dictionary]] | Business Data Dictionary | `bdd-<term>.yaml` | Creates a common understanding of the meaning and structure of data | Logical names, physical names, descriptions, and constraints of the business management units (entities) and their attributes (fields), and so on | [ru](../rulebooks/bdd-rulebook.md) [sa](../samples/bdd-sample.yaml) [te](../templates/bdd-template.yaml) |
| [Business data dictionary / Conceptual data store definition](../rulebooks/cdsd-rulebook.md) | Conceptual Data Store Definition | `cdsd-<term>` | Defines the conceptual data stores (sets of information kept and referred to in the business) as a list | Data store name, corresponding processes, contents, update timing, granularity, main uses, and so on | [ru](../rulebooks/cdsd-rulebook.md) [sa](../samples/cdsd-sample.md) [te](../templates/cdsd-template.md) |
| [Business data dictionary / Storage location definition](../rulebooks/sld-rulebook.md) | Storage Location Definition | `sld-<term>` | Defines as a list the storage locations (where both physical items and electronic data are placed) | Storage location name, what is stored, content and purpose, related processes, management frequency, and so on | [ru](../rulebooks/sld-rulebook.md) [sa](../samples/sld-sample.md) |
| [Business data dictionary / Status definition](../rulebooks/stsd-rulebook.md) | Status Definition | `stsd-<term>` | Defines in one document the states that a business entity can take and the transitions between them | Target, state name, common name, meaning, conditions that must hold, where it is managed, status transition diagram, events, transition conditions, and so on | [ru](../rulebooks/stsd-rulebook.md) [sa](../samples/stsd-sample.md) [te](../templates/stsd-template.md) [re](../recipes/stsd-recipe.md) |
| [Business data dictionary / Code table](../rulebooks/cdt-rulebook.md) | Code Table | `cdt-<term>` | Defines as a list the business classifications (categories, types, divisions, and so on) | Classification definition name, type, classification name, description, and so on | [ru](../rulebooks/cdt-rulebook.md) [sa](../samples/cdt-sample.md) [te](../templates/cdt-template.md) |
| [Conceptual class diagram](../rulebooks/ccd-mermaid-rulebook.md) | Conceptual Class Diagram | `ccd-<term>` | Defines the relationships of business entities as a diagram | Concepts and attributes such as products, inventory, purchase orders, and shops, and associations (inheritance / parent-child / reference), and so on | [ru](../rulebooks/ccd-mermaid-rulebook.md) [sa](../samples/ccd-sample.md) [te](../templates/ccd-mermaid-template.md) |

#### 2.1.3. Business model

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Business process specification](../rulebooks/bps-rulebook.md) | Business Process Specification | `bps-<term>` | Defines the processing of a business process | Business process overview, trigger, premises, inputs, processing, outputs, and so on | [ru](../rulebooks/bps-rulebook.md) [sa:bps](../samples/bps-sample.md) [sa:kinuya-accounting-bps-monthly-journal-file](../samples/kinuya-accounting-bps-monthly-journal-file-sample.md) [sa:kinuya-accounting-bps-import-reconciliation](../samples/kinuya-accounting-bps-import-reconciliation-sample.md) [sa:kinuya-accounting-bps-advisor-report](../samples/kinuya-accounting-bps-advisor-report-sample.md) [te](../templates/bps-template.md) [re](../recipes/bps-recipe.md) |
| [Business rule](../rulebooks/br-rulebook.md) | Business Rule | `br-<term>` | Defines cross-cutting decisions referenced from several processes | Rule overview, inputs, rules, outputs, exceptions, and so on | [ru](../rulebooks/br-rulebook.md) [sa:br](../samples/br-sample.md) [sa:kinuya-accounting-br-journal-mapping](../samples/kinuya-accounting-br-journal-mapping-sample.md) [sa:kinuya-accounting-br-monthly-import-content](../samples/kinuya-accounting-br-monthly-import-content-sample.md) [sa:kinuya-accounting-br-receivable-check](../samples/kinuya-accounting-br-receivable-check-sample.md) [te](../templates/br-template.md) [re](../recipes/br-recipe.md) |
| [Business event / Overall structure of business event specifications](../rulebooks/bes-index-rulebook.md) | Business Event Specification Index | `bes-index` | Defines as a list the main events that occur in the business | Event ID, event name, what happened, when it happened, conditions for occurrence, and so on | [ru](../rulebooks/bes-index-rulebook.md) [sa](../samples/bes-index-sample.md) [te](../templates/bes-index-template.md) |
| [Business event / Business event specification](../rulebooks/bes-rulebook.md) | Business Event Specification | `bes-<term>` | Defines individually the main events that occur in the business | Event ID, event name, what happened, when it happened, conditions for occurrence, and so on | [ru](../rulebooks/bes-rulebook.md) [sa:bes](../samples/bes-sample.md) [sa:kinuya-accounting-bes-journal-file-issued](../samples/kinuya-accounting-bes-journal-file-issued-sample.md) [sa:kinuya-accounting-bes-import-reconciled](../samples/kinuya-accounting-bes-import-reconciled-sample.md) [sa:kinuya-accounting-bes-advisor-report-sent](../samples/kinuya-accounting-bes-advisor-report-sent-sample.md) [te](../templates/bes-template.md) [re](../recipes/bes-recipe.md) |

#### 2.1.4. User interface model

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [UI specification](../rulebooks/uis-rulebook.md) | UI Specification | `uis-<term>` | Defines the purpose of use, display items, and operations of a screen from the business user's point of view | Screen overview, purpose of use, display items, operations, transitions, error display, and so on | [ru](../rulebooks/uis-rulebook.md) [sa](../samples/uis-sample.md) [te](../templates/uis-template.md) re:— |
| [CLI specification](../rulebooks/clis-rulebook.md) | CLI Specification | `clis-<term>` | Defines, from the user's point of view, the purpose of use, operation flow, and output and errors of a group of CLI commands | Overview, purpose of use, operation flow, operations and command references, key points of output and generated files, exit codes, error display, and the user's next step, and so on | [ru](../rulebooks/clis-rulebook.md) [sa](../samples/clis-sample.md) [te](../templates/clis-template.md) re:— |
| [Business document specification](../rulebooks/bds-rulebook.md) | Business Document Specification | `bds-<term>` | Defines the purpose of use and display items of a business document from the business user's point of view | Document overview, purpose of use, display items, output timing, and so on | [ru](../rulebooks/bds-rulebook.md) [sa](../samples/bds-sample.md) [te](../templates/bds-template.md) |

#### 2.1.5. System functions

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [System functions index / Overall structure](../rulebooks/sf-index-rulebook.md) | System Functions Index | `sf-index` | Defines the overall structure and list of the functions realized by the system | Function ID, function name, overview, related processes, related specification IDs, and so on | [ru](../rulebooks/sf-index-rulebook.md) [sa](../samples/sf-index-sample.md) [te](../templates/sf-index-template.md) re:— |
| [System function (individual)](../rulebooks/sf-rulebook.md) | System Function | `sf-<term>` | Defines the purpose of an individual system function, its mapping to business processes and screens, and its processing requirements | Function purpose and overview, mapping to business processes and screens, inputs, outputs, and preconditions, processing requirements, non-functional constraints, operating steps and command references, verification viewpoints | [ru](../rulebooks/sf-rulebook.md) [sa](../samples/sf-sample.md) [te](../templates/sf-template.md) re:— |

#### 2.1.6. Glossary

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Glossary](../rulebooks/gl-rulebook.md) | Glossary | `gl-<domain>.yaml` | Defines the meanings of terms uniformly | Terms, definitions, aliases, classification, related terms, and so on | [ru](../rulebooks/gl-rulebook.md) [sa](../samples/gl-sample.yaml) [te](../templates/gl-template.yaml) |

### 2.2. External interface specifications

#### 2.2.1. List and overview of documents

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [External system interface list](../rulebooks/ifx-index-rulebook.md) | External System Interface List | `ifx-index.yaml` | Defines the integrations with external systems as a list (YAML) | Integration name, source, destination (external system), transmission method, format, timing | [ru](../rulebooks/ifx-index-rulebook.md) [sa](../samples/ifx-index-sample.yaml) [te](../templates/ifx-index-template.yaml) [re](../recipes/ifx-index-recipe.md) |
| [External API specification](../rulebooks/ifx-api-rulebook.md) | External API Specification | `ifx-api-<term>.yaml` | Defines API integration with external systems in OpenAPI format (YAML) | Endpoints, HTTP methods, requests / responses, status codes | [ru](../rulebooks/ifx-api-rulebook.md) [sa](../samples/ifx-api-sample.yaml) [te](../templates/ifx-api-template.yaml) |
| [External file exchange specification](../rulebooks/ifx-file-rulebook.md) | External File Exchange Specification | `ifx-file-<term>.yaml` | Defines file exchange with external systems in YAML | File format, transmission method, schedule, list of file fields | [ru](../rulebooks/ifx-file-rulebook.md) [sa](../samples/ifx-file-sample.yaml) [te](../templates/ifx-file-template.yaml) |
| [External message specification](../rulebooks/ifx-msg-rulebook.md) | External Message Specification | `ifx-msg-<term>.yaml` | Defines event / queue message integration with other systems in AsyncAPI + CloudEvents (YAML) | Channel names, message structure, endpoints, protocols | [ru](../rulebooks/ifx-msg-rulebook.md) [sa](../samples/ifx-msg-sample.yaml) [te](../templates/ifx-msg-template.yaml) |
| [External command integration specification](../rulebooks/ifx-cmd-rulebook.md) | External Command Interface Specification | `ifx-cmd-<term>.yaml` | Defines the invocation contract of external CLI commands in YAML | Command name, reference to the authoritative source, input and output streams, input and output files, side effects, exit codes, error handling | [ru](../rulebooks/ifx-cmd-rulebook.md) [sa](../samples/ifx-cmd-sample.yaml) [te](../templates/ifx-cmd-template.yaml) [re](../recipes/ifx-cmd-recipe.md) |

### 2.3. Architecture

#### 2.3.1. C4 (structure and dependencies)

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [C4 context diagram](../rulebooks/cxd-rulebook.md) | C4 Context Diagram | `cxd-<context>` | Defines, from a bird's-eye view, the relationships between the target system and the people and external systems “outside the boundary” | Diagram of the relationships among users, external systems, and this system | [ru](../rulebooks/cxd-rulebook.md) [sa](../samples/cxd-sample.md) [te](../templates/cxd-template.md) [re](../recipes/cxd-recipe.md) |
| [C4 container diagram](../rulebooks/cnd-rulebook.md) | C4 Container Diagram | `cnd-<context>` | Divides the target system into its main units of execution / deployment, and defines their relationships with users, external systems, and data stores | Web apps, APIs, batches, DBs, messaging platforms, and so on | [ru](../rulebooks/cnd-rulebook.md) [sa](../samples/cnd-sample.md) [te](../templates/cnd-template.md) [re](../recipes/cnd-recipe.md) |
| [C4 component diagram](../rulebooks/cpd-rulebook.md) | C4 Component Diagram | `cpd-<component>` | Decomposes a target container into its main components, and defines their relationships with external elements | Dependencies between the main components and people / roles, the target container boundary, DBs, external systems, and so on | [ru](../rulebooks/cpd-rulebook.md) [sa](../samples/cpd-sample.md) [te](../templates/cpd-template.md) [re](../recipes/cpd-recipe.md) |

#### 2.3.2. Infrastructure and technology selection (execution platform)

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Infrastructure diagram](../rulebooks/ifd-mermaid-rulebook.md) | Infrastructure Diagram | `ifd-<term>` | Defines the logical boundaries of the infrastructure (environments / networks / zones) and the flow of communication between the main components | Execution environments, networks, logical zones, web apps, API servers, DBs, and so on | [ru](../rulebooks/ifd-mermaid-rulebook.md) [sa](../samples/ifd-sample.md) [te](../templates/ifd-template.md) [re](../recipes/ifd-recipe.md) |
| [[specdojo:tsd-index-rulebook\|Technology stack index]] | Technology Stack Index | `tsd-index` | Gives a bird's-eye view, as a list, of the technologies adopted in the system and their responsibilities, and leads to the detailed definitions and the authoritative sources of the settings | Category, adopted technology, responsibility, version and authoritative source, scope of application, links to details | [ru](../rulebooks/tsd-index-rulebook.md) [sa](../samples/tsd-index-sample.md) [te](../templates/tsd-index-template.md) |
| [[specdojo:tsd-rulebook\|Detailed technology stack definition by technology area]] | Technology Stack Detail Definition | `tsd-<term>` | Defines, for each technology area and execution platform, the configuration, adopted settings, and the steps for installation and operation checks | Target environment and preconditions, overall configuration and connection paths, adopted technologies and settings, installation and connection steps, operation checks, constraints and troubleshooting | [ru](../rulebooks/tsd-rulebook.md) [sa](../samples/tsd-sample.md) [te](../templates/tsd-template.md) [re](../recipes/tsd-recipe.md) |

### 2.4. System design

System design follows the policy of **gathering the authoritative source (SSOT) in code and definition files (Code as Spec)**, and does not copy implementation details into documents. The traditional implementation data flow diagram, implementation class diagram, DB logical and physical definitions, implementation screen specification, internal interfaces, batch design, and settings list are not created as separate documents; instead, keep the primary information reachable from `sysd-index`. `Content requirements`, `Writing the list of authoritative sources`, and `Prohibited content` in the [[specdojo:sysd-index-rulebook|System Design Index (SYSD Index) Rulebook]] are the authoritative source for how to choose the SSOT for each area and what is not copied into documents, and `General policy` and `Position in the documentation` in the [[specdojo:sysd-rulebook|System Design Topic (SYSD) Rulebook]] are the authoritative source for the extent to which individual design concerns are split out as `sysd-<term>`.

#### 2.4.1. List and overview of documents (minimum set)

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [[specdojo:sysd-index-rulebook\|Overall structure (link collection)]] | System Design Index | `sysd-index` | Gathers in one place the navigation links to the SSOT, derived files, and change paths of the system design, so that design information does not get lost | Authoritative sources, derived files, and change paths for APIs and external integration, data contracts, DB, and migration, module boundaries, settings and execution configuration, Jobs and periodic processing, monitoring, logs, and notifications, and source control and CI | [ru](../rulebooks/sysd-index-rulebook.md) [sa](../samples/sysd-index-sample.md) [te](../templates/sysd-index-template.md) [re](../recipes/sysd-index-recipe.md) |
| [[specdojo:sysd-critical-flows-rulebook\|Critical flows]] | System Design Critical Flows | `sysd-critical-flows` | Visualizes only the flows that “cause accidents if not read”, and creates a common understanding for implementation, testing, and operations | For up to 5 flows (idempotency / compensation / asynchrony / ordering / consistency / external interface failure, and so on), defines the boundaries, persistence points, rerunnability, and behavior on failure with a diagram or bullet points | [ru](../rulebooks/sysd-critical-flows-rulebook.md) [sa](../samples/sysd-critical-flows-sample.md) [te](../templates/sysd-critical-flows-template.md) [re](../recipes/sysd-critical-flows-recipe.md) |
| [[specdojo:sysd-cross-cutting-policy-rulebook\|Cross-cutting policy]] | System Design Cross-cutting Policy | `sysd-cross-cutting-policy` | Makes the common rules that affect the whole implementation an SSOT, and prevents variations in implementation from place to place | Error format / exception classification, timeouts and retries, idempotency keys, transaction boundaries, logs / audit logs, tracing, security (implementation principles of authentication and authorization), versioning, hierarchy of setting overrides | [ru](../rulebooks/sysd-cross-cutting-policy-rulebook.md) [sa](../samples/sysd-cross-cutting-policy-sample.md) [te](../templates/sysd-cross-cutting-policy-template.md) [re](../recipes/sysd-cross-cutting-policy-recipe.md) |
| [[specdojo:sysd-rulebook\|System design topic]] | System Design Topic | `sysd-<term>` | Defines, as a separate volume, the design decisions and responsibility boundaries that bundle a specific design concern or several methods and providers | Purpose and scope of application, design policy and reasons for adoption, division and boundaries of responsibilities, main flows, links to the SSOT of settings and interfaces, failure, rerun, and permission constraints, list of child designs (for a hub), verification viewpoints | [ru](../rulebooks/sysd-rulebook.md) [sa:head-office-product-lookup](../samples/sysd-head-office-product-lookup-sample.md) [sa:head-office](../samples/sysd-head-office-sample.md) |
| [[specdojo:dss-rulebook\|Design system]] | Design System Specification | `dss-<term>` (default: `dss-common`) | Aligns the appearance of the GUI and its presentation during operation, and sets the design rules that meet the usability targets | Design tokens, how to use components, layout patterns, state display, accessibility, references to the authoritative sources, verification method | [ru](../rulebooks/dss-rulebook.md) [sa](../samples/dss-sample.md) |

Place DSS deliverables in `docs/ja/product/040-system-design/`. UIS holds the purpose, items, operations, and transitions of each screen, and NFR holds the measurable usability targets. Wireframes are not maintained as documents; create prototypes from UIS and DSS and put them in the product's repository.

### 2.5. Implementation

The only kata at the implementation stage is the coding rules that the agent reads right before implementing. No implementation design documents are kept; the division of modules and component boundaries are decided in the architecture and system design, and the languages and libraries to use in the technology stack index.

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [[specdojo:cdr-rulebook\|Coding rules (instructions for agents)]] | Coding Rules (Agent Instructions) | `.github/instructions/<language>.instructions.md` | Sets the way of writing and verification for each language and framework in one authoritative source, and has agents read it through wrappers for each environment | Basic policy, modules and imports, types, error handling, naming, commands for tests and verification, prohibited content | [ru](../rulebooks/cdr-rulebook.md) [sa](../samples/cdr-sample.md) [te](../templates/cdr-template.md) |

### 2.6. Business acceptance criteria

See the end of the “Impact analysis” section for how to show the mapping (traceability) from needs to specifications and tests.

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Business acceptance criteria](../rulebooks/bac-rulebook.md) | Business Acceptance Criteria | `bac-<term>` | Defines the conditions that show the result can be accepted for the business | Business scenarios, acceptance criteria, premises, operations, expected results, and so on | [ru](../rulebooks/bac-rulebook.md) [sa:bac](../samples/bac-sample.md) [sa:kinuya-accounting-bac](../samples/kinuya-accounting-bac-sample.md) [te](../templates/bac-template.md) [re](../recipes/bac-recipe.md) |

### 2.7. Non-functional requirements

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Non-functional requirements](../rulebooks/nfr-index-rulebook.md) | Non-Functional Requirements | `nfr-index` | Manages non-functional requirements in separate volumes for 8 categories, and centralizes them in a measurable and verifiable form | Reliability, availability, maintainability, integrity, security and safety, performance, operations, usability (purpose, representative indicators, and verification links of each category) | [ru](../rulebooks/nfr-index-rulebook.md) [sa](../samples/nfr-index-sample.md) [te](../templates/nfr-index-template.md) |
| [Non-functional requirements / Reliability](../rulebooks/nfr-reliability-rulebook.md) | Non-Functional Requirements / Reliability | `nfr-reliability` | Defines the prevention of failures and malfunctions | Failure rate, mean time between failures (MTBF), error rate, data validation rules | [ru](../rulebooks/nfr-reliability-rulebook.md) [sa](../samples/nfr-reliability-sample.md) [te](../templates/nfr-reliability-template.md) [re](../recipes/nfr-recipe.md) |
| [Non-functional requirements / Availability](../rulebooks/nfr-availability-rulebook.md) | Non-Functional Requirements / Availability | `nfr-availability` | Defines the continuity of system operation | Operating rate, RTO/RPO, failover, redundancy, backup | [ru](../rulebooks/nfr-availability-rulebook.md) [sa](../samples/nfr-availability-sample.md) [te](../templates/nfr-availability-template.md) [re](../recipes/nfr-recipe.md) |
| [Non-functional requirements / Maintainability](../rulebooks/nfr-maintainability-rulebook.md) | Non-Functional Requirements / Maintainability | `nfr-maintainability` | Defines the ease of change and the ease of recovery | Mean time to repair (MTTR), change lead time, log granularity | [ru](../rulebooks/nfr-maintainability-rulebook.md) [sa](../samples/nfr-maintainability-sample.md) [te](../templates/nfr-maintainability-template.md) [re](../recipes/nfr-recipe.md) |
| [Non-functional requirements / Integrity](../rulebooks/nfr-integrity-rulebook.md) | Non-Functional Requirements / Integrity | `nfr-integrity` | Defines data accuracy and the prevention of tampering | Consistency verification, audit trail, transaction boundaries | [ru](../rulebooks/nfr-integrity-rulebook.md) [sa](../samples/nfr-integrity-sample.md) [te](../templates/nfr-integrity-template.md) [re](../recipes/nfr-recipe.md) |
| [Non-functional requirements / Security and safety](../rulebooks/nfr-security-safety-rulebook.md) | Non-Functional Requirements / Security and Safety | `nfr-security-safety` | Defines the prevention of misuse and security | Authentication and authorization, SLA for vulnerability response, encryption, access control | [ru](../rulebooks/nfr-security-safety-rulebook.md) [sa](../samples/nfr-security-safety-sample.md) [te](../templates/nfr-security-safety-template.md) [re](../recipes/nfr-recipe.md) |
| [Non-functional requirements / Performance](../rulebooks/nfr-performance-rulebook.md) | Non-Functional Requirements / Performance | `nfr-performance` | Defines responsiveness and processing capacity | P95/P99 latency, RPS (throughput), resource efficiency | [ru](../rulebooks/nfr-performance-rulebook.md) [sa](../samples/nfr-performance-sample.md) [te](../templates/nfr-performance-template.md) [re](../recipes/nfr-recipe.md) |
| [Non-functional requirements / Operations](../rulebooks/nfr-operations-rulebook.md) | Non-Functional Requirements / Operations | `nfr-operations` | Defines monitoring, procedures, and continued operation | Alert detection rate, recovery achievement rate, completeness of operating procedures | [ru](../rulebooks/nfr-operations-rulebook.md) [sa](../samples/nfr-operations-sample.md) [te](../templates/nfr-operations-template.md) [re](../recipes/nfr-recipe.md) |
| [Non-functional requirements / Usability](../rulebooks/nfr-usability-rulebook.md) | Non-Functional Requirements / Usability | `nfr-usability` | Defines ease of use and the prevention of operating errors | Task completion rate, operating error rate, clarity of error messages | [ru](../rulebooks/nfr-usability-rulebook.md) [sa](../samples/nfr-usability-sample.md) [te](../templates/nfr-usability-template.md) [re](../recipes/nfr-recipe.md) |

### 2.8. System acceptance criteria

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [System acceptance criteria](../rulebooks/sac-rulebook.md) | System Acceptance Criteria | `sac-<term>` | Defines the pass criteria for the system as a whole | Acceptance conditions for functions, non-functional aspects, failures, migration, and so on | [ru](../rulebooks/sac-rulebook.md) [sa](../samples/sac-sample.md) [te](../templates/sac-template.md) [re](../recipes/sac-recipe.md) |

### 2.9. Tests

Tests are handled with the 5 kinds of Contract-Based Testing kata. Follow `General policy` in the [[specdojo:cbt-policy-rulebook|Testing Policy Rulebook]] for the order of checking and the authoritative sources of cases and execution results. See the end of the “Impact analysis” section for the mapping from needs to tests. The 13 kinds per phase (`tsp-index`, `utc-index`, `utc-<term>`, `itc-index`, `itc-<term>`, `etc-index`, `etc-<term>`, `stc-index`, `stc-<term>`, `atc-index`, `atc-<term>`, `trc-requirements-to-tests`, `imp-test`) are deprecated.

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [Testing policy](../rulebooks/cbt-policy-rulebook.md) | Contract-Based Testing Policy | `cbt-policy` | Decides what is checked as a contract, and which stage gates must be passed to move ahead | How to divide contracts (4 layers, and own side / other side), stages and gates, stand-ins and environments, what people check | [ru](../rulebooks/cbt-policy-rulebook.md) [sa](../samples/cbt-policy-sample.md) [te](../templates/cbt-policy-template.md) [re](../recipes/cbt-policy-recipe.md) |
| [Contract list](../rulebooks/cbt-contracts-rulebook.md) | Contract-Based Testing Contracts | `cbt-contracts` | Puts the contracts checked by tests in one table, so that where each is checked can be looked up | Population for the checks, own side / other side of each contract, layer, authoritative source, what to check, location of the tests, pairs that do not apply, out of scope and where it is covered | [ru](../rulebooks/cbt-contracts-rulebook.md) [sa](../samples/cbt-contracts-sample.md) [te](../templates/cbt-contracts-template.md) [re](../recipes/cbt-contracts-recipe.md) |
| [Contract consistency check](../rulebooks/cbt-consistency-rulebook.md) | Contract-Based Testing Contract Consistency | `cbt-consistency` | Decides by which means discrepancies between contracts and the validity of the contracts of scenarios are checked | Means for each comparison (types, schemas, diff checks, traces, human checks), how pass or fail is decided, where results are put, records of human checks | [ru](../rulebooks/cbt-consistency-rulebook.md) [sa](../samples/cbt-consistency-sample.md) [te](../templates/cbt-consistency-template.md) [re](../recipes/cbt-consistency-recipe.md) |
| [Smoke test](../rulebooks/cbt-smoke-rulebook.md) | Contract-Based Testing Smoke | `cbt-smoke` | Decides the minimum path checked end to end in the deployed environment and the conditions of the gate | Path, observation points, and the contracts that are the basis, gate conditions, environment and test data | [ru](../rulebooks/cbt-smoke-rulebook.md) [sa](../samples/cbt-smoke-sample.md) [te](../templates/cbt-smoke-template.md) [re](../recipes/cbt-smoke-recipe.md) |
| [Test implementation](../rulebooks/cbt-test-code-rulebook.md) | Contract-Based Testing Test Code | `cbt-test-code` | Aligns the way test code is written so that pass or fail of contracts can be decided from the report alone | Test names and contracts, how to choose cases, stand-ins, records of the other side's contracts, specifying states and the report, records of tests performed by people | [ru](../rulebooks/cbt-test-code-rulebook.md) [sa](../samples/cbt-test-code-sample.md) [te](../templates/cbt-test-code-template.md) [re](../recipes/cbt-test-code-recipe.md) |

### 2.10. Operations

#### 2.10.1. List and overview of documents

<!-- prettier-ignore -->
| Document | English name | Recommended filename | Purpose | Main contents | Kata |
| --- | --- | --- | --- | --- | --- |
| [[specdojo:opd-index-rulebook\|Operations policy and design (overall structure)]] | Operations Policy and Design Index | `opd-index` | Defines steady-state operations after the switchover as “the way they should be”, and makes operational quality (SLO/SLA, demarcation of responsibilities, controls) an SSOT | Scope and premises of operations / SLO, SLA, KPI / team structure and demarcation of responsibilities (RACI, on-call duty, escalation) / monitoring and alert policy (indicators, thresholds, notification destinations, first response) / incident response policy (priority, stop decisions, announcements) / change management (releases, setting changes, approval, rollback) / backup and restore policy (RTO/RPO) / permission and account operation (inventory, audit logs) / periodic operation policy (batches, inspections) / inquiry handling policy (contact point, classification, response targets) / links to related documents (`opr-index` and so on) | [ru](../rulebooks/opd-index-rulebook.md) [sa](../samples/opd-index-sample.md) [te](../templates/opd-index-template.md) re:— |
| [[specdojo:opd-rulebook\|Operations policy and design (individual)]] | Operations Policy and Design | `opd-<term>` | Defines, as a separate volume, the differences in controls from `opd-index` for a specific operations domain (monitoring, incident response, permissions, and so on) | Overview of the target operations domain, supplements, concretizations, and exceptions to the relevant sections of `opd-index`, links to `opr-index` and the target procedures | [ru](../rulebooks/opd-rulebook.md) [sa:access-control](../samples/opd-access-control-sample.md) [sa:incident-management](../samples/opd-incident-management-sample.md) [sa:monitoring](../samples/opd-monitoring-sample.md) re:— |
| [[specdojo:opr-index-rulebook\|Operations procedure (overall structure)]] | Operations Procedure Runbook Index | `opr-index` | Defines operations work as reproducible procedures and evidence conventions, and creates a state in which anyone who performs them gets the same result | Scope and premises of the procedures / daily, weekly, and monthly inspection procedures / incident response procedures (P1/P2…, isolation, first response, recovery) / alert handling procedures (check → interim response → permanent response) / backup check and restore procedures (including drills) / batch reruns and handling of failures / operational change work (setting changes, deployment, rollback) / procedures for granting and revoking accounts / first-response procedures for inquiries / evidence (logs, tickets, checklists, records of execution) / links to related documents (see `opd-index`) | [ru](../rulebooks/opr-index-rulebook.md) [sa](../samples/opr-index-sample.md) [te](../templates/opr-index-template.md) re:— |
| [[specdojo:opr-rulebook\|Operations procedure (individual)]] | Operations Procedure Runbook | `opr-<term>` | Defines, as a separate volume, the concrete procedures and individual decisions for a specific work area (incidents, monitoring, batches, permissions, and so on) | Concrete procedures for the target area based on the common conventions of `opr-index`, decision branches, completion conditions, evidence requirements, links to related documents | [ru](../rulebooks/opr-rulebook.md) [sa:access-control](../samples/opr-access-control-sample.md) [sa:backup-restore](../samples/opr-backup-restore-sample.md) [sa:batch](../samples/opr-batch-sample.md) [sa:change](../samples/opr-change-sample.md) [sa:incident](../samples/opr-incident-sample.md) [sa:monitoring](../samples/opr-monitoring-sample.md) [sa:support](../samples/opr-support-sample.md) [te](../templates/opr-template.md) re:— |
