---
specdojo:
  id: specdojo:waza-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: b5867542aab05884304d830128c7f159bd60d6a64c9502dff873de5661a72116
    date: "2026-12-31"
---

# Waza Guide

This guide shows the overall picture of the `specdojo` CLI and the entry points to the operation guides for each Waza (technique: how to run the work). See `The three concepts and their roles` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] for the definitions of the terms, and the [[specdojo:command-reference|CLI Command Reference]] for the details of commands and options.

**Audience**

- Users who install the SpecDojo CLI and start planning, generating, and managing the execution of deliverables

**What you will learn from this document**

- The role of the CLI, the operation guide of each Waza, the standard directories, the resolution order of projects, and the representative execution flow

**What to read next**

- See the [[specdojo:quick-start-guide|Quick Start Guide]] to try everything from the initial setup to completing one task.
- See the [[specdojo:schedule-design-guide|Schedule Design Guide]] for designing plans, and the [[specdojo:command-reference|CLI Command Reference]] for the details of commands.

- See the [[specdojo:orchestrator-skill-guide|Orchestrator Skill Guide]] for when to use skills and the steps for changing them.

## 1. Role of the CLI

`specdojo` is a CLI that manages project execution in a Git repository. It mainly handles the following files.

| Target                  | Representative file        | Main command   |
| ----------------------- | -------------------------- | -------------- |
| Deliverable catalog     | `dct-*.yaml`               | `catalog`      |
| Deliverable file        | Such as `prj-charter.md`   | `deliverable`  |
| Schedule                | `sch-*.yaml`               | `schedule`     |
| Execution event         | `exec/events/*.json`       | `exec`         |
| Generated files of exec | `generated/*`              | `exec refresh` |
| Project register        | `generated/pjr-index.md`   | `register`     |
| Definition of a routine | `rtn-*.yaml`               | `routine`      |
| Document ID index       | `.specdojo/doc-index.json` | `index`        |

Use `specdojo where <kind> --project <id>` to check a storage path. See `Checking storage paths (where)` in the [[specdojo:command-reference|CLI Command Reference]] for the kinds that can be specified and what is displayed.

### 1.1. Names of Waza

The main CLI features are given the names of techniques used in the dojo of Spec-Dō (the way of specification).

| Name of Waza  | CLI feature                                                  | Role                                                                                                                           |
| ------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Recording     | `register`                                                   | Keep recording from filing through status transitions and decisions to completion. The first `register add` is called “filing” |
| Live practice | `exec`                                                       | Create actual deliverables in line with the kata                                                                               |
| Grading       | `grade`                                                      | Evaluate the quality from 0 to 4 against the kata                                                                              |
| Critique      | `review` (a phase executed with `exec`; no separate command) | Decide whether the task is completed, with the grading as input                                                                |

The names of Waza are used in displays and documents. The command names, options, and configuration keys of the CLI do not change.

### 1.2. Guide for each Waza

See the following guides for the details of operation according to the work you want to run.

| Waza / feature       | When to use                                                                     | Operation guide                                                           |
| -------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| register (recording) | File issues, decisions, and unplanned work, and record their status and results | [[specdojo:register-operation-guide\|Register Operation Guide]]           |
| schedule             | Execute a group of planned deliverables in dependency order                     | [[specdojo:schedule-operation-guide\|Schedule Execution Operation Guide]] |
| routine              | Execute work periodically by time conditions                                    | [[specdojo:routine-operation-guide\|routine Operation Guide]]             |
| exec (live practice) | Execute work following a plan, and handle interruption and re-execution         | [[specdojo:exec-operation-guide\|exec Operation Guide]]                   |
| grade (grading)      | Evaluate the quality of deliverables                                            | [[specdojo:review-guide\|Review Guide]]                                   |
| review (critique)    | Decide whether a task can be completed, with the grading as input               | [[specdojo:review-guide\|Review Guide]]                                   |
| orchestrator         | Proceed with filing, settings, execution, and checking in a conversation        | [[specdojo:orchestrator-operation-guide\|Orchestrator Operation Guide]]   |

### 1.3. Standard verbs for generation

The verbs of the current commands that involve generation or execution can be told apart as follows by the nature of their output and their side effects.

| Verb       | Use                                                                                    | Handling of re-execution and overwriting                                                           | Representative examples                                  |
| ---------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `scaffold` | Create the initial template of an authoritative source or settings that humans edit    | Protects existing files by default, and overwriting is specified explicitly with `--force`         | `catalog scaffold`, `deliverable scaffold`               |
| `build`    | Assemble derived files that can be reproduced from the authoritative source            | Can be generated repeatedly from the same input, and replaces the derived files                    | `build`, `build --only catalog`, `build --only schedule` |
| `refresh`  | Update the snapshot of the execution state, which changes with events and the Schedule | Recalculates the current state without changing the execution history or the authoritative source  | `exec refresh`                                           |
| `run`      | Actually execute processing such as tasks, routines, and agents                        | Has side effects such as status transitions, starting external processes, and editing deliverables | `exec run`, `routine run`                                |

The difference between `scaffold` and `build` is whether humans edit the generated file as the authoritative source, or it is a derived file that can be regenerated from the input. `refresh` is limited to the execution state, which reflects events and changes from moment to moment, not general deliverables that can be built. `run` expresses carrying out processing, not file generation itself.

Use `build --only <category>` to narrow the category. See “watch / build” in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for the supported categories and options, and for the old entry points kept for internal compatibility.

## 2. Standard directory structure

Place project documents under `docs/ja/projects/<project-id>/`. The representative structure is as follows.

```text
repo-root/
├─ .specdojo/
│  └─ specdojo.config.json
├─ docs/
│  └─ ja/
│     ├─ specdojo/
│     │  ├─ guides/
│     │  ├─ rulebooks/
│     │  ├─ templates/
│     │  └─ exec-templates/
│     └─ projects/
│        └─ prj-0001/
│           ├─ 010-deliverables-catalog/
│           │  ├─ dct-index.yaml
│           │  ├─ dct-*.yaml
│           │  └─ generated/dct-index.md
│           ├─ 030-project-management/
│           ├─ schedule/
│           │  ├─ sch-milestones.yaml
│           │  ├─ sch-defaults.yaml
│           │  ├─ sch-strategy-<track>.yaml
│           │  └─ sch-track-<track>.yaml
│           ├─ routines/
│           │  └─ rtn-*.yaml
│           ├─ jobs/
│           │  └─ job-*.yaml
│           ├─ controls/
│           │  ├─ project-register/
│           │  └─ reviews/
│           └─ execution/
│              ├─ runs/
│              │  └─ <origin>/<item ID>/<run ID>/   # such as plan.md and result.md
│              ├─ exec/
│              │  ├─ events/
│              │  └─ .locks/
│              └─ generated/
└─ tools/
```

You can change the actual paths in the project settings of `.specdojo/specdojo.config.json`. See the [[specdojo:directory-layout-reference|Directory Layout Reference]] for the complete directory structure at the file level. See the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the location of execution records.

## 3. Initial setup

See `Installation and starting the orchestrator` and `Managed repository and Git flow setup` in the [[specdojo:quick-start-guide|Quick Start Guide]] for installation, checking the execution environment, `init`, starting the orchestrator, and setting up the managed repository and Git flow.

## 4. Project settings

`.specdojo/specdojo.config.json` is a registry for handling multiple projects. See the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for all keys and default values.

```json
{
  "version": 1,
  "current_project": "prj-0001",
  "projects": {
    "prj-0001": {
      "base_path": "docs/ja/projects/prj-0001",
      "catalog_path": "010-deliverables-catalog",
      "schedule_path": "schedule",
      "execution_path": "execution",
      "project_register_path": "controls/project-register",
      "routines_path": "routines",
      "jobs_path": "jobs",
      "members_path": "030-project-management/pm-members.yaml",
      "viewpoints_path": "030-project-management/pm-review-viewpoints.yaml",
      "project_context": ["prj-overview"],
      "run": {
        "exec_defaults": ".specdojo/exec-defaults.yaml"
      }
    }
  }
}
```

When you specify `base_path`, you can write `catalog_path`, `schedule_path`, `execution_path`, and so on as paths relative to `base_path`. `run.exec_defaults` and `run.worktree_base` are still treated as relative to the repository root. See the [[specdojo:exec-config-guide|exec Configuration Guide]] for the content of the file that `run.exec_defaults` points to (agents, providers, permissions, and retries).

`project_context` specifies the project-wide documents passed to edit / review plans. See `Non-path keys of a project` in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the default value and how to disable it. This specification does not change the targets of the schedule or of commits.

## 5. Project resolution order

Commands tied to a project resolve the target project in the following order.

1. `--project <id>`
2. `SPECDOJO_PROJECT`
3. The name of the current branch (the `integration_branch` of a project, or a name that starts with `project/<project-id>/`, `feature/<project-id>/`, or `exec/<project-id>-`)
4. `current_project` in `.specdojo/specdojo.config.json`
5. The first project defined in `projects` in `.specdojo/specdojo.config.json`

All commands that accept `--project` follow this order. In a setup with multiple projects, you can omit `--project` when you work on a branch of the project. Specify `--project <id>` explicitly when you work on a project other than `current_project` on a common branch such as `main`, or in a setup where several projects share one integration branch. For the details of how the branch selects a project, see `Top-level keys` in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]].

If you manage `.specdojo/specdojo.config.json` in Git for each branch or worktree, you do not need to copy `.env`.

## 6. Representative flow

The representative flow for expanding the deliverable catalog into the schedule after the initial setup is as follows. See `Advanced: from an epic to a schedule` in the [[specdojo:quick-start-guide|Quick Start Guide]] for the steps in a conversation. For `sch-strategy-launch.yaml` in step 2, decide the range in an epic, declare `scope` and `approach_rules`, and then create it with `schedule strategy generate`. See `Creating the strategy` in the same guide for how to create it.

```bash
# 1. Create and validate the deliverable catalog
specdojo catalog scaffold --project prj-0001 --size small
specdojo catalog validate --project prj-0001

# 1.1 Generate all the deliverable files that the catalog points to at once
specdojo deliverable scaffold --project prj-0001
specdojo build --only catalog --project prj-0001

# 2. Prepare sch-strategy-launch.yaml, and generate the track schedule
specdojo build --only schedule --project prj-0001 --track launch --force

# 3. Generate the execution state, Ready, and CPM
specdojo exec refresh --project prj-0001

# 4. Prepare `.specdojo/agent-members.yaml` and the provider settings, and execute the Ready tasks
specdojo exec run --project prj-0001 --auto --parallel 5
```

Use `specdojo build` to update the generated files together. The tracks of the schedule are not included in this batch, so run `build --only schedule` as in step 2 when you change the strategy.

```bash
specdojo build --project prj-0001
```

See the [[specdojo:quick-start-guide|Quick Start Guide]] for the steps for moving from the register to the deliverable catalog, `Division of responsibilities with the deliverable catalog` in the [[specdojo:schedule-design-guide|Schedule Design Guide]] for which information in the deliverable catalog becomes which task of the Schedule, and the [[specdojo:exec-config-guide|exec Configuration Guide]] for the minimum settings of agents.

### 6.1. Generation policy of deliverable scaffold

`catalog scaffold` generates `dct-*.yaml` with the set of deliverables chosen by `--size`, and `deliverable scaffold` follows those `dct-*.yaml` and generates all the deliverable files themselves (such as `prj-charter.md`) in one batch. The targets are only the entries that have `kind: work` and a `path`; entries of `control` and `generated` are not generated. Because the catalog itself has already been generated for the size, `deliverable scaffold` materializes together the set of deliverables that corresponds to the size of the project. See “How to decide the metadata and the size” in the [[specdojo:dct-index-rulebook|Deliverables Catalog Index Rulebook]] for how to choose the size (`small` / `medium` / `large` / `full`). Add deliverables that need a name, such as `br`, to the catalog with the commands that `catalog scaffold` shows, and then generate them.

The generation policy for each deliverable is as follows.

| Condition                                                   | What is generated                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The rulebook declares the document ID of a template         | Generated from `*-template.md` / `*-template.yaml` of the declared ID, according to the format of the deliverable. Deliverables of the same rulebook family can share a template. `frontmatter_template` is flattened for Markdown and `metadata_template` for YAML, and the reserved generation-time placeholders that can be determined from the catalog are replaced (placeholders to fill in, such as `_TODO_`, are left) |
| `template: not-needed` / `undecided` / the field is omitted | A minimal template is generated from the catalog information, without searching by the naming convention of `local_id`. Markdown has the Frontmatter (`id` / `type` / `status` / `rulebook` / `based_on` derived from `depends_on`), an H1 of `name`, a body of `overview`, and a `_TODO_` line to fill in. YAML has only `id` / `type` / `status` / `rulebook`                                                               |
| The file already exists                                     | Not overwritten (overwritten only when `--force` is specified)                                                                                                                                                                                                                                                                                                                                                                |

The rulebook frontmatter is the authoritative source for whether a template is needed and where it is located. Even if a template with the same name as `local_id` exists, it is not used unless the rulebook declares its document ID. The reserved generation-time placeholders are `_PROJECT_ID_`, `_LOCAL_ID_`, `_DELIVERABLE_NAME_`, `_DELIVERABLE_OVERVIEW_`, and `_BASED_ON_`.

`deliverable scaffold` materializes the deliverables themselves only once, and after that humans fill them in and edit them. `build` is the entry point for assembling derived files that can be reproduced from the authoritative source, so it does not include this command, which creates the deliverables themselves that humans edit. Run it only once, after `catalog scaffold` → `catalog validate` at project initialization.

Use `--dct <name>` to narrow the targets to a specific catalog. See the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for the details of the options.

## 7. Periodic execution and executing register items

The register is the parent that handles the starting point of the work, the approval to start, and the decision on completion; the schedule is the child under it that handles the progress along the way of the work expanded from the deliverable catalog. A Job generates a new Run of recurring work for each input, and a routine starts them when its time conditions are met. See the [[specdojo:command-reference|CLI Command Reference]] for the details of the commands, and `Choosing an execution path` in the [[specdojo:exec-operation-guide|exec Operation Guide]] for when to use which.

| Feature               | Overview                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `routine`             | Executes tasks periodically by time conditions, based on the definitions in `rtn-*.yaml`. Call `routine run --due` idempotently from an external scheduler         |
| `exec run --register` | Has an agent execute an item of the register (`generated/pjr-index.md`). The status is tracked by the transitions of the register (in-progress / review / waiting) |
| `exec run --job`      | Resolves the inputs and the checkpoint from `job-*.yaml`, generates a unique job run, and has an agent execute it                                                  |
