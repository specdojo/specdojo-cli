---
specdojo:
  id: specdojo:docs-structure-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: be1b43b638cd555dba49c8cbcdb7913cd6496c3cbc0061578cd8ddef6b6d6d36
    date: "2026-12-24"
---

# Documentation Structure Guide

This guide describes the overall structure of the documents handled in SpecDojo.
It covers the classification, life cycle, logical relationships, and location of documents.

**Audience**

- Users who introduce SpecDojo and design the location of product documents and project documents, and repository administrators

**What you will learn from this document**

- How to think about the division between the project repository and product repositories, the classification of documents, document owners, the naming policy, and the standard directory structure
- The relationship between deliverables and kata (philosophy / standard / rulebook / recipe / sample / template)

**What to read next**

- See the [[specdojo:needs-to-implementation-philosophy|Needs to Implementation Philosophy]] for the differences between needs, requirements, specifications, design, and implementation.
- See the [[specdojo:track-design-guide|Track Design Guide]] for how tracks are composed and their execution order, and the [[specdojo:deliverables-reference|Deliverables Reference]] for the purpose of each deliverable.
- See the [[specdojo:directory-layout-reference|Directory Layout Reference]] for the complete directory structure at the file level.

**What this document does not cover**

- The definitions themselves of needs, requirements, specifications, design, and implementation
- The order in which a project selects and examines deliverables, and GO/NOT GO decisions
- The detailed execution order, owners, dates, and iterations on the Schedule (for these operational details, as opposed to structural relationships, see the [[specdojo:schedule-design-guide|Schedule Design Guide]] / [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]])

The classification and structure in this guide show the units in which documents are managed and where they are placed. They do not show development processes or the order in which deliverables are created.

You do not need to read every section from the beginning; choose by purpose.

| What you want to check                                         | Section to read                                                                                                                                                            |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How to think about document classification and responsibility  | From `Overall structure of the documents handled in SpecDojo` to `Document owners`                                                                                         |
| Relationship between deliverables and kata                     | `Relationship between deliverables and kata`                                                                                                                               |
| Policy for naming and structuring directories                  | From `Naming rules for directories and files` onward                                                                                                                       |
| Operating in a repository separate from the product            | `Separate-repository setup`                                                                                                                                                |
| Moving from a single-repository to a separate-repository setup | The end of “Boundaries of the current implementation” in the [[specdojo:multi-repository-guide\|Multi-Repository Operation Guide]] (carrying over the checkpoint of a Job) |
| Complete list of locations at the file level                   | [[specdojo:directory-layout-reference\|Directory Layout Reference]]                                                                                                        |

## 1. Overall structure of the documents handled in SpecDojo

- SpecDojo manages project documents and kata together in a project repository (`<app>-specdojo`) that is separate from the product repository. Run the SpecDojo CLI and generate the doc index in the project repository.
- One project repository contains multiple projects, and project documents are created for each project.
- Project repositories and products do not correspond one to one. Each project declares the product repositories it changes in `repos` of `.specdojo/specdojo.config.json`. Several projects can manage the same product, and a project that manages another product can be added to the same project repository (e.g. prj-0001 and prj-0002 in `app1-specdojo/` manage `app1/`, and prj-0003 manages `app1-lp/`).
- In the default separate-repository setup, place product documents in each product repository, and project documents and kata in the project repository. In a single-repository setup, place product documents in the `docs/` root of the same repository as well.
- As a rule, make a deliverable ID unique within one `docs/` root. See `Range in which an ID is unique` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the rules for identification across repositories.

### 1.1. Choosing a setup

For an adopting project, a **separate-repository setup is the default**: it keeps updates of SpecDojo deliverables, status transitions of the register, and execution records of exec out of the Git history of the product. Choose a single-repository setup only when deliverables and implementation move in the same change and their history must also be handled as one. The CLI allows either setup and does not enforce this choice.

See `Separate-repository setup` for locations in a separate-repository setup, and “Boundaries of the current implementation” in the [[specdojo:multi-repository-guide|Multi-Repository Operation Guide]] for the constraints of the current implementation.

### 1.2. Translated documents

A translation has the same ID as the authoritative document, and records the version it was translated from in `translated_from`. YAML files and the templates for plans and results (`exec-templates`) cannot hold it in their frontmatter, so they are recorded in the list `docs/<locale>/translated-from.yaml`. See `ID policy for multilingual documents (language scope)` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for how to write it, and `index stale-translations` in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for how to find translations that have become out of date.

## 2. Classification of documents

Documents are classified into two types: product documents and project documents.

### 2.1. Product documents

**Documents that explain the latest state of the product.**

They are created when a product is newly built, and updated each time the product is modified. They contain, for the product,

- definitions from requirements to design, and
- definitions of quality assurance.

They are managed throughout the life cycle of the product.

Product documents

- always represent what is “currently correct”.
- do not include decisions and background specific to a project; where necessary, these are reflected from project documents.
- have their revision history managed in the version control system.

### 2.2. Project documents

**Documents created for each project when the product is built or modified.**

For each individual project, they contain

- business needs: purpose and aims, scope, and issues and countermeasures,
- the current state, the impact of introduction and change, and the migration plan, and
- project management.

They are archived after the project is completed.

## 3. Document owners

The following symbols are a classification that briefly shows the main decision viewpoint of a deliverable in the structure diagram. They are not the Role codes used in the Schedule and `pm-roles.yaml`.

| Owner          | Symbol | Abbreviation | Role                                                    |
| -------------- | ------ | ------------ | ------------------------------------------------------- |
| Business owner | 🧭     | BO           | Makes the final judgment on value                       |
| Engineer       | ⚙️     | EN           | Makes the judgment on technical realization and quality |

Define the actual responsibilities with Role codes. 🧭 mainly corresponds to `PO` / `BA`, and ⚙️ mainly to `ARC` / `DEV` / `QE`, but the division of responsibilities of each project takes precedence. See the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] for the definitions of Role, Member, and Task owner.

## 4. Structure of documents

### 4.1. Legend

```mermaid
flowchart TB
  ProductDocument["Product<br>document<br>🧭 or/and ⚙️"]
  ProjectDocument["Project<br>document<br>🧭 or/and ⚙️"]
  Deliverable((Deliverable))
  classDef projectWise fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef productSpec fill:#d0ebff,stroke:#1c7ed6,color:#000;

  class ProjectDocument projectWise;
  class ProductDocument,Deliverable productSpec;
```

### 4.2. Document structure diagram

The following diagram shows containment and logical relationships among groups of documents. The arrows do not show the order in which deliverables are created or dependencies on the Schedule.

```mermaid
flowchart TB
  subgraph Project[Project]
  direction LR
    subgraph Needs[Needs]
      direction LR
      OBJ["Purpose and aims<br>🧭"]
      SCP["Scope<br>🧭"]
      CS["Issues and countermeasures<br>🧭"]
      OBJ ~~~ SCP ~~~ CS
    end
    PM["Project management<br>🧭 / ⚙️"]
    Needs ~~~ PM
  end

  subgraph D2M[Development to migration]
    direction TB
    subgraph D2T[Development to testing]
      direction TB
      subgraph Product[Product]
      direction LR
        BM((Business<br>model))
        Data((Data))
        Srv((Service))
        BM<-->Data<-->Srv
        BM<-->Srv
      end

      subgraph Development[Product requirements to design]
      direction TB
        subgraph BusinessSpec["Business specifications<br>(including business requirements)"]
          BS["Business specification<br>🧭"]
          EI["External interface specification<br>🧭 / ⚙️"]
        end
        SD["System design<br>⚙️"]
        ACH["Architecture design<br>⚙️"]
        BS-->SD
        EI-->SD
        ACH-->SD
      end

      subgraph Quality[Product quality assurance]
      direction TB
          NFR["Non-functional requirements<br>🧭 / ⚙️"]
          BAC["Business acceptance criteria (specification)<br>🧭"]
          SAC["System acceptance criteria (specification)<br>⚙️"]
          TST["Test specification, design, and implementation<br>🧭 / ⚙️"]
          NFR-->SAC-->TST
          BAC-->TST
      end

      Development-->|Implementation|Product
      Quality-->|Quality assurance|Product
    end
    subgraph Migration[Migration]
      MYG["Migration design<br>🧭 / ⚙️"]
    end
    D2T<-->Migration
  end

  subgraph Operation[Operations]
    OPS["Operations design<br>🧭 / ⚙️"]
  end

  Project <-->|Purpose and aims / management| D2M <-->Operation

  classDef projectWise fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef productSpec fill:#d0ebff,stroke:#1c7ed6,color:#000;

  class OBJ,SCP,CS,PM,MYG projectWise;
  class BS,EI,ACH,SD,NFR,BAC,SAC,TST,BM,Data,Srv,OPS productSpec;
```

Notes:

- Architecture design in the diagram represents the design of the overall structure that comes before individual specifications.
- “Including business requirements” means that the beginning of a business specification includes content equivalent to business requirements (such as scope, success conditions, and constraints).

## 5. Relationship between deliverables and kata

The [[specdojo:practice-system-composition-guide|Kata Composition Guide]] is the authoritative source for the relationship between deliverables and the kata that support their creation (philosophy / standard / rulebook / recipe / template / sample / guide / reference), the role of each type, and how kata are tied to deliverables (the resolution mechanism). See the [[specdojo:approach-reference|approach Reference]] for the policy on referring to rulebook / recipe / sample / template according to `approach`.

This guide does not cover the management of execution (expansion from the deliverable catalog to the Schedule, tasks, plans, and results). See `From deliverables to execution management` in the [[specdojo:specdojo-overview-guide|Overview Guide]] for the overall picture, the [[specdojo:schedule-design-guide|Schedule Design Guide]] for the relationship between the deliverable catalog and the Schedule and for task design, and the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for where execution records are placed.

## 6. Naming rules for directories and files

Making directory names and file names correspond to the id defined in the frontmatter is recommended.
If you do not make them correspond to the id (such as when you use Japanese names), adopt a consistent naming convention.

Decide whether a directory name has a number prefix by what the directory holds, not by whether it is managed in the deliverable catalog.

- With a number, `NNN-`: a tree of documents that grow through revision, such as plans and design documents. The reading order has meaning and is shown by the number (e.g. `020-project-definition/`).
- Without a number: ledgers, records, and execution state that cut across the whole project or product. The number of entries grows over time, there is no reading order, and `.specdojo/specdojo.config.json` refers to them directly by path (e.g. `controls/`, `execution/`).

Do not create a migration guide for each version. Write the migration notes for each version in “Migration notes” of `CHANGELOG.md` ([[specdojo:release-v0-3-0-migration-guide]] is deprecated).

## 7. Structure of project documents

### 7.1. Policy for structuring the directory hierarchy

Give each project a project id, and store its documents under `projects/<prj-id>/`.

#### 7.1.1. Domain documents

- Divide documents into a directory for each classification (domain).
- Decide whether to divide a domain further into subdirectories by whether a deeper hierarchy will grow inside it
  or the number of documents will keep increasing. The current state, impact analysis, and migration plan each have their own deliverable catalog and track,
  so they are separated at the top level as `040-current-state/`, `050-impact-analysis/`, and `060-migration-planning/`.
- Place the impact analysis of the whole project directly under `050-impact-analysis/`, and divide the impact analyses of individual change requests, whose number grows,
  into `pjr-xxxx-<topic>/` for each change request. For the naming rules, follow
  `Project-related documents` in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]].
- On the other hand, where the number of deliverables is fixed and no hierarchy grows, as in `030-project-management/`,
  place them flat, as in `020-project-definition/`. The groups in `dct-<domain>.yaml` declare how the documents are ordered,
  so you do not need to create a directory for each group (several groups can share
  the same `base_path`).

#### 7.1.2. Cross-cutting documents

- Place cross-cutting directories directly under the project, not under a particular domain.
  This is because the register items in `controls/project-register/` and the execution plans in `execution/runs/<origin>/<item ID>/<run ID>/plan.md`
  cover deliverables of every domain, including the project definition and product changes.
- Whether they are managed in the deliverable catalog is independent of their location.
  The `domain` of each `dct-<domain>.yaml` decides which domain they are classified into.
  For example, `dct-project-management.yaml`
  (`domain: project-management`) manages `controls/` and `reporting/`. The authoritative source for the overall plan is the epics in `controls/project-register/`.
  Manage the planning deliverables in `schedule/` with `dct-planning.yaml` (`domain: planning`), and
  follow the [[specdojo:timeline-design-guide|Timeline to Epic Migration Guide]] for handling the former `timeline/tml-index.yaml`.
  `routines/`, `controls/generated/`, and each `generated/` are input/output areas of the CLI, so they are not managed in the catalog.

Place derived views directly under cross-cutting directories, such as `controls/generated/` and `schedule/generated/`. Gather derived views for traceability, such as a table that maps needs to specifications, in `controls/generated/traceability/`. Store the state, history, and locks of routines on the machine, outside Git, following the [[specdojo:routine-operation-guide|routine Operation Guide]], and place the locks of exec in `execution/exec/.locks/`, which Git ignores.

Place reusable Job Definitions in `jobs/`. See “List of record locations and names” in the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for where each job run is placed, and [[sysd-job-execution|Job Execution Design]] for how a Job is processed.

### 7.2. Overview of the directory structure

Project documents are laid out under `projects/<prj-id>/` as domains (with a number, `NNN-`) and cross-cutting areas (without a number). The top level is as follows.

```text
projects/<prj-id>/
├── 010-deliverables-catalog/   # Deliverable catalog (dct-index.yaml, dct-*.yaml, generated/)
├── 020-project-definition/     # Project definition (prj-*.md)
├── 030-project-management/     # Project management (pm-*)
├── 040-current-state/          # Current state (snapshots of the product deliverables needed)
├── 050-impact-analysis/        # Impact analysis of introduction and change (individual change requests go in pjr-xxxx-<topic>/)
├── 060-migration-planning/     # Migration plan, migration design, and cutover plan
├── ...                         # Deliverable domains from 070- onward
├── controls/                   # Management ledgers and derived views (register, generated/)
├── schedule/                   # Schedule (sch-*.yaml)
├── routines/                   # Routines for periodic execution (rtn-*.yaml)
├── jobs/                       # Reusable Job Definitions (job-*.yaml)
├── execution/                  # Execution management (runs / exec/events / grade / jobs / generated)
└── reporting/                  # Reports (progress reports and meeting minutes)
```

See `Structure of project documents` in the [[specdojo:directory-layout-reference|Directory Layout Reference]] for the complete tree at the file level.

Create `reporting/progress-reports/` when you save a deliverable such as a weekly report for the first time. It is not created just by placing the definition of a job or routine. An agent-type job expands its work instructions into an exec plan, and the agent writes the report and creates the directory in which it is saved. The output destination is a path relative to `base_path` of the project.

### 7.3. Keeping old documents that are not published

Keep old documents that have been deprecated in `trash/` inside the document tree. The locations are `docs/ja/product/trash/` (product documents), `docs/ja/projects/<project-id>/trash/` (project documents), and `docs/ja/specdojo/trash/` (kata documents). Move project documents, and product documents in the same repository, with `specdojo deliverable trash`. This command cannot move product documents in a separate-repository setup (those whose `path` in the catalog begins with `<repo>:`), so move them by hand. For both procedures, see “Moving to the `trash` directory” in the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]].

Documents with a `trash` segment in their path are handled as follows.

- They do not appear in the pages, sidebar, or search of the documentation site. Wikilinks and Markdown links to them resolve to the source in the repository.
- They remain in the doc index. Their ID and body do not change, so wikilinks from past plans, results, and tickets do not break.
- `path` in the catalog points to the new location. They are not put back into the search for current documents in the catalog or the targets of grade.

## 8. Structure of product documents

### 8.1. Overview of the directory structure

Product documents are laid out under `product/` as domains for requirements to design, quality assurance, and operations, each with an `NNN-` number. The top level is as follows.

```text
product/
├── 010-business-specs/               # Business specifications (data / business model / screens and business documents / common)
├── 020-external-interface-specs/     # External interface specifications (ifx-*.yaml)
├── 030-architecture/                 # Architecture (C4 and infrastructure)
├── 040-system-design/                # System design
├── 050-business-acceptance-criteria/ # Business acceptance criteria
├── 060-non-functional-requirements/  # Non-functional requirements
├── 070-system-acceptance-criteria/   # System acceptance criteria
├── 080-test-specs/                   # Test specifications (catalogs from unit to acceptance)
└── 090-operations/                   # Operations (policy, design, and procedures)
```

See `Structure of product documents` in the [[specdojo:directory-layout-reference|Directory Layout Reference]] for the complete tree at the file level.

## 9. Separate-repository setup

In a separate-repository setup, manage the operational records of SpecDojo in the project repository. A project repository is a repository that holds project documents, such as the register, plans, and execution records, together with the kata. One project repository can store multiple projects.

This section covers the adoption conditions and locations. See the [[specdojo:multi-repository-guide|Multi-Repository Operation Guide]] for the range that exec handles, tracing with `Refs:`, the order of worktrees and integration, and failure and resumption.

### 9.1. Adoption conditions

Follow `Choosing a setup` to choose between a separate-repository setup and a single-repository setup. In a separate-repository setup, use it as follows according to what you handle.

| What you handle                                                   | How to use it                                                                                 |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Only project documents and the operational records of SpecDojo    | You can complete catalog, Schedule, exec, and grade within `app1-specdojo/`                   |
| Changing product documents or implementation in one register item | Declare `repos` in the project, and integrate all the repositories with `exec run --worktree` |

For an item that changes a product repository (such as `app1/`), declare `repos` in the project in `.specdojo/specdojo.config.json` before running it. See “Keys of `repos`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for how to write the declaration. There is no limit on the number of product repositories you can declare, and one item can change the project repository and several product repositories. A declared repository can be the target of an exec task, and an orchestrator started with `specdojo orchestrator launch` can also refer to it and change it. A repository that is not declared is outside the control of exec and the orchestrator, and agents in `app1-specdojo/` must not update it directly.

### 9.2. Directory layout

Under a parent directory for each product (e.g. `app1-workspace/`), place three roots as directories independent of each other. `app1/` and `app1-specdojo/` are separate Git repositories. `app1-specdojo-worktrees/` is an area for worktrees, placed outside both repositories.

```text
app1-workspace/
├── app1/                    # Product repository
│   ├── src/
│   └── docs/ja/product/     # Product documents, updated in sync with the implementation
├── app1-specdojo/           # Project repository
│   ├── .specdojo/
│   ├── docs/ja/projects/
│   └── package.json          # Install the CLI with npm i -D specdojo
└── app1-specdojo-worktrees/ # Location of the worktree for each task
```

The project paths in `.specdojo/specdojo.config.json` are relative to `app1-specdojo/`. `config init` builds `run.worktree_base` from the directory name of the repository, so in this example it becomes `../app1-specdojo-worktrees`. Run the SpecDojo CLI, resolve project deliverables, generate the doc index, and validate operational records on the `app1-specdojo/` side.

To open the project repository and the product repositories in VS Code at the same time, run `specdojo config scaffold --workspace` to create `<project-id>.code-workspace`. The workspace includes the project repository itself (`.`) and each declared product repository (`repos[].path`), so you can work across worktrees and neighboring repositories seamlessly.

### 9.3. Location of product documents

Product documents are revised in sync with the implementation, so place them in `app1/docs/ja/product/`. Also place in `app1/` the accompanying documents that are read at the same revision as the code, such as the README, API references generated from the source code, and instructions for users of the package.

Place `docs/ja/projects/` and `docs/ja/specdojo/` in `app1-specdojo/`. The former holds the purpose, decisions, plans, and execution records specific to projects. The latter holds the kata that SpecDojo distributes, and the rulebook / recipe / sample / template that users create, which are placed in an authority subdirectory under the directory of each type. With this boundary, documents that need the same revision as the content of the product remain in the history of `app1/`, and the records that SpecDojo makes and the reusable kata remain in the history of `app1-specdojo/`.

To manage product documents as deliverables, make `base_path` of the catalog resolve to a declared repository, as in `app1:docs/ja/product`. schedule, exec, and grade handle those deliverables as documents of `app1`. `targets` of the exec plan becomes `app1:<path>`, and changes are committed in the task worktree of `app1`. grade does not write to the deliverables, and saves its results in a sidecar for each document in `app1-specdojo/` (`execution/grade/results/app1/`). The doc id of a product document does not go into `.specdojo/doc-index.json`, but you can also refer to it by doc id in `index lookup` and in `targets` of exec. See “Keys of `repos`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the rules of resolution.

#### 9.3.1. Contract of doc-index.json

`docs/specdojo/schemas/v1/doc-index.schema.yaml` is the authoritative source for the form of `.specdojo/doc-index.json` and the conditions for raising `version`. `specdojo build --only index` checks against this schema before writing, and if the form does not pass, it fails without writing.

The VS Code extension also reads this schema as a contract. See the README of the extension's repository (`specdojo/specdojo-vscode`) for the keys that the extension reads and the corresponding CLI versions. When you increase the keys that the extension reads, confirm with a test of the CLI (`tests/src/docs/doc-index-schema.test.ts`) that the schema has the same keys.

### 9.4. Division of settings, hooks, and CI

In a separate-repository setup, place the SpecDojo settings and the checks of its records in the project repository. The product repository does not need SpecDojo settings, rosters, or hooks. Operate exec, grade, and the register from the project repository.

| What to place                                      | Project repository                                                                                                                                                                                               | Product repository                                                                                     |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `.specdojo/specdojo.config.json`                   | `integration_branch`, `repos`, and `sync` for each project                                                                                                                                                       | Not needed (only `external_projects`, and only when the documentation site looks up project documents) |
| The agent member registry and `exec-defaults.yaml` | Place them. `pipeline.parent_validations` assigns document checks to the project, and implementation, type, and test checks to the product with `{ id, repo }`                                                   | Not needed (parent validation only runs the npm scripts of that repository)                            |
| hook (such as lefthook)                            | Detection of direct changes to the register (`register branch-guard`), checks of the location of execution records and of pushes of the register, and document checks. For the CLI, use the installed `specdojo` | Rules of the product side (protection of main, formatting, types, and tests)                           |
| CI                                                 | Checks of the location of execution records, and document checks                                                                                                                                                 | Rules of the product side (tests and publication)                                                      |

- In a repository to which parent validation is assigned, provide the npm scripts of the assigned validations.
- Synchronization of register records (`sync`) uses only the dedicated branches of the project repository. Items filed from an external repository (`external_projects`), and items filed from another project that shares the same `develop`, both go into `project/<project-id>/sync/register` of that project, and are merged into `develop` with `register branch-merge`.
- To resume a run that stopped after only one side was integrated, follow “Failure and resumption of integrating multiple repositories” in the [[specdojo:multi-repository-guide|Multi-Repository Operation Guide]]. A run that does not change a product repository (including a run that only makes records) leaves neither a commit nor an exec branch in the product repository.
- Tests of a product repository do not read the documents or settings of the project repository; they use copies in a place such as `tests/fixtures/`.

### 9.5. Division between the documentation site and the distribution

When you build the documentation site in a product repository, the project documents are not at hand. Write wikilinks to project documents with a project-qualified doc id (`[[prj-0001:pjr-xxxx-topic]]`), and in `external_projects` of the settings of the product repository, declare `path`, `project_id`, and `source_url` of the project repository for each project.

- The documentation site replaces qualified wikilinks and frontmatter ids (including those of register tickets, YAML documents, and the plans and results of execution records) with URLs in the other repository. See “Wikilinks across repositories” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the rules of resolution, including those for the project entries in the top menu.
- Before building the site in CI, check out the other repository at the location of `path`, and run `specdojo build --only index` there. If it is not checked out, the build does not stop, and outputs a warning for each project of the other side (`[external-links] skip external project ...` and `[project-nav] skip external project ...`) and warnings for unresolved wikilinks. To avoid missing broken links, check the warnings as well as whether the build succeeded.
- Do not link by path from distributed documents (`docs/<locale>/specdojo/`) to `docs/<locale>/projects/`.
- `files` in `package.json` of the CLI repository is the authoritative source for the content of the package distributed through npm. Include things such as the implementation, types, and schemas of the CLI and `templates/`, and do not include the documents and settings of projects and products (`docs/ja/projects/`, `docs/ja/product/`, and `.specdojo/`). Users can run `init`, record in the register, and refer to the kata with only the kata in the distribution.
- `templates/` (directly under the repository root) holds the boilerplate files that commands such as `init` hand out to users, and `docs/<locale>/specdojo/templates/` holds the template kata for creating deliverables. They have the same name but are different things; do not put files in the wrong one.
- Do not place code in the document tree. Place code shared by the CLI and `@specdojo/docs-lint` in `lib/`, directly under the repository root.
